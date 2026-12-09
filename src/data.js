// ---------- Data layer ----------
// Screens only talk to `repo`, the stock helpers and the selectors below.
// Today `repo` saves to the phone (localStorage). Later, swap it for an IndexedDB + sync
// or API implementation with the same shape, and the screens stay unchanged.

const p2 = (n) => String(n).padStart(2, '0');
export const isoOf = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
export const dayISO = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return isoOf(d); };
export const today = () => dayISO(0);
// v4 UUID; getRandomValues also works on plain http (LAN), randomUUID does not
export function uuid() {
  const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
// Server mode (VITE_API_URL set): new records get UUIDs the server accepts; demo keeps short ids.
const serverIds = () => { try { return !!String((import.meta.env || {}).VITE_API_URL || '').trim(); } catch (e) { return false; } };
export const uid = (p = '') => (serverIds() ? uuid() : p + Math.random().toString(36).slice(2, 9));
export const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
export const r4 = (n) => Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
export const r2 = (n) => Math.round(n * 100) / 100;

// ---------- who did it: every action is stamped with the logged-in person and time ----------
let ACTOR = '';
export const setActor = (name) => { ACTOR = name || ''; };
export const actor = () => ACTOR;
export const stamp = () => { const d = new Date(); return isoOf(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// Append to a record's own history. Nobody can edit these entries.
export function logTo(rec, text) { if (!rec) return; (rec.log = rec.log || []).push({ t: stamp(), by: ACTOR, text }); }

// ---------- warranty: number + unit (d / m / y), end date by calendar ----------
export const W_UNITS = { d: 'দিন', m: 'মাস', y: 'বছর' };
export function addPeriod(iso, w) {
  if (!w || !w.n) return null;
  const d = new Date(iso + 'T00:00:00');
  if (w.u === 'd') d.setDate(d.getDate() + w.n);
  if (w.u === 'm') d.setMonth(d.getMonth() + w.n);
  if (w.u === 'y') d.setFullYear(d.getFullYear() + w.n);
  return isoOf(d);
}

const KEY = 'dokan-pos-demo-v19';
const SKEY = 'dokan-pos-session';
export const session = {
  get() { try { return localStorage.getItem(SKEY); } catch (e) { return null; } },
  set(id) { try { if (id) localStorage.setItem(SKEY, id); else localStorage.removeItem(SKEY); } catch (e) { /* ignore */ } },
};
// ---------- storage ----------
// Chosen at build time by VITE_STORAGE in .env: 'indexeddb' (default) or 'localstorage'.
// IndexedDB falls back to localStorage if the browser has no IndexedDB.
const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};
export const STORAGE = String(ENV.VITE_STORAGE || 'indexeddb').toLowerCase() === 'localstorage' ? 'localstorage' : 'indexeddb';
const hasIDB = () => { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; } };
const IDB_NAME = 'dokan-pos'; const IDB_STORE = 'kv';
function idbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(IDB_STORE); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbDo(mode, fn) {
  const dbh = await idbOpen();
  return new Promise((res, rej) => {
    const tx = dbh.transaction(IDB_STORE, mode); const st = tx.objectStore(IDB_STORE); const req = fn(st);
    tx.oncomplete = () => { res(req && req.result); dbh.close(); }; tx.onerror = () => { rej(tx.error); dbh.close(); }; tx.onabort = () => { rej(tx.error); dbh.close(); };
  });
}
const lsGet = () => { try { const x = localStorage.getItem(KEY); return x ? JSON.parse(x) : null; } catch (e) { return null; } };
const lsSet = (db) => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } };
const useIDB = () => STORAGE === 'indexeddb' && hasIDB();
export const repo = {
  driver: () => (useIDB() ? 'indexeddb' : 'localstorage'),
  onSave: null, // App sets this to show the soft "সেভ হয়নি" warning
  async load() {
    if (useIDB()) {
      try {
        const got = await idbDo('readonly', (st) => st.get(KEY));
        if (got) return got;
        const old = lsGet(); // first time on IndexedDB: move data from localStorage
        if (old) { await idbDo('readwrite', (st) => st.put(old, KEY)); try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } return old; }
      } catch (e) { const old = lsGet(); if (old) return old; }
      return seed('small');
    }
    return lsGet() || seed('small');
  },
  save(db) {
    if (useIDB()) { idbDo('readwrite', (st) => st.put(db, KEY)).then(() => repo.onSave && repo.onSave(true)).catch(() => repo.onSave && repo.onSave(false)); return true; }
    const ok = lsSet(db); if (repo.onSave) repo.onSave(ok); return ok;
  },
  reset(size = 'small') {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    if (useIDB()) idbDo('readwrite', (st) => st.delete(KEY)).catch(() => {});
    return seed(size);
  },
};

// Other saved values by key (server mirror, …): same IndexedDB / localStorage as `repo`. Errors are thrown.
export const kv = {
  async get(k) {
    if (useIDB()) { const v = await idbDo('readonly', (st) => st.get(k)); return v === undefined ? null : v; }
    const x = localStorage.getItem(k); return x ? JSON.parse(x) : null;
  },
  async set(k, v) {
    if (useIDB()) { await idbDo('readwrite', (st) => (v == null ? st.delete(k) : st.put(v, k))); return; }
    if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  },
};

// ---------- roles & permissions ----------
export const PERMS = [
  ['sell', 'বিক্রি ও মেমো', 'কাউন্টারে বিক্রি করে মেমো বানাতে পারবে'],
  ['order', 'অর্ডার নেওয়া', 'দোকান থেকে অর্ডার নিতে পারবে'],
  ['credit', 'বাকি দেওয়া', 'বিক্রিতে বাকি রাখতে পারবে'],
  ['collect', 'বাকি আদায়', 'খাতায় “টাকা পেলাম” লিখতে পারবে'],
  ['expense', 'খরচ লেখা', 'দোকানের খরচ লিখতে পারবে — মালিক ক্যাশ মেলানোতে দেখবেন'],
  ['belowMin', 'কমপক্ষে দামের নিচে বেচা', 'বন্ধ থাকলে কম দামে বিল হবে না'],
  ['returns', 'ফেরত ও বদল নেওয়া', 'মাল ফেরত আর ওয়ারেন্টি বদল করতে পারবে'],
  ['grn', 'মাল কেনা (GRN)', 'মাল কেনা, সাপ্লায়ার আর GRN তালিকা'],
  ['make', 'মাল তৈরি করা', 'নিজের তৈরির কাজ শুরু, বানানো-নষ্ট লেখা, জমা দেওয়া'],
  ['cats', 'ক্যাটাগরি', 'ক্যাটাগরি তৈরি, নাম বদল, মুছে ফেলা'],
  ['lines', 'লাইন', 'লাইন তৈরি, নাম বদল, লাইনের হিসাব দেখা'],
  ['import', 'Excel থেকে আনা', 'মাল, বায়ার, সাপ্লায়ার একসাথে আনা'],
  ['cost', 'কেনা দাম ও লাভ দেখা', 'বন্ধ থাকলে কেনা দাম কোথাও দেখাবে না'],
  ['cancel', 'মেমো বাতিল', 'বাতিল করে নতুন মেমো করতে পারবে'],
  ['closing', 'ক্যাশ মেলানো', 'দিন শেষে ক্যাশ গোনা, কম দামের বিক্রি দেখা'],
  ['reports', 'রিপোর্ট', 'লাভ-খরচ আর আজকের হিসাব দেখবে'],
  ['memos', 'মেমো তালিকা দেখা', 'সব মেমো খুঁজে দেখতে ও আবার পাঠাতে পারবে'],
  ['retList', 'ফেরত ও বদলের তালিকা দেখা', ''],
  ['customers', 'কাস্টমার/বায়ার দেখা', 'বাকি খাতা আর দোকানের তালিকা'],
];
export const ALL_PERMS = PERMS.map((x) => x[0]);
export const roleOf = (db, u) => db.roles.find((r) => r.id === (u && u.role));
// Effective permission: role default, then the optional per-person exception.
export function can(db, u, key) {
  if (!u) return false;
  const r = roleOf(db, u);
  if (r && r.locked) return true;
  if (u.overrides && key in u.overrides) return !!u.overrides[key];
  return !!(r && r.perms.includes(key));
}
export const EXP_CATS = [
  { k: 'চা-নাস্তা', ic: 'tea', words: ['চা', 'নাস্তা'] },
  { k: 'যাতায়াত', ic: 'ride', words: ['রিকশা', 'গাড়ি', 'বাস', 'সিএনজি', 'যাতায়াত'] },
  { k: 'দোকান ভাড়া', ic: 'shop', words: ['ভাড়া'] },
  { k: 'কারেন্ট বিল', ic: 'bulb', words: ['কারেন্ট', 'বিদ্যুৎ'] },
  { k: 'স্টাফ বেতন', ic: 'people', words: ['বেতন', 'স্টাফ'] },
  { k: 'ক্যাশ আউট চার্জ', ic: 'cash', words: ['ক্যাশ আউট', 'চার্জ'] },
  { k: 'মাল তৈরির খরচ', ic: 'build', words: [] },
  { k: 'অন্যান্য', ic: 'dots', words: [] },
];

// Stock movement types: label and filter group (in / out / bad)
export const MOVE = {
  opening: ['শুরুর স্টক', 'in'], grn: ['মাল কেনা', 'in'], make: ['নিজে তৈরি', 'in'], ret: ['ফেরত এলো', 'in'],
  fixnew: ['মেরামত হয়ে স্টকে', 'in'], supback: ['সাপ্লায়ার বদলে দিল', 'in'], supret: ['সাপ্লায়ারকে ফেরত', 'out'],
  sale: ['বিক্রি', 'out'], salerep: ['মেরামতি মাল বিক্রি', 'out'], replace: ['ওয়ারেন্টিতে বদলে দেওয়া', 'out'],
  used: ['তৈরিতে লাগলো', 'out'], match: ['দ্রুত বিক্রি মেলানো', 'out'],
  damage: ['নষ্ট হলো', 'bad'], faulty: ['নষ্ট ফেরত এলো', 'bad'], fixrep: ['মেরামতি স্টকে গেল', 'bad'],
  scrap: ['মেরামত হয়নি', 'bad'], loss: ['লস ধরা হলো', 'bad'], tofix: ['মেরামতে পাঠানো', 'bad'],
  void: ['মেমো বাতিল — স্টকে ফিরলো', 'in'],
  issue: ['কারিগরকে দেওয়া', 'out'], ret2: ['কারিগর ফেরত দিল', 'in'], fail: ['তৈরিতে নষ্ট', 'bad'],
  carry: ['আগের হিসাব', 'in'],
  reserve: ['ডেলিভারির জন্য আলাদা রাখা', 'out'], deliver: ['দোকানে পৌঁছালো', 'out'], back: ['ডেলিভারি থেকে ফিরলো', 'in'], lost: ['ডেলিভারিতে কম পাওয়া গেল', 'bad'],
};
// bucket: good | repaired | damaged | repair (waiting in repair line)
export function mv(d, pid, type, qty, bucket = 'good', ref = '', cost = 0, date, vid) {
  d.moves.push({ id: uid(), date: date || today(), pid, vid: vid || null, type, qty, bucket, ref, cost, by: date ? '' : ACTOR, at: date ? '' : stamp() });
}

