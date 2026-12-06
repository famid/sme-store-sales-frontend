// Excel import: one template per list, read the filled file, check every row before saving.
// New list types are added by adding an entry to IMPORTS.
import * as XLSX from 'xlsx';

const BN = '০১২৩৪৫৬৭৮৯';
const toEn = (s) => String(s ?? '').replace(/[০-৯]/g, (c) => BN.indexOf(c)).trim();
const numOrNull = (v) => { const t = toEn(v).replace(/[,৳\s]/g, ''); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const digits = (v) => toEn(v).replace(/\D/g, '');
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const IMPORTS = {
  products: {
    title: 'মাল', icon: 'box', hint: 'নাম, দাম, আজকের স্টক', file: 'মাল-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', label: 'নাম', req: true, ex: '২০W টাইপ-সি চার্জার' },
      { key: 'cost', label: 'কেনা দাম', req: true, ex: 145 },
      { key: 'ws', label: 'পাইকারি দাম', req: true, ex: 170 },
      { key: 'min', label: 'কমপক্ষে দাম', req: true, ex: 180 },
      { key: 'stock', label: 'আজকের স্টক', ex: 30 },
      { key: 'cat', label: 'ক্যাটাগরি', ex: 'চার্জার > টাইপ-সি চার্জার' },
      { key: 'tags', label: 'লোকাল নাম', ex: 'চাপা চার্জার, ফাস্ট চার্জার' },
      { key: 'warranty', label: 'ওয়ারেন্টি', ex: '৬ মাস' },
      { key: 'type', label: 'ধরন', ex: 'কিনে বেচি' },
      { key: 'lowAt', label: 'কম স্টকের সীমা', ex: 5 },
    ],
    help: ['ধরন: কিনে বেচি / নিজে বানাই / যন্ত্রাংশ (খালি রাখলে কিনে বেচি)', 'ওয়ারেন্টি: যেমন ৭ দিন, ৬ মাস, ১ বছর (খালি রাখলে নেই)', 'ক্যাটাগরি: “বড় > ছোট” লিখুন, না থাকলে নতুন তৈরি হবে', 'লোকাল নাম: কমা দিয়ে একাধিক'],
  },
  buyers: {
    title: 'বায়ার / কাস্টমার', icon: 'buyers', hint: 'নাম, মোবাইল, লাইন, আগের বাকি', file: 'বায়ার-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', label: 'নাম', req: true, ex: 'শাপলা টেলিকম' },
      { key: 'phone', label: 'মোবাইল', ex: '01711-000001' },
      { key: 'wa', label: 'হোয়াটসঅ্যাপ', ex: '' },
      { key: 'kind', label: 'ধরন', ex: 'দোকান' },
      { key: 'lineName', label: 'লাইন', ex: 'ভোলা সদর লাইন' },
      { key: 'address', label: 'ঠিকানা', ex: 'নতুন বাজার, ভোলা' },
      { key: 'limit', label: 'বাকির সীমা', ex: 30000 },
      { key: 'due', label: 'আগের বাকি', ex: 4500 },
    ],
    help: ['ধরন: দোকান / ব্যক্তি (খালি রাখলে দোকান)', 'হোয়াটসঅ্যাপ খালি রাখলে মোবাইল নম্বরই ধরা হবে', 'লাইন না থাকলে নতুন তৈরি হবে', 'আগের বাকি: আজ পর্যন্ত যত টাকা পাবেন'],
  },
  suppliers: {
    title: 'সাপ্লায়ার', icon: 'supplier', hint: 'নাম, মোবাইল, আগের পাওনা', file: 'সাপ্লায়ার-টেমপ্লেট.xlsx',
    cols: [
      { key: 'name', label: 'নাম', req: true, ex: 'রহমান ট্রেডার্স (পাটুয়াটুলী, ঢাকা)' },
      { key: 'phone', label: 'মোবাইল', ex: '01511-000000' },
      { key: 'due', label: 'আগের পাওনা', ex: 2500 },
    ],
    help: ['আগের পাওনা: আজ পর্যন্ত সাপ্লায়ার যত টাকা পাবে'],
  },
};