// ---------- SKU & barcode ----------
// This browser's device code (from the server later; the demo uses 'A'). A=1, B=2 … for barcodes.
export const deviceCode = (d) => (d && d.settings && d.settings.device) || 'A';
const deviceNum = (code) => code.split('').reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0);
// Document number as shown everywhere: A-1001
// A server number is kept whole as text ('B-1001', decision 10); a number made here gets this device's code.
export const docNo = (d, n) => (n == null ? '' : typeof n === 'string' && n.includes('-') ? bnd(n) : deviceCode(d) + '-' + bnd(n));
export function nextSku(d) { d.settings.skuNo += 1; return deviceCode(d) + '-' + String(d.settings.skuNo).padStart(5, '0'); }
export function ean13(base12) {
  const s = base12.split('').reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (s % 10)) % 10);
}
// In-shop barcodes use the "2" prefix range, so they never clash with brand barcodes.
export function nextBarcode(d) { d.settings.bcNo += 1; return ean13('2' + String(deviceNum(deviceCode(d)) % 100).padStart(2, '0') + String(d.settings.bcNo).padStart(9, '0')); }
export function newVariant(d, name = '') {
  return { id: uid('v'), name, sku: nextSku(d), barcode: d.settings.barcode.on ? nextBarcode(d) : '', stock: 0 };
}
export function ensureBarcodes(d) {
  d.products.forEach((p) => p.variants.forEach((v) => { if (!v.barcode) v.barcode = nextBarcode(d); }));
}

// ---------- stock in / out (keeps average cost, FIFO batches and variant stock in step) ----------
export const vOf = (p, vid) => p.variants.find((v) => v.id === vid) || p.variants[0];
export function stockIn(d, pid, vid, qty, cost, type, ref, date) {
  const p = d.products.find((x) => x.id === pid); const v = vOf(p, vid);
  const c = cost == null ? p.cost : cost;
  // Units sold while stock was below zero took an estimated cost. Now the real cost is known: fix those sales.
  let q = qty;
  if (['grn', 'opening', 'make'].includes(type)) {
    while (q > 0 && p.owed && p.owed.length) {
      const o = p.owed[0]; const take = Math.min(q, o.qty);
      const sale = o.no != null && d.sales.find((x) => x.no === o.no); const it = sale && sale.items[o.idx];
      if (it && it.qty) {
        const oldCost = it.cost;
        it.cost = r4(it.cost + ((c - o.est) * take) / it.qty);
        it.costFifo = r4((it.costFifo ?? it.cost) + ((c - o.estFifo) * take) / it.qty);
        (sale.history = sale.history || []).push({ t: stamp(), by: ACTOR, text: it.name + ': স্টক শূন্যের নিচে বিক্রি হয়েছিল — মাল আসার পর কেনা দাম ঠিক হলো ' + tkPlain(oldCost) + ' › ' + tkPlain(it.cost) });
      }
      o.qty -= take; q -= take; if (o.qty <= 0) p.owed.shift();
    }
  }
  if (p.stock + qty > 0) p.cost = r4((Math.max(0, p.stock) * p.cost + qty * c) / (Math.max(0, p.stock) + qty));
  p.stock += qty; v.stock += qty;
  if (q > 0) p.batches.push({ qty: q, cost: c });
  mv(d, pid, type, qty, 'good', ref, c, date, v.id);
}
const tkPlain = (n) => '৳' + String(r2(n)).replace(/[0-9]/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
// Returns the FIFO cost per unit of what left the shelf.
export function stockOut(d, pid, vid, qty, type, ref, date, link) {
  const p = d.products.find((x) => x.id === pid); const v = vOf(p, vid);
  let left = qty; let sum = 0;
  while (left > 0 && p.batches.length) {
    const b = p.batches[0]; const take = Math.min(b.qty, left);
    sum += take * b.cost; b.qty -= take; left -= take;
    if (b.qty <= 0) p.batches.shift();
  }
  if (left > 0) {
    sum += left * p.cost;
    // sold more than we have: cost is an estimate until the next purchase arrives
    (p.owed = p.owed || []).push({ qty: left, est: p.cost, estFifo: p.cost, no: link ? link.no : null, idx: link ? link.idx : null });
  }
  p.stock -= qty; v.stock -= qty;
  mv(d, pid, type, -qty, 'good', ref, p.cost, date, v.id);
  return r4(sum / qty);
}

// ---------- payment methods (no integration: method, amount, TrxID) ----------
export const PAY_TYPES = { bkash: ['বিকাশ', 'বি', 'bk'], nagad: ['Nagad', 'না', 'ng'], rocket: ['Rocket', 'র', 'rk'], bank: ['ব্যাংক', 'ব্যা', 'bn'], other: ['অন্য', 'অ', 'ot'] };
export const accOf = (db, id) => (id && id !== 'cash' ? (db.settings.payAccounts || []).find((a) => a.id === id) : null);
export const accName = (db, id) => { const a = accOf(db, id); return a ? PAY_TYPES[a.type][0] + ' · ' + a.name : 'ক্যাশ'; };
// Customer adds the cash-out charge on top: amount + %, rounded up to whole taka.
export const withCharge = (amount, pct) => (pct ? Math.ceil(amount * (1 + pct / 100)) : amount);
// Payment lines of a sale (old sales without lines were all cash).
export const salePays = (s) => (s.pays ? s.pays : s.paid ? [{ acc: 'cash', amount: s.paid }] : []);
export const isCash = (x) => !x.acc || x.acc === 'cash';

// ---------- production jobs: staff take parts, write made/failed as they go, owner stocks in ----------
export function jobHeld(d, job) {
  const p = d.products.find((x) => x.id === job.pid); const held = {};
  (p.bom || []).forEach((b) => { held[b.pid] = (job.issued[b.pid] || 0) - (job.returned[b.pid] || 0) - ((job.failedParts || {})[b.pid] || 0) - b.qty * job.made; });
  Object.keys(job.issued).forEach((k) => { if (!(k in held)) held[k] = (job.issued[k] || 0) - (job.returned[k] || 0); });
  return held;
}
export const failedValue = (d, job) => r2(Object.entries(job.failedParts || {}).reduce((a, [pid, q]) => a + q * d.products.find((x) => x.id === pid).cost, 0));
export const failedCount = (job) => Object.values(job.failedParts || {}).reduce((a, q) => a + q, 0);
export function jobStart(d, { pid, target, labour, start, byId, by }, date) {
  const p = d.products.find((x) => x.id === pid);
  const bomCost = r2(p.bom.reduce((a, b) => a + d.products.find((x) => x.id === b.pid).cost * b.qty, 0));
  d.settings.jobNo = (d.settings.jobNo || 0) + 1;
  const job = { id: uid('j'), no: d.settings.jobNo, pid, target, labour: labour || 0, start, byId, by, status: 'running', bomCost, unitCost: r2(bomCost + (labour || 0)), issued: {}, returned: {}, failedParts: {}, made: 0, failed: 0, submitted: 0, failedSub: 0, approved: 0, subs: [], entries: [] };
  d.jobs = d.jobs || []; d.jobs.push(job);
  p.bom.forEach((b) => jobTake(d, job, b.pid, b.qty * target, date, true));
  job.entries.push({ t: date ? date + ' 09:00' : stamp(), by, kind: 'start', qty: target, text: 'কাজ শুরু · লক্ষ্য ' + bnd(target) });
  return job;
}
export function jobTake(d, job, partId, qty, date, silent) {
  stockOut(d, partId, null, qty, 'issue', 'কাজ ' + docNo(d, job.no), date);
  mv(d, partId, 'issue', qty, 'maker', 'কাজ ' + docNo(d, job.no) + ' · ' + job.by, 0, date);
  job.issued[partId] = (job.issued[partId] || 0) + qty;
  if (!silent) job.entries.push({ id: uid('e'), t: date ? date + ' 12:00' : stamp(), by: ACTOR || job.by, kind: 'take', qty, pid: partId });
}
// Staff hand parts back / write failures; nothing moves in stock until the owner ticks "পেয়েছি".
export function jobReturn(d, job, partId, qty, date) {
  const id = uid('r'); const t = date ? date + ' 18:00' : stamp();
  job.returned[partId] = (job.returned[partId] || 0) + qty;
  (job.checks = job.checks || []).push({ id, kind: 'return', pid: partId, qty, t, by: ACTOR || job.by, ok: false });
  job.entries.push({ id: uid('e'), t, by: ACTOR || job.by, kind: 'return', qty, pid: partId, ref: id });
}
export function jobMade(d, job, qty, date) { job.made += qty; job.entries.push({ id: uid('e'), t: date ? date + ' 17:00' : stamp(), by: ACTOR || job.by, kind: 'made', qty }); }
// Failure is recorded per part: only the parts that really broke; the rest stay in hand.
export function jobFail(d, job, parts, date) {
  const id = uid('f'); const t = date ? date + ' 15:00' : stamp();
  const list = parts.filter((x) => x.qty > 0); const qty = list.reduce((a, x) => a + x.qty, 0);
  job.failedParts = job.failedParts || {}; list.forEach((x) => { job.failedParts[x.pid] = (job.failedParts[x.pid] || 0) + x.qty; });
  (job.checks = job.checks || []).push({ id, kind: 'fail', parts: list, qty, t, by: ACTOR || job.by, ok: false });
  job.entries.push({ id: uid('e'), t, by: ACTOR || job.by, kind: 'fail', qty, parts: list, ref: id });
}
// Owner ticks: returned parts go back to stock, failed units' parts go to নষ্ট মাল.
export function jobTick(d, job, checkId, date) {
  const c = (job.checks || []).find((x) => x.id === checkId); if (!c || c.ok) return;
  const ref = 'কাজ ' + docNo(d, job.no) + ' · ' + job.by;
  if (c.kind === 'return') { mv(d, c.pid, 'ret2', -c.qty, 'maker', ref, 0, date); stockIn(d, c.pid, null, c.qty, null, 'ret2', ref, date); }
  else c.parts.forEach((x) => { const part = d.products.find((y) => y.id === x.pid); mv(d, x.pid, 'fail', -x.qty, 'maker', ref, 0, date); mv(d, x.pid, 'fail', x.qty, 'damaged', ref, 0, date); part.damaged += x.qty; });
  c.ok = true; c.okBy = ACTOR; c.okAt = date ? date + ' 20:00' : stamp();
}
export const jobPendingChecks = (job) => (job.checks || []).filter((c) => !c.ok);
// Undo a wrong tick (only before শেষ): parts come back out of stock / নষ্ট মাল and wait again.
export function jobUntick(d, job, checkId) {
  const c = (job.checks || []).find((x) => x.id === checkId); if (!c || !c.ok || job.status === 'done') return;
  const ref = 'কাজ ' + docNo(d, job.no) + ' · ভুল টিক';
  if (c.kind === 'return') { stockOut(d, c.pid, null, c.qty, 'ret2', ref); mv(d, c.pid, 'ret2', c.qty, 'maker', ref, 0); }
  else c.parts.forEach((x) => { const part = d.products.find((y) => y.id === x.pid); part.damaged -= x.qty; mv(d, x.pid, 'fail', -x.qty, 'damaged', ref, 0); mv(d, x.pid, 'fail', x.qty, 'maker', ref, 0); });
  job.entries.push({ t: stamp(), by: ACTOR, kind: 'back', qty: 0, text: 'ভুল টিক ফিরিয়ে নিলেন · ' + (c.kind === 'return' ? d.products.find((y) => y.id === c.pid).name + ' ' + bnd(c.qty) : 'নষ্ট মাল') });
  c.ok = false; delete c.okBy; delete c.okAt;
}
// Can this line still be taken back? Only while running, and only if the owner hasn't acted on it.
export function jobCanUndo(d, job, e) {
  if (!e.id || e.removed || job.status !== 'running') return false;
  const c = e.ref && (job.checks || []).find((x) => x.id === e.ref);
  if (c && c.ok) return false;
  if (e.kind === 'made') return job.made - e.qty >= (job.stocked || 0);
  if (e.kind === 'take') return (jobHeld(d, job)[e.pid] || 0) >= e.qty;
  return e.kind === 'fail' || e.kind === 'return';
}
export function jobUndo(d, job, entryId) {
  const e = job.entries.find((x) => x.id === entryId); if (!e || !jobCanUndo(d, job, e)) return false;
  if (e.kind === 'made') job.made -= e.qty;
  if (e.kind === 'fail') { (e.parts || []).forEach((x) => { job.failedParts[x.pid] -= x.qty; }); job.checks = job.checks.filter((c) => c.id !== e.ref); }
  if (e.kind === 'return') { job.returned[e.pid] -= e.qty; job.checks = job.checks.filter((c) => c.id !== e.ref); }
  if (e.kind === 'take') { job.issued[e.pid] -= e.qty; mv(d, e.pid, 'ret2', -e.qty, 'maker', 'কাজ ' + docNo(d, job.no) + ' · ভুল লেখা', 0); stockIn(d, e.pid, null, e.qty, null, 'ret2', 'কাজ ' + docNo(d, job.no) + ' · ভুল লেখা'); }
  e.removed = { t: stamp(), by: ACTOR };
  return true;
}
// Submit: the owner reviews; staff can't change it until it comes back.
export function jobSubmit(d, job, date) {
  job.status = 'review';
  job.review = { at: date ? date + ' 19:00' : stamp(), by: ACTOR || job.by, made: job.made };
  job.entries.push({ t: job.review.at, by: job.review.by, kind: 'submit', qty: job.made, text: 'জমা দিলেন · বানানো ' + bnd(job.made) + (failedCount(job) ? ' · নষ্ট যন্ত্রাংশ ' + bnd(failedCount(job)) + 'টি' : '') });
}
// What would be lost if the job were closed now, split in two so nothing is counted twice:
// other = parts still with the maker + returns the owner never received; fail = broken parts the owner never received.
export function jobMissingSplit(d, job) {
  const other = {}; const fail = {};
  const add = (m, pid, q) => { if (q > 0) m[pid] = (m[pid] || 0) + q; };
  Object.entries(jobHeld(d, job)).forEach(([pid, q]) => add(other, pid, q));
  jobPendingChecks(job).forEach((c) => { if (c.kind === 'return') add(other, c.pid, c.qty); else c.parts.forEach((x) => add(fail, x.pid, x.qty)); });
  const rows = (m, kind) => Object.entries(m).map(([pid, qty]) => ({ pid, qty, kind, value: r2(qty * d.products.find((x) => x.id === pid).cost) }));
  return { other: rows(other, 'other'), fail: rows(fail, 'fail') };
}
export function jobMissing(d, job) { const m = jobMissingSplit(d, job); const all = {};
  [...m.other, ...m.fail].forEach((x) => { all[x.pid] = all[x.pid] ? { ...all[x.pid], qty: all[x.pid].qty + x.qty, value: r2(all[x.pid].value + x.value) } : { ...x }; });
  return Object.values(all); }
// Real cost per good piece: recipe for what was made + broken parts (once) + anything else lost.
export const jobRealWith = (d, job) => (job.made ? r2((job.bomCost * job.made + failedValue(d, job) + (job.lostOtherValue || 0)) / job.made + (job.labour || 0)) : null);
export const jobRealIfFinish = (d, job) => { if (!job.made) return null; const other = jobMissingSplit(d, job).other.reduce((a, x) => a + x.value, 0); return r2((job.bomCost * job.made + failedValue(d, job) + other) / job.made + (job.labour || 0)); };
function stockMade(d, job, date) {
  const n = job.made - (job.stocked || 0); if (n <= 0) return 0;
  const p = d.products.find((x) => x.id === job.pid); const ref = 'কাজ ' + docNo(d, job.no);
  p.bom.forEach((b) => mv(d, b.pid, 'used', -b.qty * n, 'maker', ref, 0, date));
  stockIn(d, job.pid, null, n, job.unitCost, 'make', ref + ' · ' + job.by, date);
  d.assemblies.push({ date: date || today(), pid: job.pid, qty: n, unitCost: job.unitCost, by: ACTOR, at: date ? date + ' 20:00' : stamp(), jobNo: job.no });
  job.stocked = (job.stocked || 0) + n; return n;
}
// আংশিক অনুমোদন: stock in what's made so far, parts stay with the maker, job goes back to চলছে.
export function jobPartial(d, job, note, date) {
  const n = stockMade(d, job, date); const t = date ? date + ' 20:00' : stamp();
  job.status = 'running'; job.partialNote = { t, by: ACTOR, note: note || '', qty: n };
  job.entries.push({ t, by: ACTOR, kind: 'approve', qty: n, text: 'আংশিক অনুমোদন · স্টকে উঠলো ' + bnd(n) + (note ? ' · নোট: ' + note : '') });
}
// শেষ: stock in the rest; whatever never came back becomes a production expense.
export function jobFinish(d, job, date) {
  const n = stockMade(d, job, date); const ref = 'কাজ ' + docNo(d, job.no); const split = jobMissingSplit(d, job); const miss = [...split.other, ...split.fail];
  miss.forEach((x) => mv(d, x.pid, 'lost', -x.qty, 'maker', ref + ' · ফেরত আসেনি', 0, date));
  const lostValue = r2(miss.reduce((a, x) => a + x.value, 0));
  if (lostValue > 0) d.expenses.push({ id: uid(), date: date || today(), cat: 'মাল তৈরির খরচ', amount: lostValue, note: ref + ' · ' + job.by + ' · ফেরত আসেনি: ' + miss.map((x) => d.products.find((y) => y.id === x.pid).name + ' ' + bnd(x.qty)).join(', '), staff: ACTOR, jobNo: job.no });
  jobPendingChecks(job).forEach((c) => { c.lost = true; });
  job.lost = miss; job.lostValue = lostValue; job.lostOtherValue = r2(split.other.reduce((a, x) => a + x.value, 0)); job.approved = job.stocked;
  job.status = 'done'; job.doneAt = date ? date + ' 20:00' : stamp(); job.doneBy = ACTOR; job.partial = false;
  job.entries.push({ t: job.doneAt, by: ACTOR, kind: 'approve', qty: n, text: 'শেষ · স্টকে উঠলো ' + bnd(n) + (lostValue > 0 ? ' · ফেরত আসেনি ' + tkB(lostValue) + ' → মাল তৈরির খরচ' : '') });
}
// Found later after শেষ: parts go back (broken ones to নষ্ট মাল) and the production expense comes down.
export function jobFoundLater(d, job, idx, qty) {
  const row = job.lost[idx]; if (!row || qty <= 0 || qty > row.qty - (row.found || 0)) return;
  const part = d.products.find((x) => x.id === row.pid); const unit = row.value / row.qty; const val = r2(unit * qty); const ref = 'কাজ ' + docNo(d, job.no) + ' · পরে পেলাম';
  if (row.kind === 'fail') { part.damaged += qty; mv(d, row.pid, 'fail', qty, 'damaged', ref); }
  else stockIn(d, row.pid, null, qty, r2(unit), 'ret2', ref);
  row.found = (row.found || 0) + qty;
  job.lostValue = r2(job.lostValue - val); if (row.kind !== 'fail') job.lostOtherValue = r2(Math.max(0, (job.lostOtherValue || 0) - val));
  const ex = d.expenses.find((e) => e.jobNo === job.no && e.cat === 'মাল তৈরির খরচ'); if (ex) { ex.amount = r2(ex.amount - val); ex.note += ' · পরে পেলাম ' + part.name + ' ' + bnd(qty); }
  job.entries.push({ t: stamp(), by: ACTOR, kind: 'return', qty, pid: row.pid, text: 'পরে পেলাম · ' + part.name + ' ' + bnd(qty) + ' · খরচ কমলো ' + tkB(val) });
}
const tkB = (n) => '৳' + bnd(r2(n));

// ---------- delivery: goods wait in "পথে" (transit) until delivered ----------
export const DSTAT = { pending: ['tag n', 'পাঠানো বাকি'], onway: ['tag', 'পথে'], partial: ['tag g', 'আংশিক'], delivered: ['tag g', 'পৌঁছেছে'], returned: ['tag r', 'ফেরত এসেছে'] };
export const isDel = (s) => !!(s && s.delivery);
export const notYet = (s) => isDel(s) && (s.delivery.status === 'pending' || s.delivery.status === 'onway');
// Reserve goods for a delivery memo: off the shelf, into transit.
export function reserveOut(d, pid, vid, qty, ref, date, link) {
  const fifo = stockOut(d, pid, vid, qty, 'reserve', ref, date, link);
  const p = d.products.find((x) => x.id === pid); p.transit = (p.transit || 0) + qty;
  mv(d, pid, 'reserve', qty, 'transit', ref, 0, date, vid);
  return fifo;
}
export function transitMove(d, pid, vid, qty, type, ref) {
  const p = d.products.find((x) => x.id === pid); p.transit = (p.transit || 0) - qty;
  mv(d, pid, type, -qty, 'transit', ref, 0, undefined, vid);
}
// What a memo really sold: delivered quantity for delivery memos, nothing until delivered.
export function effItems(s) {
  if (!isDel(s)) return s.items;
  if (notYet(s)) return [];
  return s.items.map((i, k) => ({ ...i, qty: (s.delivery.got || [])[k] ?? i.qty })).filter((i) => i.qty > 0);
}
export const effDate = (s) => (isDel(s) ? (s.delivery.doneAt || '').slice(0, 10) : s.date);
const roundOf = (s) => (isDel(s) && (notYet(s) || s.delivery.status === 'returned') ? 0 : s.roundAdj || 0);
export const effTotal = (s) => r2(effItems(s).reduce((a, i) => a + i.qty * i.price, 0) + roundOf(s));

// ---------- seed ----------
const CAT_TREE = [
  ['চার্জার', ['টাইপ-সি চার্জার', 'কার চার্জার', 'মাইক্রো ইউএসবি চার্জার']],
  ['ক্যাবল', ['টাইপ-সি ক্যাবল', 'লাইটনিং ক্যাবল']],
  ['ব্যাটারি', ['নোকিয়া ব্যাটারি', 'স্মার্টফোন ব্যাটারি']],
  ['ডিসপ্লে', ['স্যামসাং ডিসপ্লে', 'শাওমি ডিসপ্লে']],
  ['পাওয়ার ব্যাংক', []],
  ['নিজস্ব মাল', []],
  ['যন্ত্রাংশ', ['সার্কিট', 'বডি ও কভার', 'প্যাকেট', 'স্ক্রু']],
  ['এক্সেসরিজ', ['ব্যাক কভার', 'গ্লাস প্রটেক্টর']],
];
const BIG_TOPS = ['হেডফোন', 'স্পিকার', 'মেমোরি কার্ড', 'স্মার্টওয়াচ', 'ক্যামেরা লেন্স', 'চার্জিং পোর্ট', 'মাইক', 'ভাইব্রেটর', 'বাটন', 'ফ্লেক্স ক্যাবল', 'হাউজিং', 'টুলস', 'আঠা ও কেমিক্যাল', 'ব্লুটুথ ডিভাইস', 'রাউটার', 'ওটিজি', 'সিম ট্রে', 'রিঙ্গার', 'ব্যাক গ্লাস', 'ব্যাটারি কানেক্টর'];
const BRANDS = ['স্যামসাং', 'শাওমি', 'অপো', 'ভিভো', 'রিয়েলমি', 'আইফোন', 'টেকনো', 'ইনফিনিক্স', 'সিম্ফনি'];
const MODELS = ['A10', 'A20', 'A30', 'Note 8', 'Note 9', 'Y12', 'Y20', 'C11', 'Spark 7', 'Hot 10', 'i95'];

export function seed(size = 'small') {
  const db = {
    v: 4,
    settingsLog: [],
    settings: { shop: 'রাফিয়া টেলিকম', address: 'সদর রোড, ভোলা', phone: '01711-000000', device: 'A', costing: 'avg', rounding: 'off', openingCash: 50000, online: false, pending: 3, memoNo: 1001, orderNo: 51, grnNo: 201, printer: '58', skuNo: 0, bcNo: 0, demo: size,
      trxRequired: true,
      payAccounts: [
        { id: 'a1', type: 'bkash', holder: 'owner', name: 'মালিক', number: '01711-000000', charge: 2 },
        { id: 'a2', type: 'nagad', holder: 'u3', name: 'জয়', number: '01911-222222', charge: 1.5 },
        { id: 'a3', type: 'bank', holder: 'owner', name: 'DBBL', number: '123-456-789', charge: null },
      ],
      barcode: { on: false, size: '38x25', showPrice: true, showShop: true, afterGrn: true } },
    roles: [
      { id: 'owner', name: 'মালিক', locked: true, perms: ALL_PERMS },
      { id: 'sr', name: 'বিক্রয় প্রতিনিধি (SR)', perms: ['order', 'collect', 'memos', 'returns', 'retList', 'customers'] },
      { id: 'dsr', name: 'বিতরণ প্রতিনিধি (DSR)', perms: ['collect', 'memos', 'returns', 'retList', 'customers'] },
    ],
    staff: [
      { id: 'u1', name: 'রফিক', phone: '01711-000000', pin: '1234', role: 'owner', active: true, overrides: {} },
      { id: 'u2', name: 'সুমন', phone: '01811-111111', pin: '1111', role: 'sr', active: true, overrides: { make: true } },
      { id: 'u3', name: 'জয়', phone: '01911-222222', pin: '2222', role: 'dsr', active: true, overrides: {} },
    ],
    categories: [], lines: [], products: [], customers: [], suppliers: [], sales: [], payments: [], returns: [], repairs: [], losses: [], orders: [], grns: [], supReturns: [],
    supplierPayments: [], expenses: [], priceLog: [], assemblies: [], closings: [], moves: [], trips: [], recentSuppliers: ['s1', 's2'], recentBuyers: ['c1', 'c2'], recentCats: [],
  };
  // categories (stored as a tree with parentId; the UI shows two levels)
  const catId = {};
  const addCat = (name, parentId = null) => { const id = 'k' + (db.categories.length + 1); db.categories.push({ id, name, parentId }); catId[(parentId ? parentId + '/' : '') + name] = id; return id; };
  CAT_TREE.forEach(([top, kids]) => { const t = addCat(top); kids.forEach((k) => addCat(k, t)); });
  const K = (top, child) => (child ? catId[catId[top] + '/' + child] : catId[top]);

  // products
  const P = (id, name, cat, type, cost, ws, min, lowAt, w, icon, extra = {}) => {
    const p = { id, name, catId: cat, type, cost, lastCost: cost, ws, min, stock: 0, lowAt, warranty: w, icon, damaged: 0, repaired: 0, serial: false, bom: [], tags: [], hasVar: false, variants: [], batches: [], ...extra };
    p.variants = [newVariant(db)]; db.products.push(p); return p;
  };
  const M6 = { n: 6, u: 'm' };
  P('p1', '২০W টাইপ-সি চার্জার', K('চার্জার', 'টাইপ-সি চার্জার'), 'trade', 150, 170, 180, 5, M6, 'p_charger', { tags: ['ফাস্ট চার্জার', 'চাপা চার্জার', 'PD'] });
  P('p2', 'চার্জার ক্যাবল ১মি', K('ক্যাবল', 'টাইপ-সি ক্যাবল'), 'trade', 60, 90, 120, 5, null, 'p_cable', { tags: ['ডাটা ক্যাবল', 'USB'] });
  P('p3', 'কার চার্জার ডুয়াল', K('চার্জার', 'কার চার্জার'), 'trade', 210, 240, 250, 4, { n: 3, u: 'm' }, 'p_car', { tags: ['গাড়ির চার্জার'] });
  P('p4', 'পাওয়ার ব্যাংক ১০০০০', K('পাওয়ার ব্যাংক'), 'trade', 850, 950, 1050, 3, M6, 'p_power', { serial: true });
  P('p5', 'ব্যাটারি BL-5C', K('ব্যাটারি', 'নোকিয়া ব্যাটারি'), 'trade', 180, 210, 250, 5, { n: 15, u: 'd' }, 'p_battery', { tags: ['নোকিয়া ব্যাটারি', 'বাটন ফোনের ব্যাটারি'] });
  P('p6', 'ডিসপ্লে A10', K('ডিসপ্লে', 'স্যামসাং ডিসপ্লে'), 'trade', 1400, 1550, 1700, 2, { n: 7, u: 'd' }, 'p_display', { tags: ['স্ক্রিন', 'LCD', 'স্যামসাং A10'] });
  P('p7', 'রফিক ফাস্ট চার্জার', K('নিজস্ব মাল'), 'assembled', 105, 160, 180, 10, M6, 'p_charger', { bom: [{ pid: 'p8', qty: 1 }, { pid: 'p9', qty: 1 }, { pid: 'p10', qty: 1 }], tags: ['নিজের চার্জার'] });
  P('p8', 'চার্জার সার্কিট', K('যন্ত্রাংশ', 'সার্কিট'), 'part', 70, 0, 0, 20, null, 'p_chip');
  P('p9', 'চার্জার বডি', K('যন্ত্রাংশ', 'বডি ও কভার'), 'part', 25, 0, 0, 20, null, 'p_body');
  P('p10', 'প্যাকেট ও বক্স', K('যন্ত্রাংশ', 'প্যাকেট'), 'part', 10, 0, 0, 30, null, 'p_pack');
  P('p11', 'বডি স্ক্রু (প্রতিটি)', K('যন্ত্রাংশ', 'স্ক্রু'), 'part', 2.5, 0, 0, 100, null, 'p_body');
  const cover = P('p12', 'সিলিকন ব্যাক কভার A20', K('এক্সেসরিজ', 'ব্যাক কভার'), 'trade', 45, 70, 90, 5, null, 'p_display', { tags: ['কভার', 'কেস'], hasVar: true });
  cover.variants = [newVariant(db, 'কালো'), newVariant(db, 'নীল'), newVariant(db, 'স্বচ্ছ')];

  // lines + buyers
  // Bhola: one লাইন per upazila
  const UPAZILA = ['ভোলা সদর', 'বোরহানউদ্দিন', 'দৌলতখান', 'লালমোহন', 'চরফ্যাশন', 'তজুমদ্দিন', 'মনপুরা'];
  db.lines = UPAZILA.map((u, i) => ({ id: 'l' + (i + 1), name: u + ' লাইন' }));
  const C = (id, name, kind, phone, line, extra = {}) => ({ id, name, kind, phone, wa: phone, sameWa: true, line, address: '', photo: null, limit: 0, payDay: '', openingDue: 0, ...extra });
  db.customers = [
    C('c1', 'শাপলা টেলিকম', 'b2b', '01711-000001', 'l1', { limit: 30000, payDay: 'শুক্রবার', openingDue: 24300, address: 'নতুন বাজার, ভোলা' }),
    C('c2', 'মা মোবাইল সেন্টার', 'b2b', '01811-000002', 'l2', { limit: 15000, payDay: 'বৃহস্পতিবার', openingDue: 6000, wa: '01911-222333', sameWa: false, address: 'বোরহানউদ্দিন বাজার' }),
    C('c3', 'নিউ সিটি টেলিকম', 'b2b', '01911-000003', 'l5', { address: 'চরফ্যাশন বাজার' }),
    C('c4', 'করিম ভাই', 'b2c', '01611-000004', ''),
  ];
  const shopWords = ['আল-মদিনা', 'সততা', 'বিসমিল্লাহ', 'ভাই ভাই', 'নিউ স্টার', 'রূপসী', 'জননী', 'সোনার বাংলা', 'মেঘনা', 'পদ্মা', 'যমুনা', 'আলিফ', 'মুন', 'সান', 'গ্রীন', 'ফ্রেন্ডস', 'ডিজিটাল', 'স্মার্ট', 'হক', 'রহমান'];
  const shopTypes = ['টেলিকম', 'মোবাইল সেন্টার', 'মোবাইল হাউস', 'ইলেকট্রনিক্স', 'মোবাইল কর্নার'];

  const nShops = size === 'big' ? 300 : 44;
  for (let i = 0; i < nShops; i += 1) {
    const ph = String(20000000 + i * 1373).slice(0, 8);
    const li = i % 7; const mk = UPAZILA[li] + ' বাজার';
    const nm = shopWords[i % 20] + ' ' + shopTypes[Math.floor(i / 20) % 5] + (Math.floor(i / 100) ? ' (' + mk + (Math.floor(i / 100) === 2 ? ' ২' : '') + ')' : '');
    db.customers.push(C('c' + (10 + i), nm, 'b2b', '017' + ph.slice(0, 2) + '-' + ph.slice(2), 'l' + (li + 1), { openingDue: i % 3 === 0 ? 500 * ((i % 7) + 1) : 0, address: mk }));
  }

  // suppliers
  // suppliers send goods from Dhaka to Bhola
  const supNames = ['আল-আমিন ট্রেডার্স (পাটুয়াটুলী, ঢাকা)', 'স্টার ইলেকট্রনিক্স (গুলিস্তান, ঢাকা)', 'নিউ মার্কেট পার্টস (ঢাকা)', 'বিসমিল্লাহ এন্টারপ্রাইজ (পাটুয়াটুলী, ঢাকা)', 'সিটি মোবাইল হাউস (গুলিস্তান, ঢাকা)', 'রহমান ব্রাদার্স (ঢাকা)', 'সুন্দরবন ইলেকট্রিক (গুলিস্তান, ঢাকা)', 'মদিনা ট্রেডিং (পাটুয়াটুলী, ঢাকা)', 'এশিয়া টেলিকম সাপ্লাই (ঢাকা)', 'সোনালী এন্টারপ্রাইজ (ঢাকা)', 'ঢাকা চার্জার হাউস', 'পাটুয়াটুলী পার্টস সেন্টার (ঢাকা)'];
  db.suppliers = supNames.map((n, i) => ({ id: 's' + (i + 1), name: n, phone: '015' + (11000000 + i * 7), openingDue: [0, 2500, 0, 1800, 0, 0, 4200, 0, 0, 650, 0, 0][i] }));

  // big demo: ~200 categories, ~2,000 products
  if (size === 'big') {
    BIG_TOPS.forEach((top, ti) => {
      const t = addCat(top);
      BRANDS.forEach((b, bi) => {
        const k = addCat(b + ' ' + top, t);
        for (let m = 0; m < 11; m += 1) {
          const cost = 40 + ((ti * 37 + bi * 13 + m * 7) % 60) * 10;
          P('g' + ti + '_' + bi + '_' + m, b + ' ' + MODELS[m] + ' ' + top, k, 'trade', cost, Math.round(cost * 1.15), Math.round(cost * 1.25), 3, (m % 3 === 0) ? { n: 1, u: 'm' } : null, 'box', { tags: [MODELS[m], b] });
        }
      });
    });
  }

  // ----- history, applied in date order so stock, average cost and FIFO batches stay consistent -----
  const ev = [];
  const at = (off, fn, order = 1) => ev.push({ off, order, fn });
  const pm = Object.fromEntries(db.products.map((p) => [p.id, p]));
  const cm = Object.fromEntries(db.customers.map((c) => [c.id, c]));
  const opening = { p1: 24, p2: 4, p3: 13, p4: 5, p5: 13, p6: 3, p7: 4, p8: 30, p9: 30, p10: 40 };
  Object.entries(opening).forEach(([pid, q]) => at(-30, () => stockIn(db, pid, null, q, pm[pid].cost, 'opening', '', dayISO(-30)), 0));
  at(-30, () => { [[0, 12], [1, 8], [2, 10]].forEach(([i, q]) => stockIn(db, 'p12', cover.variants[i].id, q, 45, 'opening', '', dayISO(-30))); }, 0);
  if (size === 'big') db.products.filter((p) => p.id.startsWith('g')).forEach((p, i) => at(-30, () => stockIn(db, p.id, null, 5 + (i % 40), p.cost, 'opening', '', dayISO(-30)), 0));

  const G = (off, sid, items, paid) => at(off, () => {
    const no = db.settings.grnNo; db.settings.grnNo += 1; const date = dayISO(off);
    db.grns.push({ id: uid(), no, date, supplierId: sid, challan: '', items: items.map(([pid, qty, cost]) => ({ pid, vid: pm[pid].variants[0].id, qty, cost })), paid });
    items.forEach(([pid, qty, cost]) => { stockIn(db, pid, null, qty, cost, 'grn', 'GRN ' + docNo(db, no), date); pm[pid].lastCost = cost; });
  });
  G(-25, 's2', [['p8', 100, 70], ['p9', 120, 25], ['p10', 150, 10]], 10200);
  G(-18, 's1', [['p4', 6, 850], ['p6', 3, 1400], ['p5', 10, 180]], 9000);
  G(-17, 's3', [['p11', 400, 2.5], ['p2', 10, 60]], 1600);
  G(-7, 's1', [['p1', 50, 145]], 4000);
  G(-1, 's2', [['p8', 60, 70], ['p9', 20, 25]], 4000);

  const A = (off, pid, qty) => at(off, () => {
    const date = dayISO(off); const p = pm[pid]; let unit = 0;
    p.bom.forEach((b) => { unit += stockOut(db, b.pid, null, b.qty * qty, 'used', p.name, date) * b.qty; });
    stockIn(db, pid, null, qty, r2(unit), 'make', 'তৈরি', date);
    db.assemblies.push({ date, pid, qty, unitCost: r2(unit) });
  });
  A(-22, 'p7', 60); A(-10, 'p7', 30);

  const S = (off, cid, staff, lines, paid, opts = {}) => at(off, () => {
    const no = db.settings.memoNo; db.settings.memoNo += 1; const date = dayISO(off); const b2b = cid && cm[cid].kind === 'b2b';
    const items = lines.map((l) => {
      if (l.quick) return { pid: null, vid: null, name: l.name, variant: null, qty: l.qty, price: l.price, cost: 0, costFifo: 0, min: 0, quick: true, matched: false, reviewed: false, warrantyUntil: null, warranty: null };
      const [pid, qty, price, vi] = l; const p = pm[pid]; const v = p.variants[vi || 0];
      const avg = p.cost; const fifo = opts.delivery ? reserveOut(db, pid, v.id, qty, 'মেমো ' + docNo(db, no), date) : stockOut(db, pid, v.id, qty, 'sale', 'মেমো ' + docNo(db, no), date);
      return { pid, vid: v.id, name: p.name + (v.name ? ' · ' + v.name : ''), variant: 'new', qty, price, cost: avg, costFifo: fifo, min: b2b ? p.ws : p.min, quick: false, matched: true, reviewed: !!opts.reviewed, warranty: p.warranty, warrantyUntil: !b2b && p.warranty ? addPeriod(date, p.warranty) : null };
    });
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    const pd = paid === 'full' ? total : paid;
    db.sales.push({ id: uid(), no, date, time: opts.time || '১১:৩০', customerId: cid, staff, items, total, paid: pd, due: total - pd, kind: 'sale', refNo: null, orderId: null, note: '', delivery: opts.delivery ? { status: 'pending', tripId: null, got: [], log: [] } : null });
  });
  S(-20, 'c1', 'রফিক', [['p7', 20, 165]], 0);
  S(-16, 'c2', 'সুমন', [['p7', 15, 170], ['p2', 10, 95]], 1000);
  S(-13, 'c1', 'জয়', [['p1', 20, 170]], 0);
  S(-10, null, 'সুমন', [['p5', 2, 280], ['p12', 2, 90, 0]], 'full');
  S(-8, 'c3', 'রফিক', [['p7', 25, 165], ['p4', 2, 980]], 'full');
  S(-5, null, 'জয়', [['p1', 3, 240], ['p3', 1, 280], ['p12', 1, 95, 1]], 'full');
  S(-3, 'c2', 'সুমন', [['p6', 1, 1650]], 1000, { reviewed: true });
  S(-1, null, 'সুমন', [['p1', 2, 250]], 'full');
  S(0, null, 'সুমন', [['p1', 1, 250]], 'full', { time: '১০:১৫' });
  S(0, null, 'সুমন', [['p5', 1, 300], ['p2', 1, 100]], 'full', { time: '১১:৪০' });
  S(0, 'c4', 'জয়', [['p4', 1, 1100]], 300, { time: '১২:২০' });
  S(0, null, 'জয়', [{ quick: true, name: 'ইয়ারফোন', qty: 1, price: 150 }], 'full', { time: '১:০৫' });
  // delivery memos for distant shops
  S(-2, 'c14', 'রফিক', [['p1', 10, 170], ['p3', 2, 240]], 0, { delivery: true, time: '৪:১০' });
  S(-2, 'c16', 'রফিক', [['p5', 6, 210]], 0, { delivery: true, time: '৪:২০' });
  S(0, 'c2', 'রফিক', [['p7', 12, 160]], 0, { delivery: true, time: '১২:৫০' });
  S(0, 'c11', 'রফিক', [['p4', 2, 950]], 0, { delivery: true, time: '১:৩০' });

  const W = (off, saleNo, cid, pid, outcome) => at(off, () => {
    const date = dayISO(off); const p = pm[pid];
    stockOut(db, pid, null, 1, 'replace', 'মেমো ' + docNo(db, saleNo), date);
    mv(db, pid, 'faulty', 1, outcome === 'repair' ? 'repair' : 'damaged', 'মেমো ' + docNo(db, saleNo), 0, date);
    if (outcome === 'damaged') p.damaged += 1;
    db.returns.push({ id: uid(), date, type: 'warranty', saleNo, customerId: cid, pid, name: p.name, qty: 1, amount: 0, costOut: p.cost, method: null, reason: 'নষ্ট', outcome, staff: 'রফিক' });
  }, 2);
  W(-15, 1001, 'c1', 'p7', 'repair'); W(-12, 1001, 'c1', 'p7', 'repair'); W(-9, 1003, 'c1', 'p1', 'damaged');
  W(-7, 1002, 'c2', 'p7', 'repair'); W(-4, 1005, 'c3', 'p7', 'repair');
  at(-14, () => { pm.p7.repaired += 1; mv(db, 'p7', 'fixrep', -1, 'repair', 'মেমো ১০০১', 0, dayISO(-14)); mv(db, 'p7', 'fixrep', 1, 'repaired', 'মেমো ১০০১', 0, dayISO(-14)); }, 3);
  at(-11, () => { mv(db, 'p7', 'scrap', -1, 'repair', 'মেমো ১০০১', 105, dayISO(-11)); db.losses.push({ id: uid(), date: dayISO(-11), pid: 'p7', qty: 1, amount: 105, reason: 'মেরামত হয়নি' }); }, 3);
  db.repairs = [
    { id: uid(), pid: 'p7', date: dayISO(-15), saleNo: 1001, status: 'fixed-repaired', cost: 20, note: '' },
    { id: uid(), pid: 'p7', date: dayISO(-12), saleNo: 1001, status: 'scrap', cost: 0, note: '' },
    { id: uid(), pid: 'p7', date: dayISO(-7), saleNo: 1002, status: 'queue', cost: 0, note: '' },
    { id: uid(), pid: 'p7', date: dayISO(-4), saleNo: 1005, status: 'queue', cost: 0, note: '' },
  ];

  ev.sort((a, b) => a.off - b.off || a.order - b.order).forEach((e) => e.fn());
  // production jobs: one finished, one running after a partial approval, one waiting for the owner
  {
    const takeAll = (j, n, date) => ['p8', 'p9', 'p10'].forEach((x) => jobTake(db, j, x, n, date));
    const tickAll = (j, date) => (j.checks || []).forEach((c) => jobTick(db, j, c.id, date));
    setActor('জয়'); const k = jobStart(db, { pid: 'p7', target: 10, labour: 5, start: dayISO(-6), byId: 'u3', by: 'জয়' }, dayISO(-6));
    jobMade(db, k, 8, dayISO(-6)); jobFail(db, k, [{ pid: 'p8', qty: 2 }], dayISO(-6)); jobTake(db, k, 'p8', 2, dayISO(-5)); jobMade(db, k, 2, dayISO(-5)); jobSubmit(db, k, dayISO(-5));
    setActor('রফিক'); tickAll(k, dayISO(-5)); jobFinish(db, k, dayISO(-5));
    setActor('সুমন'); const j = jobStart(db, { pid: 'p7', target: 25, labour: 0, start: dayISO(-4), byId: 'u2', by: 'সুমন' }, dayISO(-4));
    jobMade(db, j, 15, dayISO(-4)); jobFail(db, j, [{ pid: 'p8', qty: 1 }, { pid: 'p9', qty: 1 }], dayISO(-4)); jobSubmit(db, j, dayISO(-3));
    setActor('রফিক'); tickAll(j, dayISO(-3)); jobPartial(db, j, 'বাকি ১০টা এই সপ্তাহে', dayISO(-3));
    setActor('সুমন'); jobTake(db, j, 'p8', 2, dayISO(-2)); jobTake(db, j, 'p9', 1, dayISO(-2)); jobMade(db, j, 6, dayISO(-2)); jobFail(db, j, [{ pid: 'p8', qty: 1 }], dayISO(-1));
    const r = jobStart(db, { pid: 'p7', target: 12, labour: 0, start: dayISO(-2), byId: 'u2', by: 'সুমন' }, dayISO(-2));
    jobMade(db, r, 5, dayISO(-2)); jobFail(db, r, [{ pid: 'p10', qty: 1 }], dayISO(-1)); jobReturn(db, r, 'p10', 6, dayISO(-1)); jobSubmit(db, r, dayISO(-1));
    setActor('');
  }

  db.payments = [
    { id: uid(), date: dayISO(-6), customerId: 'c1', amount: 5000, staff: 'রফিক' },
    { id: uid(), date: dayISO(-2), customerId: 'c2', amount: 2000, staff: 'সুমন' },
    { id: uid(), date: today(), customerId: 'c1', amount: 1000, staff: 'জয়' },
  ];
  db.supplierPayments = [{ id: uid(), date: dayISO(-3), supplierId: 's2', amount: 1000 }];
  // a trip that left yesterday with জয় and isn't closed yet
  const dm = db.sales.filter((x) => x.delivery && x.date === dayISO(-2));
  db.trips = [{ id: 't1', no: 1, date: dayISO(-2), personId: 'u3', person: 'জয়', by: 'রফিক', at: dayISO(-2) + ' 17:00', memoNos: dm.map((x) => x.no), status: 'open', pickups: [], notes: [] }];
  dm.forEach((x) => { x.delivery.status = 'onway'; x.delivery.tripId = 't1'; x.delivery.log.push({ t: dayISO(-2) + ' 17:00', by: 'রফিক', text: 'ট্রিপে দিলেন · জয়' }); });
  const ord = (cid, staff, items) => { const no = db.settings.orderNo; db.settings.orderNo += 1; db.orders.push({ id: 'o' + no, no, date: today(), customerId: cid, staff, status: 'request', note: '', items: items.map(([pid, qty]) => ({ pid, vid: pm[pid].variants[0].id, qty, price: pm[pid].ws })), log: [{ t: today(), text: 'অর্ডার নিলেন ' + staff }], billNo: null }); };
  ord('c2', 'সুমন', [['p1', 20], ['p2', 10]]);
  ord('c1', 'জয়', [['p7', 15], ['p3', 2]]);
  db.expenses = [
    { id: uid(), date: dayISO(-10), cat: 'দোকান ভাড়া', amount: 8000, note: '', staff: 'রফিক' },
    { id: uid(), date: dayISO(-3), cat: 'কারেন্ট বিল', amount: 1200, note: '', staff: 'রফিক' },
    { id: uid(), date: dayISO(-1), cat: 'চা-নাস্তা', amount: 60, note: '', staff: 'সুমন' },
    { id: uid(), date: today(), cat: 'যাতায়াত', amount: 200, note: 'রিকশা', staff: 'সুমন' },
  ];
  db.priceLog = [{ date: dayISO(-6), pid: 'p1', field: 'min', from: 170, to: 180 }];
  db.recentCats = [K('চার্জার'), K('ক্যাবল')];
  // demo: yesterday was closed (made last, after all of yesterday's records)
  { const y = dayISO(-1); const c = dayCash(db, y); db.closings.push({ date: y, expected: c.expected, counted: c.expected, diff: 0, note: '', out: 0, by: 'রফিক', at: y + ' 21:30' }); }
  return db;
}

// ---------- selectors ----------
export const pById = (db, id) => db.products.find((p) => p.id === id);
export const cById = (db, id) => db.customers.find((c) => c.id === id);
export const sById = (db, id) => db.suppliers.find((s) => s.id === id);
export const kById = (db, id) => db.categories.find((k) => k.id === id);
// A memo made on this phone is first a plain number (1001); once the server has it, it is 'BK-1001' — find it either way.
export const saleByNo = (db, no) => db.sales.find((s) => s.no === no) || (typeof no === 'number' ? db.sales.find((s) => s.no === deviceCode(db) + '-' + no) : null) || null;
export const live = (db) => db.sales.filter((s) => !s.cancelled);
export const grnByNo = (db, no) => db.grns.find((g) => g.no === no);
// Round a memo total for cash: off | near (nearest taka) | down (customer's favour)
export function roundTotal(raw, mode) {
  if (mode === 'near') return Math.round(raw);
  if (mode === 'down') return Math.floor(raw + 1e-9);
  return r2(raw);
}
export const lineName = (db, id) => (db.lines.find((l) => l.id === id) || {}).name || '';
export const waOf = (c) => (c ? (c.sameWa ? c.phone : c.wa || c.phone) : '');
export const catPath = (db, id) => { const k = kById(db, id); if (!k) return ''; const p = k.parentId && kById(db, k.parentId); return p ? p.name + ' › ' + k.name : k.name; };
export const catTop = (db, id) => { let k = kById(db, id); while (k && k.parentId) k = kById(db, k.parentId); return k ? k.id : null; };
export const inCat = (db, p, cid) => { if (!cid) return true; let k = kById(db, p.catId); while (k) { if (k.id === cid) return true; k = k.parentId && kById(db, k.parentId); } return false; };
let DIG = 'bn';
export const setDataDigits = (d) => { DIG = d === 'en' ? 'en' : 'bn'; };
const bnd = (n) => (DIG === 'en' ? String(n).replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c)) : String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]));
export const grnTotal = (g) => r2(g.items.reduce((a, i) => a + r2(i.qty * i.cost), 0));
export const costOf = (db, i) => (db.settings.costing === 'fifo' && i.costFifo != null ? i.costFifo : i.cost);
// Search matches product name, tags, SKU or barcode.
export function matchProduct(p, q) {
  if (!q) return true;
  const t = q.trim().toLowerCase();
  return p.name.toLowerCase().includes(t) || p.tags.some((x) => x.toLowerCase().includes(t)) || p.variants.some((v) => v.sku.toLowerCase() === t || (v.barcode && v.barcode === t) || (v.name && v.name.includes(t)));
}
export function byBarcode(db, code) {
  for (const p of db.products) { const v = p.variants.find((x) => x.barcode && x.barcode === code); if (v) return { p, v }; }
  return null;
}