// Template: a sheet with Bangla headers + one example row, and a help sheet.
export function downloadTemplate(type) {
  const def = IMPORTS[type];
  const ws = XLSX.utils.aoa_to_sheet([def.cols.map((c) => c.label + (c.req ? ' *' : '')), def.cols.map((c) => c.ex)]);
  ws['!cols'] = def.cols.map((c) => ({ wch: Math.max(14, c.label.length + 6) }));
  const help = XLSX.utils.aoa_to_sheet([['কীভাবে ভরবেন'], ['* চিহ্নের কলাম দরকারি'], ['উদাহরণ লাইনটি মুছে নিজের তথ্য লিখুন'], ...def.help.map((h) => [h])]);
  help['!cols'] = [{ wch: 70 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'তথ্য');
  XLSX.utils.book_append_sheet(wb, help, 'নির্দেশনা');
  XLSX.writeFile(wb, def.file);
}

// Read the first sheet; map columns by their Bangla header (with or without *).
export async function readFile(file, type) {
  const def = IMPORTS[type];
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
  if (!aoa.length) return { rows: [], missingCols: def.cols.filter((c) => c.req).map((c) => c.label) };
  const head = aoa[0].map((h) => String(h).replace('*', '').trim());
  const idx = {}; def.cols.forEach((c) => { idx[c.key] = head.indexOf(c.label); });
  const missingCols = def.cols.filter((c) => c.req && idx[c.key] < 0).map((c) => c.label);
  const rows = [];
  aoa.slice(1).forEach((r, i) => {
    if (!r.some((v) => String(v).trim() !== '')) return; // skip empty lines
    const o = { line: i + 2 }; def.cols.forEach((c) => { o[c.key] = idx[c.key] >= 0 ? r[idx[c.key]] : ''; }); rows.push(o);
  });
  return { rows, missingCols };
}

const TYPE_MAP = { 'কিনে বেচি': 'trade', '': 'trade', 'নিজে বানাই': 'assembled', 'যন্ত্রাংশ': 'part' };
const UNIT = { 'দিন': 'd', 'মাস': 'm', 'বছর': 'y' };
function parseWarranty(v) {
  const t = String(v || '').trim(); if (!t || t === 'নেই') return { ok: true, w: null };
  const m = /^([0-9০-৯]+)\s*(দিন|মাস|বছর)$/.exec(t); if (!m) return { ok: false };
  return { ok: true, w: { n: Number(toEn(m[1])), u: UNIT[m[2]] } };
}

// Check every row: errors (skipped) and "already exists" (skip or update).
export function checkRows(db, type, rows) {
  const seen = new Set();
  return rows.map((r) => {
    const errors = []; const name = String(r.name || '').trim();
    if (!name) errors.push('নাম দরকারি');
    let data = { name }; let dup = null;
    if (type === 'products') {
      ['cost', 'ws', 'min'].forEach((k) => { const n = numOrNull(r[k]); const lab = IMPORTS.products.cols.find((c) => c.key === k).label; if (n === null) errors.push(lab + ' নেই'); else if (Number.isNaN(n) || n < 0) errors.push(lab + ' এ লেখা “' + r[k] + '” — সংখ্যা দিন'); else data[k] = n; });
      const st = numOrNull(r.stock); if (Number.isNaN(st) || (st !== null && (st < 0 || !Number.isInteger(st)))) errors.push('স্টকে লেখা “' + r.stock + '” — পূর্ণ সংখ্যা দিন'); else data.stock = st || 0;
      const lo = numOrNull(r.lowAt); if (Number.isNaN(lo)) errors.push('কম স্টকের সীমা সংখ্যা দিন'); else data.lowAt = lo == null ? 5 : lo;
      const ty = String(r.type || '').trim(); if (!(ty in TYPE_MAP)) errors.push('ধরন “' + ty + '” চেনা যায়নি'); else data.type = TYPE_MAP[ty];
      if (data.type === 'assembled') errors.push('নিজে বানাই মাল এখানে আনা যাবে না — রেসিপি লাগে, হাতে যোগ করুন');
      const w = parseWarranty(r.warranty); if (!w.ok) errors.push('ওয়ারেন্টি “' + r.warranty + '” বোঝা যায়নি (যেমন ৬ মাস)'); else data.warranty = w.w;
      data.tags = String(r.tags || '').split(/[,،]/).map((x) => x.trim()).filter(Boolean);
      data.cat = String(r.cat || '').split(/>|›/).map((x) => x.trim()).filter(Boolean);
      if (data.ws != null && data.min != null && data.cost != null && (data.ws < data.cost || data.min < data.cost)) data.warn = 'বিক্রির দাম কেনা দামের কম';
      const ex = name && db.products.find((p) => norm(p.name) === norm(name)); if (ex) dup = ex.id;
    } else {
      const ph = digits(r.phone); if (r.phone && ph.length && ph.length !== 11) errors.push('মোবাইল ১১ সংখ্যার নয়'); data.phone = String(r.phone || '').trim();
      const due = numOrNull(r.due); if (Number.isNaN(due) || (due !== null && due < 0)) errors.push((type === 'buyers' ? 'আগের বাকি' : 'আগের পাওনা') + ' সংখ্যা দিন'); else data.due = due || 0;
      if (type === 'buyers') {
        const wa = digits(r.wa); if (r.wa && wa.length !== 11) errors.push('হোয়াটসঅ্যাপ ১১ সংখ্যার নয়'); data.wa = String(r.wa || '').trim();
        const k = String(r.kind || '').trim(); if (k && k !== 'দোকান' && k !== 'ব্যক্তি') errors.push('ধরন দোকান বা ব্যক্তি লিখুন'); data.kind = k === 'ব্যক্তি' ? 'b2c' : 'b2b';
        const lim = numOrNull(r.limit); if (Number.isNaN(lim)) errors.push('বাকির সীমা সংখ্যা দিন'); else data.limit = lim || 0;
        data.line = String(r.lineName || '').trim(); data.address = String(r.address || '').trim();
      }
      const list = type === 'buyers' ? db.customers : db.suppliers;
      const ex = (ph && list.find((c) => digits(c.phone) === ph)) || (name && list.find((c) => norm(c.name) === norm(name))); if (ex) dup = ex.id;
    }
    const key = norm(name) + '|' + (type === 'products' ? '' : digits(r.phone));
    if (name && seen.has(key)) errors.push('এই ফাইলে আগেও একই নাম আছে'); seen.add(key);
    return { line: r.line, raw: r, data, errors, dup, status: errors.length ? 'error' : dup ? 'dup' : 'ok' };
  });
}

// File of skipped rows with the reason, so the shop can fix and import again.
export function downloadSkipped(type, rows) {
  const def = IMPORTS[type];
  const aoa = [[...def.cols.map((c) => c.label), 'লাইন', 'কেন বাদ গেল'], ...rows.map((x) => [...def.cols.map((c) => x.raw[c.key]), x.line, x.errors.length ? x.errors.join('; ') : 'আগে থেকে আছে'])];
  const ws = XLSX.utils.aoa_to_sheet(aoa); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'বাদ যাওয়া');
  XLSX.writeFile(wb, def.title.split(' ')[0] + '-বাদ-যাওয়া.xlsx');
}