// Online money not yet ticked "পেয়েছি" (and not marked "পাইনি").
export function unverifiedOnline(db) {
  const out = [];
  live(db).forEach((s) => salePays(s).forEach((x, i) => { if (!isCash(x) && !x.verified && !x.rejected) out.push({ kind: 'sale', no: s.no, i, amount: x.amount, date: s.date }); }));
  db.payments.forEach((p) => { if (!isCash(p) && !p.verified && !p.rejected && !(p.tripId && !p.handedAt)) out.push({ kind: 'pay', id: p.id, amount: p.amount, date: p.date }); });
  return out;
}
// Owner: the money never arrived. revert = the customer owes it again; loss = keep their payment, count it as the shop's loss.
export function rejectOnline(d, ref, mode, note) {
  const rec = { t: stamp(), by: ACTOR, mode, note };
  let amount = 0; let cid = null; let label = '';
  if (ref.kind === 'sale') { const s = d.sales.find((x) => x.no === ref.no); const x = s.pays[ref.i]; x.rejected = rec; amount = x.amount; cid = s.customerId; label = 'মেমো ' + docNo(d, s.no);
    if (mode === 'revert') { s.paid = r2(s.paid - amount); s.due = r2(s.due + amount); }
    (s.history = s.history || []).push({ t: rec.t, by: ACTOR, text: 'অনলাইনের ' + tkB(amount) + ' পাইনি — ' + (mode === 'revert' ? 'বাকিতে ফেরত গেল' : 'আমাদের ভুল, বাকি কমানোই থাকলো') + ' · ' + note }); }
  else { const p = d.payments.find((x) => x.id === ref.id); p.rejected = rec; amount = p.amount; cid = p.customerId; label = 'টাকা পেলাম'; }
  if (mode === 'loss') d.losses.push({ id: uid(), date: today(), pid: null, qty: 0, amount, reason: 'অনলাইনের টাকা পাইনি · ' + label + ' · ' + note, by: ACTOR });
  const c = cid && d.customers.find((x) => x.id === cid); if (c) logTo(c, 'অনলাইনের ' + tkB(amount) + ' পাইনি — ' + (mode === 'revert' ? 'বাকিতে ফেরত গেল' : 'আমাদের ভুল') + ' · ' + note);
}
export function customerDue(db, cid) {
  const c = cById(db, cid); if (!c) return 0;
  const sales = live(db).filter((s) => s.customerId === cid && !notYet(s)).reduce((a, s) => a + s.due, 0);
  const pays = db.payments.filter((p) => p.customerId === cid && !(p.rejected && p.rejected.mode === 'revert')).reduce((a, p) => a + p.amount, 0);
  const rets = db.returns.filter((r) => r.customerId === cid && r.type === 'commercial' && r.method === 'due').reduce((a, r) => a + r.amount, 0);
  return r2(c.openingDue + sales - pays - rets);
}
export function ledger(db, cid) {
  const c = cById(db, cid); const rows = [];
  db.sales.filter((s) => s.customerId === cid && s.kind === 'sale').forEach((s) => rows.push(s.cancelled ? { date: s.date, text: 'মেমো ' + docNo(db, s.no) + ' (বাতিল)', inn: 0, out: 0, memo: s.no }
    : notYet(s) ? { date: s.date, text: 'মেমো ' + docNo(db, s.no) + ' (আসছে · ৳' + bnd(s.total) + ')', inn: 0, out: 0, memo: s.no }
    : { date: isDel(s) ? effDate(s) || s.date : s.date, text: 'মেমো ' + docNo(db, s.no) + (isDel(s) ? ' (পৌঁছেছে)' : ''), inn: s.paid, out: s.total, memo: s.no }));
  db.payments.filter((p) => p.customerId === cid).forEach((p) => rows.push(p.rejected && p.rejected.mode === 'revert' ? { date: p.date, text: 'টাকা দিলো (পাইনি · বাকিতে ফেরত গেল)', inn: 0, out: 0 } : { date: p.date, text: 'টাকা দিলো' + (p.staff ? ' · নিলেন ' + p.staff : '') + (p.rejected ? ' (পাইনি · আমাদের ভুল)' : ''), inn: p.amount, out: 0 }));
  db.returns.filter((r) => r.customerId === cid && r.type === 'commercial').forEach((r) => rows.push({ date: r.date, text: 'ফেরত: ' + r.name, inn: r.method === 'due' ? r.amount : 0, out: 0, memo: r.saleNo }));
  db.returns.filter((r) => r.customerId === cid && r.type === 'warranty').forEach((r) => rows.push({ date: r.date, text: 'ওয়ারেন্টি বদল: ' + r.name, inn: 0, out: 0, memo: r.saleNo }));
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  if (c && c.openingDue) rows.push({ date: '', text: 'আগের খাতার বাকি', inn: 0, out: c.openingDue });
  return rows;
}
// Goods billed for delivery but not yet received by the shop.
export const coming = (db, cid) => r2(live(db).filter((s) => s.customerId === cid && notYet(s)).reduce((a, s) => a + s.total - s.paid, 0));
export function supplierDue(db, sid) {
  const s = sById(db, sid); if (!s) return 0;
  const g = db.grns.filter((x) => x.supplierId === sid).reduce((a, x) => a + grnTotal(x) - x.paid, 0);
  const pay = db.supplierPayments.filter((p) => p.supplierId === sid).reduce((a, p) => a + p.amount, 0);
  const back = (db.supReturns || []).filter((r) => r.supplierId === sid).reduce((a, r) => a + r.total - r.cash, 0); // নগদ পেলাম doesn't cut the due
  return r2(s.openingDue + g - pay - back);
}
export function supplierLedger(db, sid) {
  const s = sById(db, sid); const rows = [];
  db.grns.filter((g) => g.supplierId === sid).forEach((g) => rows.push({ date: g.date, text: 'GRN ' + docNo(db, g.no) + ' · ' + bnd(g.items.length) + 'টি মাল' + (g.by ? ' · ' + g.by : ''), inn: g.paid, out: grnTotal(g), grn: g.no }));
  db.supplierPayments.filter((p) => p.supplierId === sid).forEach((p) => rows.push({ date: p.date, text: 'টাকা দিলাম' + (p.by ? ' · ' + p.by : ''), inn: p.amount, out: 0 }));
  (db.supReturns || []).filter((r) => r.supplierId === sid).forEach((r) => rows.push({ date: r.date, text: 'ফেরত ' + docNo(db, r.no) + ' · ' + bnd(r.items.length) + 'টি মাল' + (r.cash ? ' · নগদ পেলাম ৳' + bnd(r.cash) : '') + (r.by ? ' · ' + r.by : ''), inn: r2(r.total - r.cash), out: 0, supRet: r.id }));
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  if (s && s.openingDue) rows.push({ date: '', text: 'আগের পাওনা', inn: 0, out: s.openingDue });
  return rows;
}
export function flags(db) {
  const out = [];
  live(db).forEach((s) => s.items.forEach((it, idx) => {
    if (it.quick || it.reviewed) return;
    if (it.price < it.min) out.push({ sale: s, it, idx, kind: 'min' });
    else if (it.cost && it.price < it.cost) out.push({ sale: s, it, idx, kind: 'cost' });
  }));
  return out;
}
// Credit beyond a shop's limit: flagged for the owner, never blocked.
export const overLimitSales = (db) => live(db).filter((s) => s.overLimit && !s.overLimit.ok);
// Expenses written by staff (not the owner), waiting for the owner's "ঠিক আছে".
export const staffExpenses = (db) => db.expenses.filter((e) => e.byId && !e.ok && (db.staff.find((u) => u.id === e.byId) || {}).role !== 'owner');
// Cash taken out of the drawer by staff (refunds, supplier cash): the owner sees each one.
export function staffCashOuts(db) {
  const notOwner = (id) => id && (db.staff.find((u) => u.id === id) || {}).role !== 'owner';
  const out = [];
  db.returns.filter((r) => r.type === 'commercial' && r.method === 'cash' && !r.tripId && notOwner(r.byId) && !r.ok).forEach((r) => out.push({ kind: 'ret', id: r.id, amount: r.amount, by: r.staff, text: 'নগদ ফেরত · ' + ((db.customers.find((c) => c.id === r.customerId) || {}).name || 'সাধারণ') + ' · মেমো ' + docNo(db, r.saleNo) + ' · ' + r.name + ' ' + bnd(r.qty) + 'টি' }));
  db.supplierPayments.filter((p) => notOwner(p.byId) && !p.ok).forEach((p) => out.push({ kind: 'sp', id: p.id, amount: p.amount, by: p.by, text: 'সাপ্লায়ারকে নগদ · ' + ((db.suppliers.find((x) => x.id === p.supplierId) || {}).name || '') }));
  (db.supReturns || []).filter((r) => notOwner(r.byId) && !r.ok).forEach((r) => out.push({ kind: 'sr', id: r.id, amount: r.total, by: r.by, text: 'ফেরত ' + docNo(db, r.no) + ' · ' + ((db.suppliers.find((x) => x.id === r.supplierId) || {}).name || '') + (r.cash ? ' · নগদ পেলাম ৳' + bnd(r.cash) : '') }));
  db.grns.filter((g) => g.paid > 0 && notOwner(g.byId) && !g.okPaid).forEach((g) => out.push({ kind: 'grn', id: g.id, amount: g.paid, by: g.by, text: 'মাল কেনায় নগদ দিলো · GRN ' + docNo(db, g.no) + ' · ' + ((db.suppliers.find((x) => x.id === g.supplierId) || {}).name || '') }));
  return out;
}
// Cash a staff member collected and still holds.
export function heldCash(db) {
  const by = {};
  db.payments.filter((p) => p.held && !p.handedAt).forEach((p) => { const k = p.held.byId; (by[k] = by[k] || { byId: k, by: p.held.by, total: 0, list: [] }); by[k].total = r2(by[k].total + p.amount); by[k].list.push(p); });
  return Object.values(by);
}
export function unmatched(db) {
  const out = [];
  live(db).forEach((s) => s.items.forEach((it, idx) => { if (it.quick && !it.matched) out.push({ sale: s, it, idx }); }));
  return out;
}
export function soldQty(db, pid) {
  return live(db).filter((s) => s.kind === 'sale').reduce((a, s) => a + effItems(s).filter((i) => i.pid === pid).reduce((x, i) => x + i.qty, 0), 0);
}
export const replacedQty = (db, pid) => db.returns.filter((r) => r.type === 'warranty' && r.pid === pid).reduce((a, r) => a + r.qty, 0);

// Movement history with running good-stock balance (newest first)
export function productMoves(db, pid) {
  let bal = 0;
  const rows = db.moves.filter((m) => m.pid === pid).map((m) => {
    if (m.bucket === 'good') bal += m.qty;
    return { ...m, bal: m.bucket === 'good' ? bal : null, group: (MOVE[m.type] || ['', 'in'])[1], label: (MOVE[m.type] || [m.type])[0] };
  });
  return rows.reverse();
}

// Costs that never come out of the cash drawer: they count in profit, not in ক্যাশ মেলানো.
export const NON_DRAWER_EXP = ['মাল তৈরির খরচ', 'ক্যাশ আউট চার্জ'];
const prevDay = (d) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() - 1); return isoOf(x); };
// The first day the shop has any record: it starts from the Settings amount.
function firstDay(db) {
  let m = today();
  const see = (x) => { if (x && x < m) m = x; };
  db.sales.forEach((x) => see(x.date)); db.payments.forEach((x) => see(x.date)); db.expenses.forEach((x) => see(x.date));
  db.grns.forEach((x) => see(x.date)); db.supplierPayments.forEach((x) => see(x.date)); (db.closings || []).forEach((x) => see(x.date));
  return m;
}
const mcCache = new WeakMap();
// Morning cash of day d: last night's count (minus what was taken home); if yesterday wasn't closed,
// yesterday's expected drawer — so a forgotten closing never skips a day.
export function morningCash(db, d) {
  let memo = mcCache.get(db); if (!memo) { memo = new Map(); mcCache.set(db, memo); }
  const key = d + '|' + [db.sales, db.payments, db.expenses, db.grns, db.supplierPayments, db.closings || [], db.returns, db.trips || [], db.handovers || [], db.cashMoves || []].map((x) => x.length).join(',') + '|' + (db.closings || []).map((x) => x.date + ':' + x.counted + ':' + (x.out || 0)).join(';') + '|' + db.settings.openingCash + '|' + db.settings.cashStart;
  if (memo.has(key)) return memo.get(key);
  const y = prevDay(d); const yClose = (db.closings || []).find((x) => x.date === y);
  let r;
  if (yClose) { const late = r2(dayCash(db, y).expected - yClose.expected); r = { open: r2(yClose.counted - (yClose.out || 0) + late), prev: yClose, late, missed: false }; }
  // server mode: cashStart = drawer on the first downloaded day (decision 17); demo has none
  else if (d <= firstDay(db)) r = { open: db.settings.cashStart != null ? db.settings.cashStart : db.settings.openingCash, prev: null, missed: false };
  else r = { open: dayCash(db, y).expected, prev: null, missed: true };
  memo.set(key, r); return r;
}
export function dayCash(db, d) {
  const L = live(db);
  // drawer = cash only; online money is listed per account
  const sales = L.filter((s) => s.date === d).reduce((a, s) => a + salePays(s).filter(isCash).reduce((x, y) => x + y.amount, 0), 0);
  // trip cash: what the owner counted at trip close (shortage is written once, as a loss on the trip)
  const tripCash = (db.trips || []).filter((t) => t.status === 'closed' && (t.closedAt || '').slice(0, 10) === d).reduce((a, t) => a + (t.counted != null ? t.counted : 0), 0);
  const handCash = (db.handovers || []).filter((h) => h.date === d).reduce((a, h) => a + h.counted, 0);
  const coll = db.payments.filter((p) => isCash(p) && !p.tripId && !p.held && p.date === d && !(p.rejected && p.rejected.mode === 'revert')).reduce((a, p) => a + p.amount, 0) + tripCash + handCash;
  const online = [];
  const addOn = (acc, amt, sent, ref) => { let g = online.find((o) => o.acc === acc); if (!g) { g = { acc, total: 0, items: [] }; online.push(g); } g.total += sent || amt; g.items.push({ amount: amt, sent: sent || amt, ...ref }); };
  L.filter((s) => s.date === d).forEach((s) => salePays(s).forEach((x, i) => { if (!isCash(x)) addOn(x.acc, x.amount, x.sent, { trx: x.trx, verified: x.verified, rejected: x.rejected, kind: 'sale', no: s.no, i, field: false }); }));
  db.payments.filter((p) => !isCash(p) && p.date === d && !p.cashedOut).forEach((p) => addOn(p.acc, p.amount, p.sent, { trx: p.trx, verified: p.verified, rejected: p.rejected, kind: 'pay', id: p.id, customerId: p.customerId, field: !!(p.tripId && !p.handedAt) }));
  const field = db.payments.filter((p) => p.tripId && !p.handedAt).reduce((a, p) => a + p.amount, 0);
  const exp = db.expenses.filter((e) => e.date === d && !NON_DRAWER_EXP.includes(e.cat)).reduce((a, e) => a + e.amount, 0);
  // a delivery person's own-account money that he cashed out and handed in (after any charge)
  const cashedOut = (db.trips || []).filter((t) => t.cashedOut && t.cashedOut.date === d).reduce((a, t) => a + t.cashedOut.amount, 0);
  const sup = db.supplierPayments.filter((p) => p.date === d).reduce((a, p) => a + p.amount, 0)
    + db.grns.filter((g) => g.date === d).reduce((a, g) => a + g.paid, 0);
  const supRet = r2((db.supReturns || []).filter((r) => r.date === d).reduce((a, r) => a + r.cash, 0)); // সাপ্লায়ার ফেরতে নগদ পেলাম
  const refund = db.returns.filter((r) => r.date === d && r.type === 'commercial' && r.method === 'cash').reduce((a, r) => a + r.amount, 0);
  const credit = L.filter((s) => (isDel(s) ? effDate(s) === d : s.date === d)).reduce((a, s) => a + s.due, 0);
  const total = L.filter((s) => s.kind === 'sale' && effDate(s) === d).reduce((a, s) => a + effTotal(s), 0);
  const pendingDel = r2(L.filter((s) => notYet(s)).reduce((a, s) => a + s.total, 0));
  const { open, prev, missed, late } = morningCash(db, d);
  // owner puts money in / takes money out during the day
  const cm = (db.cashMoves || []).filter((x) => x.date === d);
  const cashIn = r2(cm.filter((x) => x.kind === 'in').reduce((a, x) => a + x.amount, 0)); const cashOut = r2(cm.filter((x) => x.kind === 'out').reduce((a, x) => a + x.amount, 0));
  return { open, prevClose: prev || null, missed, late: late || 0, cashIn, cashOut, sales, coll, tripCash, handCash, exp, sup, refund, credit, total, field, pendingDel, online, cashedOut, supRet, expected: r2(open + sales + coll + cashedOut + cashIn + supRet - cashOut - exp - sup - refund) };
}

export function periodReport(db, days) {
  const from = dayISO(-(days - 1));
  const inP = (d) => d >= from;
  const sales = live(db).filter((s) => s.kind === 'sale' && effDate(s) && inP(effDate(s)));
  let revenue = 0, cogs = 0; const byP = {}; const byStaff = {};
  sales.forEach((s) => {
    byStaff[s.staff] = (byStaff[s.staff] || 0) + effTotal(s); revenue += roundOf(s);
    effItems(s).forEach((i) => { revenue += i.qty * i.price; cogs += i.qty * costOf(db, i); byP[i.name] = (byP[i.name] || 0) + i.qty * i.price; });
  });
  // goods brought back (দোকান নেয়নি, টাকার সমস্যা…) are no longer sales: take them out of revenue and cost
  let retAmt = 0;
  db.returns.filter((r) => r.type === 'commercial' && !r.tripId && inP(r.date)).forEach((r) => {
    const s = saleByNo(db, r.saleNo); const it = s && s.items.find((i) => i.pid === r.pid && (!r.vid || i.vid === r.vid));
    const unit = r.cost != null ? (db.settings.costing === 'fifo' && r.costFifo != null ? r.costFifo : r.cost) : it ? costOf(db, it) : 0;
    revenue -= r.amount; cogs -= unit * r.qty; retAmt += r.amount; byP[r.name] = (byP[r.name] || 0) - r.amount;
  });
  const exp = db.expenses.filter((e) => inP(e.date)).reduce((a, e) => a + e.amount, 0);
  const warranty = db.returns.filter((r) => r.type === 'warranty' && inP(r.date) && r.outcome === 'damaged').reduce((a, r) => a + r.costOut, 0)
    + db.losses.filter((l) => inP(l.date)).reduce((a, l) => a + l.amount, 0)
    + db.repairs.filter((r) => inP(r.date)).reduce((a, r) => a + (r.cost || 0), 0)
    // supplier returns: good goods below cost = loss; damaged goods were a loss already, so money back is a gain (purchases rule 14)
    + (db.supReturns || []).filter((r) => inP(r.date)).reduce((a, r) => a + r.items.reduce((x, i) => x + (i.bucket === 'damaged' ? -i.qty * i.price : i.qty * (i.cost - i.price)), 0), 0);
  const gross = revenue - cogs;
  const top = Object.entries(byP).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const pendingDel = r2(live(db).filter((s) => notYet(s)).reduce((a, s) => a + s.total, 0));
  return { revenue, cogs, gross, exp, warranty, net: gross - exp - warranty, top, byStaff, count: sales.length, pendingDel, retAmt: r2(retAmt) };
}
