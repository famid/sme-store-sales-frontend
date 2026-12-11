import React from 'react';
import { IMPORTS, downloadTemplate, readFile, checkRows, downloadSkipped } from './importer.js';
import {
  repo, clone, uid, uuid, today, deviceCode, r2, addPeriod, setDataDigits, EXP_CATS, PERMS, ALL_PERMS, can as canDo, roleOf, session, setActor, logTo, stamp, mv, stockIn, stockOut, vOf, newVariant, nextBarcode, ensureBarcodes,
  pById, cById, sById, kById, saleByNo, live, grnByNo, roundTotal, dayISO, lineName, waOf, catPath, catTop, inCat, matchProduct, byBarcode,
  docNo, customerDue, unverifiedOnline, rejectOnline, overLimitSales, staffExpenses, heldCash, staffCashOuts, ledger, supplierDue, can as canFor, jobUntick, jobHeld, jobMissing, jobMissingSplit, jobRealWith, jobRealIfFinish, jobFoundLater, failedValue, failedCount, jobTick, jobPendingChecks, jobCanUndo, jobUndo, jobPartial, jobFinish, jobStart, jobTake, jobReturn, jobMade, jobFail, jobSubmit, PAY_TYPES, accOf, accName, withCharge, salePays, isCash, DSTAT, isDel, notYet, reserveOut, transitMove, effTotal, coming, supplierLedger, grnTotal, flags, unmatched, soldQty, replacedQty, productMoves, dayCash, periodReport,
} from './data.js';
import {
  AppCtx, useApp, bn, en, num, tk, dm, dmy, banglaDate, longDate, nowTime, Ic, PIc, Circle,
  SyncBadge, Header, Sheet, sheetClosers, Keypad, setDigits, setDevice, dn, AmountField, Stepper, listen, openWhatsApp, shareText,
} from './ui.jsx';
import {
  usePaged, PageFoot, groupByMonth, MonthFilter, CategoryPicker, CategoryForm, TagInput, WarrantyPicker, wText,
  Barcode, LabelSheet, ScanSheet, ProductPicker, VariantPick, vName,
} from './parts.jsx';
import { SERVER, api, loginInfo, setOnExpired, serverLogin, changePin, serverLogout, lastShopName } from './api.js';
import { pull, toDb } from './sync.js';
import { enqueue, upload, loadQueue, waitingCount, isOnline, NEED_NET } from './queue.js';

const { useState, useRef, useLayoutEffect, useEffect } = React;
const emptyCart = () => ({ items: [], customerId: null, orderId: null, pay: 'cash', cashIn: 0, note: '', changeText: '', reissueOf: null, deliver: null });
// Shop features the platform admin can switch off (server mode only; demo has all). Off = no trace in the app.
export const featureOn = (f) => !SERVER || ((loginInfo.get() || {}).features || {})[f] !== false;
const PERM_FEATURE = { order: 'orders', returns: 'returns', retList: 'returns', make: 'production', grn: 'purchases', expense: 'expenses', closing: 'closing', reports: 'reports', lines: 'lines', import: 'imports' };
const SCREEN_FEATURE = { deliveries: 'delivery', tripClose: 'delivery', myTrip: 'delivery', repairs: 'repairs', returns: 'returns', returnsList: 'returns', orders: 'orders', orderNew: 'orders', order: 'orders', assembly: 'production', jobNew: 'production', job: 'production', jobPerson: 'production', jobReport: 'production', purchase: 'purchases', grns: 'purchases', grn: 'purchases', suppliers: 'purchases', supplier: 'purchases', supRet: 'supplier_returns', expense: 'expenses', closing: 'closing', reports: 'reports', lines: 'lines', line: 'lines', imports: 'imports' };
const screenOn = (sc) => !SCREEN_FEATURE[sc] || featureOn(SCREEN_FEATURE[sc]);
const OWNER_ONLY = ['deliveries', 'tripClose', 'productForm', 'repairs', 'staffs', 'jobPerson', 'jobReport'];
// Which permission(s) open which screen (any one is enough).
const SCREEN_PERM = {
  sale: ['sell'], checkout: ['sell'], bill: ['sell', 'memos', 'returns', 'order'], purchase: ['grn'], supRet: ['grn'], grns: ['grn'], grn: ['grn'], suppliers: ['grn'], supplier: ['grn'],
  khata: ['customers'], customer: ['customers'], orders: ['order', 'sell'], orderNew: ['order'], order: ['order', 'sell'],
  expense: ['expense'], returns: ['returns'], returnsList: ['retList'], memos: ['memos'], closing: ['closing'], reports: ['reports'],
  assembly: ['make'], jobNew: ['make'], job: ['make'],
  categories: ['cats'], lines: ['lines'], line: ['lines'], imports: ['import'],
};
const NAV_SCREENS = ['home', 'stock', 'khata', 'more'];
const ICON_FOR_TOP = { 'চার্জার': 'p_charger', 'ক্যাবল': 'p_cable', 'ব্যাটারি': 'p_battery', 'ডিসপ্লে': 'p_display', 'পাওয়ার ব্যাংক': 'p_power', 'নিজস্ব মাল': 'p_charger', 'যন্ত্রাংশ': 'p_chip', 'এক্সেসরিজ': 'p_display', 'হেডফোন': 'p_ear' };

// Loads saved data first (IndexedDB is async), then starts the app.
export default function Root() {
  const [initial, setInitial] = useState(null);
  useEffect(() => { let on = true; repo.load().then((d) => { if (on) setInitial(d); }); return () => { on = false; }; }, []);
  if (!initial) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10, color: 'var(--ink2)' }}><span className="lg-logo"><Ic n="book" s={28} /></span><span className="small">লোড হচ্ছে…</span></div>;
  return <App initial={initial} />;
}
function App({ initial }) {
  const [db, setDb] = useState(initial);
  const [stack, setStack] = useState([{ s: 'home' }]);
  const [cart, setCart] = useState(emptyCart);
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const cur = stack[stack.length - 1];
  const scrollY = () => { try { return window.scrollY; } catch (e) { return 0; } };
  // remember scroll position of the screen we leave, restore it when coming back
  const go = (s, p = {}) => setStack((st) => { const c = st.slice(); c[c.length - 1] = { ...c[c.length - 1], y: scrollY() }; return [...c, { s, ...p }]; });
  const back = () => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st));
  const resetTo = (s, p = {}) => setStack(s === 'home' ? [{ s: 'home' }] : [{ s: 'home' }, { s, ...p }]);
  useLayoutEffect(() => { try { window.scrollTo(0, cur.y || 0); } catch (e) { /* no window */ } }, [stack.length, cur.s]); // eslint-disable-line react-hooks/exhaustive-deps
  // Theme is saved on this phone: system (follow the phone) / light / dark.
  const [theme, setThemeS] = useState(() => { try { return localStorage.getItem('dokan-theme') || 'system'; } catch (e) { return 'system'; } });
  const setTheme = (t) => { setThemeS(t); try { localStorage.setItem('dokan-theme', t); } catch (e) { /* ignore */ } };
  useEffect(() => {
    const el = document.documentElement;
    if (theme === 'system') delete el.dataset.theme; else el.dataset.theme = theme;
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', dark ? '#0E1311' : '#17663F');
  }, [theme]);
  // English digits: older saved texts (history, notes) were stored with Bangla digits; convert them on screen too.
  useEffect(() => {
    const root = document.getElementById('root'); if (!root || db.settings.digits !== 'en') return undefined;
    const fix = (node) => {
      const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.parentElement && t.parentElement.closest('[data-keep]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      for (let t = walk.nextNode(); t; t = walk.nextNode()) if (/[০-৯]/.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c));
    };
    fix(root);
    const obs = new MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'characterData') { if (/[০-৯]/.test(m.target.nodeValue)) fix(m.target.parentNode || m.target); } else m.addedNodes.forEach((n) => (n.nodeType === 3 ? fix(n.parentNode) : n.nodeType === 1 && fix(n))); }));
    obs.observe(root, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [db.settings.digits]);
  // One tap = one action: ignore a quick second tap on main buttons (steppers and keypads stay fast).
  useEffect(() => {
    let last = null; let at = 0;
    const guard = (e) => {
      const b = e.target.closest && e.target.closest('button.btn, button.mini, button.paymore');
      if (!b) return;
      const now = Date.now();
      if (b === last && now - at < 800) { e.stopPropagation(); e.preventDefault(); return; }
      last = b; at = now;
    };
    document.addEventListener('click', guard, true);
    return () => document.removeEventListener('click', guard, true);
  }, []);
  // Phone back button / swipe: close an open sheet first, otherwise go one page back.
  const stackRef = useRef(stack); stackRef.current = stack;
  useEffect(() => {
    const arm = () => { try { window.history.pushState({ dokan: 1 }, ''); } catch (e) { /* ignore */ } };
    arm();
    const onPop = () => {
      if (sheetClosers.length) { sheetClosers[sheetClosers.length - 1](); arm(); return; }
      if (stackRef.current.length > 1) { setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)); arm(); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const say = (t) => { setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 2600); };
  const update = (fn, noPending) => setDb((prev) => {
    const n = clone(prev); fn(n);
    if (!SERVER && !noPending && !n.settings.online) n.settings.pending = (n.settings.pending || 0) + 1;
    repo.save(n); return n;
  });
  const [saveFail, setSaveFail] = useState(false);
  useEffect(() => { repo.onSave = (ok) => setSaveFail(!ok); return () => { repo.onSave = null; }; }, []);
  const [uid0, setUid] = useState(() => session.get());
  const me = db.staff.find((u) => u.id === uid0 && u.active);
  const owner = !!me && me.role === 'owner';
  const user = me ? me.name : '';
  setActor(user);
  setDigits(db.settings.digits); setDataDigits(db.settings.digits); setDevice(db.settings.device);
  const can = (k) => (!PERM_FEATURE[k] || featureOn(PERM_FEATURE[k])) && canDo(db, me, k);
  const login = (u) => { hubTab = null; session.set(u.id); setUid(u.id); setStack([{ s: 'home' }]); setCart(emptyCart()); };
  // Server mode (VITE_API_URL set): what the last login answered; null = show the PIN screen.
  const [srv, setSrv] = useState(() => (SERVER ? loginInfo.get() : null));
  useEffect(() => { setOnExpired(() => { loginInfo.set(null); session.set(null); setSrv(null); setUid(null); }); return () => setOnExpired(null); }, []);
  const doLogout = () => { hubTab = null; session.set(null); setUid(null); setStack([{ s: 'home' }]); setCart(emptyCart()); if (SERVER) { serverLogout(); setSrv(null); } };
  // auth.md rule 28: warn when work is still waiting to upload
  const [askOut, setAskOut] = useState(false);
  const logout = () => { if (SERVER && waitingCount() > 0) setAskOut(true); else doLogout(); };
  // Server mode: upload the queue, then download; rebuild from the server only when nothing is waiting
  const dbRef = useRef(db); dbRef.current = db;
  const syncNow = useRef(() => {});
  /**
   * Online-only actions (decision 18). Demo: just `apply`. Server: offline -> "এই কাজে ইন্টারনেট লাগবে", nothing saved;
   * online -> upload what is waiting, `call(fresh)` the server, then `apply(answer)` the same local change as demo and download.
   * `fresh()` = the server's latest data as a db (not shown) — for ids a just-uploaded record got on the server.
   */
  const online = async (call, apply) => {
    if (!SERVER) { apply(); return true; }
    if (!isOnline()) { say(NEED_NET); return false; }
    let res;
    try {
      await loadQueue();
      if (!(await upload())) { say('আগের কাজ এখনো ওঠেনি — একটু পরে আবার চেষ্টা করুন'); return false; }
      res = await call(async () => toDb(await pull(), srv, dbRef.current));
    } catch (e) { say(e.offline ? NEED_NET : e.message || 'সার্ভার নিলো না'); return false; }
    apply(res); setTimeout(() => syncNow.current(), 0); return true;
  };
  useEffect(() => {
    if (!SERVER || !srv || !me) return undefined;
    let on = true; let running = false;
    const cycle = async () => {
      if (running || !isOnline()) return; running = true;
      try {
        await loadQueue();
        if (!(await upload())) return;
        const m = await pull();
        if (!on || waitingCount() > 0) return; // something new was saved meanwhile: keep the phone's data
        const n = toDb(m, srv, dbRef.current);
        repo.save(n); setDb(n);
      } catch (e) { /* offline or server trouble: next cycle */ } finally { running = false; }
    };
    cycle(); syncNow.current = cycle;
    const t = setInterval(cycle, 30000); window.addEventListener('online', cycle);
    return () => { on = false; clearInterval(t); window.removeEventListener('online', cycle); };
  }, [srv, me && me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctx = { db, setDb, update, go, back, resetTo, say, owner, user, me, can, logout, cart, setCart, depth: stack.length, theme, setTheme, srv, online };
  const need = SCREEN_PERM[cur.s];
  const blocked = (SCREEN_FEATURE[cur.s] && !featureOn(SCREEN_FEATURE[cur.s])) || (OWNER_ONLY.includes(cur.s) && !owner) || (need && !need.some((k) => can(k)));
  const bare = (el) => <AppCtx.Provider value={ctx}><div className="app" style={{ paddingBottom: 0 }}>{el}{toast && <div className="toast" role="status">{toast}</div>}</div></AppCtx.Provider>;
  if (SERVER && !srv) return bare(<Login onLogin={login} onServerLogin={setSrv} />);
  if (SERVER && srv.must_change_pin) return bare(<NewPin onDone={setSrv} />);
  if (SERVER && !me) return bare(<ServerLoading onReady={(d) => { repo.save(d); setDb(d); login({ id: srv.staff.id }); }} />);
  if (!me) return bare(<Login onLogin={login} />);
  const suspended = SERVER && srv && srv.shop && srv.shop.status === 'suspended';
  const S = {
    home: Home, sale: Sale, checkout: Checkout, bill: Bill, stock: Stock, product: ProductDetail, productForm: ProductForm,
    purchase: Purchase, supRet: SupReturn, assembly: Assembly, khata: Khata, customer: Customer, orders: Orders, orderNew: OrderNew, order: OrderDetail,
    returns: Returns, repairs: Repairs, expense: Expense, closing: Closing, reports: Reports, more: More, settings: Settings,
    suppliers: Suppliers, supplier: SupplierDetail, categories: Categories, lines: Lines, line: LineDetail,
    memos: Memos, grns: Grns, grn: GrnDetail, returnsList: ReturnsList, staffs: Staffs, history: HistoryPage, imports: Imports, jobReport: JobReportPage, jobNew: JobNew, job: JobPage, jobPerson: JobPerson, deliveries: Deliveries, myTrip: MyTrip, deliver: Deliver, handover: Handover, tripClose: TripClose,
  }[cur.s] || Home;
  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        {saveFail && <div role="alert" style={{ position: 'sticky', top: 0, zIndex: 50, background: 'var(--warn-soft)', color: 'var(--warn-t)', padding: '8px 14px', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><Ic n="warn" s={16} /><span style={{ flex: 1 }}>সেভ হয়নি — ফোনে জায়গা কম হতে পারে। আবার চেষ্টা করুন বা মালিককে জানান।</span><button className="iconbtn" style={{ width: 28, height: 28, color: 'inherit' }} onClick={() => setSaveFail(false)} aria-label="বন্ধ করুন"><Ic n="x" s={14} /></button></div>}
        {suspended && <div role="alert" style={{ position: 'sticky', top: 0, zIndex: 50, background: 'var(--warn-soft)', color: 'var(--warn-t)', padding: '8px 14px', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><Ic n="warn" s={16} /><span style={{ flex: 1 }}>দোকান সাময়িক বন্ধ — শুধু দেখা যাবে, নতুন কিছু জমা হবে না। সাপোর্টে যোগাযোগ করুন।</span></div>}
        {blocked ? <OwnerOnly /> : <S key={stack.length + cur.s + (db.settings.digits || 'bn')} {...cur} />}
        {NAV_SCREENS.includes(cur.s) && <BottomNav cur={cur.s} />}
        {toast && <div className="toast" role="status">{toast}</div>}
        {askOut && <Sheet title="বের হবেন?" onClose={() => setAskOut(false)}>
          <div className="small">{bn(waitingCount())}টি তথ্য এখনো সার্ভারে ওঠেনি — বের হলে হারিয়ে যেতে পারে। তবুও বের হবেন?</div>
          <div className="grid2" style={{ marginTop: 14, gap: 8 }}>
            <button className="btn btn-sec" onClick={() => setAskOut(false)}>থাকুন</button>
            <button className="btn btn-danger" onClick={() => { setAskOut(false); doLogout(); }}>বের হন</button>
          </div>
        </Sheet>}
      </div>
    </AppCtx.Provider>
  );
}

// বাকি আদায় from Home: pick the shop (dues first) → the same payment sheet as the khata → receipt.
function CollectDue({ onClose }) {
  const { db, update, say, user, me, owner, can } = useApp();
  const [q, setQ] = useState(''); const [line, setLine] = useState(''); const [cid, setCid] = useState(null); const [done, setDone] = useState(null);
  const list = db.customers.filter((x) => !x.deleted && (!line || x.line === line) && (!q || (x.name + ' ' + (x.phone || '')).toLowerCase().includes(q.toLowerCase())))
    .map((x) => ({ x, due: customerDue(db, x.id) })).sort((a, b) => (b.due > 0) - (a.due > 0) || b.due - a.due);
  const c = cid && cById(db, cid); const due = c ? customerDue(db, cid) : 0;
  if (done) {
    const text = db.settings.shop + '\n' + done.name + ' — ' + tk(done.amount) + ' জমা পেলাম · ' + dmy(today()) + '\nএখন বাকি ' + tk(Math.max(0, done.left)) + (done.left < 0 ? ' · অগ্রিম ' + tk(-done.left) : '') + '\nধন্যবাদ';
    return <Sheet title="জমা হলো" onClose={onClose}><div className="stack">
      <div className="card cardpad"><div className="b">{done.name} {tk(done.amount)} জমা হলো</div><div className="small muted">বাকি এখন {tk(Math.max(0, done.left))}{done.left < 0 ? ' · অগ্রিম ' + tk(-done.left) : ''}</div></div>
      <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => openWhatsApp(text, done.wa)}><Ic n="wa" />হোয়াটসঅ্যাপে রসিদ পাঠান</button>
      <button className="btn btn-pri btn-full" onClick={onClose}>ঠিক আছে</button>
    </div></Sheet>;
  }
  if (c) return <PaySheet title={c.name + ' — কীভাবে দিলো?'} askWhere={owner ? null : can('sell') ? 'drawer' : 'me'} left={Math.max(0, due)} onClose={() => setCid(null)} onDone={(x) => {
    const pid = uid(); update((d) => d.payments.push({ id: pid, date: today(), customerId: cid, amount: x.amount, acc: x.acc, trx: x.trx, sent: x.sent, verified: isCash(x), staff: user, at: stamp(), ...(isCash(x) && x.where === 'me' ? { held: { byId: me.id, by: user } } : {}) })); qCollection(db, cid, x, pid);
    if (!isCash(x)) say('অনলাইনের টাকা — মালিক দেখে “পেয়েছি” দেবেন');
    setDone({ name: c.name, amount: x.amount, left: r2(due - x.amount), wa: waOf(c) }); setCid(null); }} />;
  return (
    <Sheet title="কে টাকা দিলো?" onClose={onClose}>
      <div className="stack">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="নাম বা মোবাইল" aria-label="খুঁজুন" />
        {db.lines.length > 0 && <div className="chips" style={{ flexWrap: 'wrap' }}><button className={!line ? 'on' : ''} onClick={() => setLine('')}>সব</button>{db.lines.map((l) => <button key={l.id} className={line === l.id ? 'on' : ''} onClick={() => setLine(l.id)}>{l.name.replace(' লাইন', '')}</button>)}</div>}
        <div className="card list" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
          {list.slice(0, 60).map(({ x, due: d0 }) => <button key={x.id} className="li" onClick={() => setCid(x.id)}><Ava c={x} size={40} /><span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{x.name}</span><span className="tiny muted">{lineName(db, x.line) || 'লাইন নেই'}</span></span>
            {d0 > 0 ? <span className="b out" style={{ textAlign: 'right' }}>{tk(d0)}<br /><span className="tiny muted">বাকি</span></span> : d0 < 0 ? <span className="tiny in">অগ্রিম {tk(-d0)}</span> : <span className="tiny muted">বাকি নেই</span>}</button>)}
          {!list.length && <div className="empty">কাউকে পাওয়া যায়নি</div>}
        </div>
      </div>
    </Sheet>
  );
}
function OwnerOnly() {
  return (<><Header title="অনুমতি নেই" /><div className="empty"><Circle n="lock" size={56} /><p>এই অংশ দেখার অনুমতি আপনার নেই। দরকার হলে মালিককে বলুন।</p></div></>);
}

/* ================= PAYMENTS: receipt-style lines, method first ================= */
function PayIcon({ acc, size = 32 }) {
  const { db } = useApp();
  const a = accOf(db, acc);
  const [label, short, cls] = a ? PAY_TYPES[a.type] : ['ক্যাশ', '৳', 'cs'];
  return <span className={'payic ' + cls} style={{ width: size, height: size }} aria-label={label}>{short}</span>;
}
// Popup: pick how the money came, then the amount (pre-filled with what's left), TrxID only for online.
function PaySheet({ init, left, prefill, onDone, onClose, title = 'কীভাবে পেলেন?', onlineOnly, restIsCash, noMore, askWhere }) {
  const { db, say } = useApp();
  const accs = db.settings.payAccounts || [];
  const [acc, setAcc] = useState(init ? init.acc : onlineOnly && accs[0] ? accs[0].id : 'cash');
  const [where, setWhere] = useState(askWhere || 'drawer');
  const [v, setV] = useState(String(init ? init.amount : prefill != null ? prefill || '' : Math.max(0, left) || ''));
  const [typed, setTyped] = useState(false);
  const [trx, setTrx] = useState(init ? init.trx || '' : ''); const [withC, setWithC] = useState(init ? !!(init.sent && init.sent !== init.amount) : true);
  const a = accOf(db, acc); const amount = Number(v || 0);
  const sendHint = a && a.charge ? withCharge(amount, a.charge) : 0;
  const press = (k) => {
    let x = typed ? v : (k === 'del' ? v : '');
    if (k === 'del') x = x.slice(0, -1);
    else if (k === '.') x = x.includes('.') ? x : (x || '0') + '.';
    else if (!(x.includes('.') && x.split('.')[1].length >= 2)) x = (x + k).replace(/^0+(?=\d)/, '').slice(0, 9);
    setTyped(true); setV(x);
  };
  const dup = a && trx.trim() && [...db.sales.flatMap((s) => salePays(s)), ...db.payments].some((x) => x.trx && x.trx.trim().toUpperCase() === trx.trim().toUpperCase() && x !== init);
  const done = () => {
    if (!amount) { say('কত টাকা লিখুন'); return; }
    if (a && db.settings.trxRequired && !trx.trim()) { say('TrxID দিন'); return; }
    onDone({ acc, amount, trx: a ? trx.trim().toUpperCase() : '', sent: a && withC ? sendHint : amount, where: a ? 'drawer' : where });
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="paytiles">
        {!onlineOnly && <button className={acc === 'cash' ? 'on' : ''} onClick={() => setAcc('cash')}><PayIcon acc="cash" />ক্যাশ</button>}
        {accs.map((x) => <button key={x.id} className={acc === x.id ? 'on' : ''} onClick={() => setAcc(x.id)}><PayIcon acc={x.id} />{PAY_TYPES[x.type][0]}<br />{x.name}</button>)}
      </div>
      <div className="row" style={{ borderBottom: '2px solid var(--brand)', padding: '12px 2px 6px', alignItems: 'baseline' }}>
        <span className="small muted">{a ? PAY_TYPES[a.type][0] + 'এ কত?' : 'ক্যাশে কত?'}</span>
        <span className="num" style={{ fontSize: 30 }}>৳{bn(v ? (v.endsWith('.') ? grpS(v.slice(0, -1)) + '.' : v.includes('.') ? grpS(v.split('.')[0]) + '.' + v.split('.')[1] : grpS(v)) : '0')}</span>
      </div>
      {left != null && left > 0 && restIsCash && <div className="row small" style={{ marginTop: 6 }}><span>বাকিটা ক্যাশে পাবেন</span><b className={left - amount >= 0 ? 'in' : 'out'}>{left - amount >= 0 ? tk(r2(left - amount)) : 'বিলের চেয়ে বেশি ' + tk(r2(amount - left))}</b></div>}
      {left != null && left > 0 && !restIsCash && <div className="row small" style={{ marginTop: 6 }}><span>এই টাকা দিলে বাকি থাকবে</span><b className={left - amount > 0 ? 'out' : 'in'}>{left - amount >= 0 ? tk(r2(left - amount)) : 'বেশি হয়ে গেল ' + tk(r2(amount - left))}</b></div>}
      {a && <>
        {sendHint > amount && <div className="row small" style={{ marginTop: 8, background: 'var(--warn-soft)', color: 'var(--warn-t)', borderRadius: 10, padding: '8px 10px' }}>
          <span>কাস্টমারকে বলুন <b>{tk(sendHint)}</b> পাঠাতে</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>চার্জসহ পাঠিয়েছে<input type="checkbox" role="switch" className="tg" checked={withC} onChange={(e) => setWithC(e.target.checked)} /></label>
        </div>}
        <input className="input" style={{ marginTop: 8, textTransform: 'uppercase' }} value={trx} onChange={(e) => setTrx(e.target.value)} placeholder={db.settings.trxRequired ? 'TrxID (দরকারি)' : 'TrxID (ঐচ্ছিক)'} aria-label="TrxID" />
        {dup && <div className="tiny out" style={{ marginTop: 4 }}>এই TrxID আগেও লেখা হয়েছে — একবার দেখে নিন</div>}
      </>}
      <div className="keys" style={{ marginTop: 10 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => <button key={k} className={k === 'del' || k === '.' ? 'fn' : ''} onClick={() => press(k)} aria-label={k === 'del' ? 'মুছুন' : k === '.' ? 'দশমিক' : bn(k)}>{k === 'del' ? <Ic n="del" s={26} /> : k === '.' ? '.' : bn(k)}</button>)}
      </div>
      {askWhere && !a && <div style={{ marginTop: 10 }}><div className="small muted" style={{ marginBottom: 4 }}>টাকা কোথায়?</div><div className="seg">{[['drawer', 'ড্রয়ারে রাখলাম'], ['me', 'আমার কাছে আছে']].map(([k, t]) => <button key={k} className={where === k ? 'on' : ''} onClick={() => setWhere(k)}>{t}</button>)}</div>{where === 'me' && <div className="tiny muted" style={{ marginTop: 4 }}>মালিককে বুঝিয়ে দিলে তবেই ড্রয়ারে যোগ হবে</div>}</div>}
      {noMore && amount > (left || 0) + 0.001 && <div className="small out" role="alert" style={{ marginTop: 8 }}>বাকি আছে {tk(left || 0)} — এর বেশি লেখা যাবে না</div>}
      <button className="btn btn-pri btn-full" style={{ marginTop: 12 }} disabled={noMore && amount > (left || 0) + 0.001} onClick={done}>{init ? 'ঠিক আছে' : 'যোগ করুন'}</button>
    </Sheet>
  );
}
const grpS = (x) => bn(Number(x || 0).toLocaleString('en-IN'));
// Receipt-style payment lines with "+ আরেকভাবে পেলাম" and a plain summary.
function PayLines({ lines, total, onChange, allowCredit = true, dueLabel = 'বাকি খাতায় যাবে', noCreditBtn, edit: extEdit, setEdit: extSetEdit, full }) {
  const { db } = useApp();
  const [ownEdit, setOwnEdit] = useState(null); // index | 'new'
  const edit = extSetEdit ? extEdit : ownEdit; const setEdit = extSetEdit || setOwnEdit;
  const got = r2(lines.reduce((a, x) => a + x.amount, 0)); const left = r2(total - got);
  return (
    <>
      <div className="card list">
        {!lines.length && <div className="small muted" style={{ padding: '12px 14px' }}>কোনো টাকা পাইনি — পুরো {tk(total)} বাকি</div>}
        {lines.map((x, i) => (
          <div key={i} className="row" style={{ padding: '10px 14px' }}>
            <PayIcon acc={x.acc} />
            <button style={{ flex: 1, minWidth: 0, textAlign: 'left', border: 0, background: 'none', color: 'var(--ink)', padding: 0 }} onClick={() => !x.auto && setEdit(i)} disabled={!!x.auto}>
              <span style={{ display: 'block' }}>{accName(db, x.acc)}{x.auto && <span className="tiny muted"> · বাকিটা ক্যাশ</span>}</span>
              {!isCash(x) && <span className="tiny muted">{x.trx ? 'TrxID ' + x.trx : 'TrxID নেই'}{x.sent && x.sent !== x.amount ? ' · চার্জসহ ' + tk(x.sent) : ''}</span>}
            </button>
            <b className="num" style={{ fontSize: 17 }}>{tk(x.amount)}</b>
            {x.auto ? <span style={{ width: 34 }} /> : <button className="iconbtn" style={{ width: 34, height: 34, color: 'var(--ink2)' }} onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label="বাদ দিন"><Ic n="x" s={16} /></button>}
          </div>
        ))}
      </div>
      {full ? (db.settings.payAccounts || []).length > 0 && <button className="paymore" onClick={() => setEdit('new')}><Ic n="plus" s={16} />বিকাশ/ব্যাংকে পেলাম</button>
        : left > 0 && <button className="paymore" onClick={() => setEdit('new')}><Ic n="plus" s={16} />{lines.length ? 'আরেকভাবে পেলাম' : 'টাকা পেলাম'}</button>}
      <div className="card cardpad stack" style={{ gap: 4 }}>
        <div className="row"><span>মোট পেলাম</span><b className="in">{tk(got)}</b></div>
        {left > 0 ? <div className="row"><span>{allowCredit ? dueLabel : 'বাকি রাখার অনুমতি নেই'}</span><b className="out">{tk(left)}</b></div>
          : left < 0 ? <div className="row"><span className="out">বিলের চেয়ে বেশি</span><b className="out">{tk(-left)}</b></div>
          : <div className="row in small b"><span>পুরো টাকা পেলাম</span><span>বাকি নেই</span></div>}
        {lines.length > 0 && allowCredit && !noCreditBtn && <button className="mini" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => onChange([])}>পুরো বাকি রাখুন</button>}
      </div>
      {edit !== null && <PaySheet onlineOnly={full} init={edit === 'new' ? null : lines[edit]} left={full ? 0 : edit === 'new' ? left : left + lines[edit].amount}
        prefill={edit === 'new' ? (full ? (lines.find((x) => x.auto) || { amount: 0 }).amount : 0) : undefined} onClose={() => setEdit(null)}
        onDone={(x) => { onChange(edit === 'new' ? [...lines, x] : lines.map((y, j) => (j === edit ? x : y))); setEdit(null); }} />}
    </>
  );
}

/* ================= LOGIN: phone + 4-digit PIN on one page, one keypad ================= */
const fmtPhone = (d) => bn(d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d);
const THEME_NAMES = { system: 'ফোনের মতো', light: 'লাইট', dark: 'ডার্ক' };
const THEME_ICON = { system: 'device', light: 'sun', dark: 'moon' };
function Login({ onLogin, onServerLogin }) {
  const { db, say, theme, setTheme, update } = useApp();
  const [phone, setPhone] = useState(''); const [pin, setPin] = useState('');
  const [field, setField] = useState('phone'); const [err, setErr] = useState(''); const [demo, setDemo] = useState(false);
  const [busy, setBusy] = useState(false); const [shops, setShops] = useState(null); // server: "কোন দোকান?" list
  const digits = (x) => (x || '').replace(/\D/g, '');
  const u = phone.length === 11 ? db.staff.find((x) => digits(x.phone) === phone) : null;
  const ready = (SERVER ? phone.length === 11 : !!u) && pin.length === 4 && !busy;
  const tries = () => { try { return JSON.parse(localStorage.getItem('dokan-pin-tries') || '{}'); } catch (e) { return {}; } };
  const saveTries = (o) => { try { localStorage.setItem('dokan-pin-tries', JSON.stringify(o)); } catch (e) { /* ignore */ } };
  // Server mode: the server checks the PIN and the lock (auth.md rules 1-5); one shop -> straight in.
  const serverSubmit = async (p, shopId) => {
    setBusy(true); setErr('');
    try {
      const r = await serverLogin(phone, p, shopId);
      if (r.choose) { setShops(r.choose); return; }
      setShops(null); onServerLogin(r); say('স্বাগতম, ' + r.staff.name);
    } catch (e) {
      setShops(null); setErr(e.message); setPin('');
    } finally { setBusy(false); }
  };
  const submit = (p = pin) => {
    if (SERVER) { if (!busy) serverSubmit(p); return; }
    if (!u) { setErr('এই নম্বরে কোনো অ্যাকাউন্ট নেই'); setField('phone'); return; }
    const all = tries(); const tr = all[phone] || { n: 0, until: 0, locks: 0 };
    if (tr.until > Date.now()) { setErr('অনেকবার ভুল পিন — ' + bn(Math.ceil((tr.until - Date.now()) / 60000)) + ' মিনিট পরে চেষ্টা করুন'); setPin(''); return; }
    if (u.pin !== p) {
      tr.n += 1;
      if (tr.n >= 5) {
        tr.locks += 1; tr.until = Date.now() + 5 * 60000 * Math.pow(2, tr.locks - 1); tr.n = 0;
        update((d) => { d.securityLog = d.securityLog || []; d.securityLog.push({ t: stamp(), phone, name: u.name, n: 5 }); const x = d.staff.find((y) => y.id === u.id); if (x) logTo(x, 'এই নম্বরে ৫ বার ভুল পিন — কিছুক্ষণ বন্ধ'); }, true);
        setErr('অনেকবার ভুল পিন — ' + bn(5 * Math.pow(2, tr.locks - 1)) + ' মিনিট পরে চেষ্টা করুন');
      } else setErr('পিন মেলেনি — আবার দিন' + (tr.n >= 3 ? ' (আর ' + bn(5 - tr.n) + ' বার)' : ''));
      all[phone] = tr; saveTries(all); setPin(''); return;
    }
    if (all[phone]) { delete all[phone]; saveTries(all); }
    if (!u.active) { setErr('এই অ্যাকাউন্ট বন্ধ — মালিককে বলুন'); setPin(''); return; }
    onLogin(u); say('স্বাগতম, ' + u.name);
  };
  const setNumber = (d) => {
    setPhone(d); setErr('');
    if (d.length === 11) {
      const f = db.staff.find((x) => digits(x.phone) === d);
      if (f || SERVER) { setField('pin'); setPin(''); } else setErr('এই নম্বরে কোনো অ্যাকাউন্ট নেই');
    }
  };
  const press = (k) => {
    if (k === 'go') { if (ready) submit(); else if (field === 'phone' && phone.length < 11) setErr('১১ সংখ্যার মোবাইল নম্বর দিন'); else if (u || (SERVER && phone.length === 11)) setField('pin'); return; }
    if (field === 'phone') {
      if (k === 'del') { setNumber(phone.slice(0, -1)); return; }
      if (phone.length < 11) setNumber(phone + k);
      return;
    }
    if (busy) return;
    setErr('');
    if (k === 'del') { if (pin.length) setPin(pin.slice(0, -1)); else setField('phone'); return; }
    if (pin.length >= 4) return;
    const p = pin + k; setPin(p);
    if (p.length === 4) setTimeout(() => submit(p), 150);
  };
  React.useEffect(() => {
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('go');
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });
  const role = u ? (roleOf(db, u) || {}).name : '';
  const online = !!db.settings.online;
  return (
    <div className="login">
      <div className="lg-col">
        <div className="lg-top">
          <button className="lg-theme" onClick={() => { const nx = { system: 'light', light: 'dark', dark: 'system' }[theme] || 'light'; setTheme(nx); say('থিম: ' + THEME_NAMES[nx]); }} aria-label={'থিম: ' + THEME_NAMES[theme] + ' — বদলাতে চাপুন'}><Ic n={THEME_ICON[theme]} s={16} /></button>
          <span className="lg-sync" title={online ? 'অনলাইন' : 'অফলাইন — নেট এলে উঠে যাবে'} aria-label={online ? 'অনলাইন' : 'অফলাইন'}><Ic n={online ? 'wifi' : 'wifioff'} s={16} /></span>
          <span className="lg-logo"><Ic n="book" s={28} /></span>
          <div className="lg-title">{SERVER ? lastShopName() || 'দোকান খাতা' : db.settings.shop}</div>
          <div className="lg-sub">আসসালামু আলাইকুম — নম্বর আর পিন দিন</div>
        </div>
        <div className="lg-body">
          <span className="lg-lb">মোবাইল নম্বর</span>
          <button className={'lg-phone' + (field === 'phone' ? ' on' : '')} onClick={() => { setField('phone'); setErr(''); }} aria-label="মোবাইল নম্বর লিখুন">
            <span className="lg-pre">+{bn('88')}</span><span className="lg-sep" />
            {phone ? <span>{fmtPhone(phone)}</span> : field !== 'phone' ? <span className="lg-hint">{bn('01')} দিয়ে শুরু, {bn('11')} সংখ্যা</span> : null}
            {field === 'phone' && <span className="lg-caret" />}
            {!phone && field === 'phone' && <span className="lg-hint">{bn('01')} দিয়ে শুরু, {bn('11')} সংখ্যা</span>}
            {u && <span className="lg-ok"><Ic n="check" s={20} w={2.2} /></span>}
          </button>
          {u && <div className="lg-who"><Ic n="user" s={14} />{u.name} · {role}</div>}
          <span className="lg-lb" style={{ marginTop: u ? 18 : 26 }}>{bn('4')} সংখ্যার পিন</span>
          <button className="lg-pins" onClick={() => (u || (SERVER && phone.length === 11)) && setField('pin')} aria-label={'পিন ' + bn(pin.length) + ' সংখ্যা দেওয়া হয়েছে'}>
            {[0, 1, 2, 3].map((i) => <span key={i} className={'lg-box' + (i < pin.length ? ' full' : '') + (field === 'pin' && i === pin.length ? ' on' : '')}>{i < pin.length && <span className="lg-dot" />}</span>)}
          </button>
          {err && <div className="lg-err" role="alert"><Ic n="warn" s={15} />{err}</div>}
          <div className="lg-foot">
            {busy ? 'যাচাই হচ্ছে…'
              : field === 'pin' && (u || SERVER) ? 'পিন ভুলে গেছেন? মালিককে বলুন'
              : SERVER ? null
              : <button className="lg-link" onClick={() => setDemo(true)}>ডেমো অ্যাকাউন্ট দেখুন</button>}
          </div>
        </div>
      </div>
      <div className="lg-panel">
        <div className="lg-keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'go'].map((k) => (
            <button key={k} className={k === 'del' ? 'fn' : k === 'go' ? 'go' + (ready ? ' ready' : '') : ''} onClick={() => press(k)} aria-label={k === 'del' ? 'মুছুন' : k === 'go' ? 'ঢুকুন' : bn(k)}>
              {k === 'del' ? <Ic n="del" s={24} /> : k === 'go' ? <Ic n="next" s={24} w={2.4} /> : bn(k)}
            </button>
          ))}
        </div>
      </div>
      {shops && <Sheet title="কোন দোকান?" onClose={() => { setShops(null); setPin(''); }}>
        <div className="card list">
          {shops.map((x) => (
            <button key={x.shop_id} className="li" disabled={busy} onClick={() => serverSubmit(pin, x.shop_id)}>
              <span className="ava"><Ic n="book" s={16} /></span>
              <span className="b" style={{ flex: 1 }}>{x.name}</span>
              <Ic n="next" s={18} />
            </button>
          ))}
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>এই নম্বর একাধিক দোকানে আছে — কোনটিতে ঢুকবেন?</div>
      </Sheet>}
      {demo && <Sheet title="ডেমো অ্যাকাউন্ট" onClose={() => setDemo(false)}>
        <div className="card list">
          {db.staff.filter((x) => x.active).map((x) => (
            <button key={x.id} className="li" onClick={() => { setDemo(false); setNumber(digits(x.phone)); }}>
              <span className="ava">{x.name.slice(0, 2)}</span>
              <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{x.name}</span><span className="tiny muted">{(roleOf(db, x) || {}).name}</span></span>
              <span className="small muted" style={{ textAlign: 'right' }}>{bn(x.phone)}<br />পিন {bn(x.pin)}</span>
            </button>
          ))}
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>চাপ দিলে নম্বর বসবে, তারপর পিন দিন।</div>
      </Sheet>}
    </div>
  );
}

/* Server mode: a PIN reset by the platform admin must be replaced before anything else (auth.md rule 37). */
function NewPin({ onDone }) {
  const { say, logout } = useApp();
  const [first, setFirst] = useState(null); const [pin, setPin] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async (p) => {
    if (!first) { setFirst(p); setPin(''); return; }
    if (p !== first) { setErr('দুইবার একই পিন দিন — আবার শুরু করুন'); setFirst(null); setPin(''); return; }
    setBusy(true);
    try { const info = await changePin(p); say('নতুন পিন সেট হলো'); onDone(info); } catch (e) { setErr(e.message); setFirst(null); setPin(''); } finally { setBusy(false); }
  };
  const press = (k) => {
    if (busy || k === 'go') return;
    setErr('');
    if (k === 'del') { setPin(pin.slice(0, -1)); return; }
    if (pin.length >= 4) return;
    const p = pin + k; setPin(p);
    if (p.length === 4) setTimeout(() => save(p), 150);
  };
  React.useEffect(() => {
    const onKey = (e) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="login">
      <div className="lg-col">
        <div className="lg-top">
          <span className="lg-logo"><Ic n="book" s={28} /></span>
          <div className="lg-title">নতুন পিন</div>
          <div className="lg-sub">{first ? 'নতুন পিন আবার দিন' : 'আগে নতুন পিন সেট করুন — ৪ সংখ্যা'}</div>
        </div>
        <div className="lg-body">
          <span className="lg-lb">{bn('4')} সংখ্যার নতুন পিন</span>
          <div className="lg-pins" aria-label={'পিন ' + bn(pin.length) + ' সংখ্যা দেওয়া হয়েছে'}>
            {[0, 1, 2, 3].map((i) => <span key={i} className={'lg-box' + (i < pin.length ? ' full' : '') + (i === pin.length ? ' on' : '')}>{i < pin.length && <span className="lg-dot" />}</span>)}
          </div>
          {err && <div className="lg-err" role="alert"><Ic n="warn" s={15} />{err}</div>}
          <div className="lg-foot">{busy ? 'সেভ হচ্ছে…' : <button className="lg-link" onClick={logout}>বের হন</button>}</div>
        </div>
      </div>
      <div className="lg-panel">
        <div className="lg-keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'go'].map((k) => (
            <button key={k} className={k === 'del' ? 'fn' : k === 'go' ? 'go' : ''} onClick={() => press(k)} aria-label={k === 'del' ? 'মুছুন' : k === 'go' ? 'ঢুকুন' : bn(k)}>
              {k === 'del' ? <Ic n="del" s={24} /> : k === 'go' ? <Ic n="next" s={24} w={2.4} /> : bn(k)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Server mode: first download after login (decision 5: never open home with half data; retry on failure). */
function ServerLoading({ onReady }) {
  const { db, srv, logout } = useApp();
  const [err, setErr] = useState(false); const [n, setN] = useState(0);
  useEffect(() => {
    let on = true; setErr(false);
    pull().then((m) => { if (on) onReady(toDb(m, srv, db)); }).catch(() => { if (on) setErr(true); });
    return () => { on = false; };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, color: 'var(--ink2)', padding: 16, textAlign: 'center' }}>
      <span className="lg-logo"><Ic n="book" s={28} /></span>
      {err
        ? <><span className="small" role="alert">ডেটা আনা যায়নি — আবার চেষ্টা করুন</span><button className="btn" onClick={() => setN(n + 1)}>আবার চেষ্টা করুন</button></>
        : <span className="small">ডেটা আনা হচ্ছে…</span>}
      <button className="lg-link" onClick={logout}>বের হন</button>
    </div>
  );
}

// The bottom bar builds itself from the person's permissions: the round middle button is
// their main job (first that applies), and tabs they can't use are left out — never an empty gap.
function BottomNav({ cur }) {
  const { db, resetTo, go, setCart, can, me } = useApp();
  const hasTrip = (db.trips || []).some((t) => t.status === 'open' && t.personId === me.id);
  const MAIN = [
    [can('sell'), 'cart', 'বিক্রি', () => { setCart(emptyCart()); go('sale'); }],
    [can('order'), 'clip', 'অর্ডার নিন', () => go('orderNew')],
    [hasTrip && featureOn('delivery'), 'route', 'ডেলিভারি', () => go('myTrip')],
    [can('collect') && can('customers'), 'wallet', 'টাকা পেলাম', () => resetTo('khata')],
    [can('make'), 'build', 'মাল তৈরি', () => go('assembly')],
  ].find((x) => x[0]);
  const tab = (s, ic, t) => (
    <button key={s} className={cur === s ? 'on' : ''} aria-current={cur === s ? 'page' : undefined} onClick={() => resetTo(s)}>
      <Ic n={ic} s={24} w={cur === s ? 2.2 : 1.75} />{t}
    </button>
  );
  const tabs = [tab('home', 'home', 'হোম'), tab('stock', 'box', 'মাল'), ...(can('customers') ? [tab('khata', 'book', 'খাতা')] : []), tab('more', 'more', 'আরো')];
  const items = MAIN ? [...tabs.slice(0, 2), <button key="main" className="sale" onClick={MAIN[3]}><span className="fab"><Ic n={MAIN[1]} s={24} w={2} /></span>{MAIN[2]}</button>, ...tabs.slice(2)] : tabs;
  return <nav className="nav" aria-label="মূল মেনু" style={{ gridTemplateColumns: 'repeat(' + items.length + ', minmax(0, 1fr))' }}>{items}</nav>;
}
export function Ava({ c, size = 42 }) {
  if (c && c.photo) return <img src={c.photo} alt="" className="ava" style={{ width: size, height: size, objectFit: 'cover', padding: 0 }} />;
  return <span className="ava" style={{ width: size, height: size }}>{c ? c.name.slice(0, 2) : <Ic n="user" s={20} />}</span>;
}
const SearchBox = ({ value, onChange, placeholder, onEnter, scan }) => {
  const { db, say } = useApp();
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: 14, padding: '0 12px', height: 52 }}>
        <Ic n="search" s={20} style={{ color: 'var(--ink2)' }} />
        <input value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter(value.trim()); }} placeholder={placeholder} aria-label={placeholder} style={{ border: 0, outline: 0, fontSize: 17, width: '100%', background: 'transparent', color: 'var(--ink)' }} />
        {value && <button onClick={() => onChange('')} aria-label="মুছুন" style={{ border: 0, background: 'none', color: 'var(--ink2)', display: 'flex' }}><Ic n="x" s={18} /></button>}
      </label>
      <button className="btn btn-pri" style={{ width: 52, minHeight: 52, padding: 0 }} aria-label="মুখে বলুন" onClick={() => listen(onChange, say)}><Ic n="mic" s={24} /></button>
      {scan && db.settings.barcode.on && <button className="btn btn-soft" style={{ width: 52, minHeight: 52, padding: 0 }} aria-label="বারকোড স্ক্যান" onClick={scan}><Ic n="id" s={24} /></button>}
    </div>
  );
};

/* ================= HOME ================= */
function Home() {
  const { db, go, owner, user, setCart, can, me, update, resetTo } = useApp();
  const c = dayCash(db, today());
  const low = db.products.filter((p) => p.stock <= p.lowAt && !p.id.startsWith('g'));
  const fl = flags(db).length + overLimitSales(db).length + staffExpenses(db).length + staffCashOuts(db).length; const um = unmatched(db).length;
  const req = featureOn('orders') ? db.orders.filter((o) => o.status === 'request').length : 0;
  const rq = featureOn('repairs') ? db.repairs.filter((r) => r.status === 'queue').length : 0;
  const myTrips = (db.trips || []).filter((t) => t.status === 'open' && t.personId === me.id);
  const oldTrips = !featureOn('delivery') ? [] : (db.trips || []).filter((t) => t.status === 'open' && t.date < today());
  const waitDel = !featureOn('delivery') ? 0 : live(db).filter((x) => isDel(x) && x.delivery.status === 'pending').length;
  const unv = unverifiedOnline(db);
  const startSale = () => { setCart(emptyCart()); go('sale'); };
  const ALL = [['sale', 'cart', 'বিক্রি', 'sell'], ['orderNew', 'clip', 'অর্ডার নিন', 'order'], ['orders', 'receipt', 'কাস্টমারের অর্ডার', 'order|sell'], ['purchase', 'truck', 'মাল কেনা', 'grn'],
    ['khata', 'book', 'বাকি খাতা', 'customers'], ['memos', 'receipt', 'মেমো তালিকা', 'memos'], ['expense', 'tea', 'খরচ', 'expense'], ['returns', 'ret', 'ফেরত', 'returns'],
    ['deliveries', 'route', 'ডেলিভারি', 'OWNER'], ['closing', 'cash', 'ক্যাশ মেলানো', 'closing'], ['stock', 'box', 'মাল দেখুন', '']];
  const ok = (k) => !k || (k === 'OWNER' ? owner : k.split('|').some((x) => can(x)));
  // Owner: fixed order — money first (বিক্রি, বাকি আদায়, খরচ, ফেরত ও বদল), then goods and day end, then আরো.
  const OWNER_TILES = [['sale', 'cart', 'বিক্রি', ''], ['collect', 'wallet', 'বাকি আদায়', ''], ['expense', 'tea', 'খরচ', ''], ['returns', 'ret', 'ফেরত ও বদল', ''],
    ['stock', 'box', 'মাল', ''], ['purchase', 'truck', 'মাল কেনা', ''], ['closing', 'cash', 'ক্যাশ মেলানো', ''], ['more', 'dots', 'আরো', '']];
  const actions = owner ? OWNER_TILES.filter((a) => screenOn(a[0])) : [...(myTrips.length && featureOn('delivery') ? [['myTrip', 'truck', 'আমার ডেলিভারি', '']] : []), ...ALL.filter((a) => ok(a[3]) && screenOn(a[0]) && !(owner && a[0] === 'orders') && !(a[0] === 'stock' && owner) && !(a[0] === 'memos' && owner))].slice(0, 8);
  const [collect, setCollect] = useState(false);
  return (
    <>
      <div className="home-top">
        <div className="row"><div className="small" style={{ opacity: 0.9 }}>{longDate()} · {banglaDate()}</div><SyncBadge /></div>
        <div className="shop">{db.settings.shop}</div>
        <div className="small" style={{ opacity: 0.9 }}>{user} · {(roleOf(db, me) || {}).name}</div>
      </div>
      {can('reports') || can('closing') ? <div className="sum card cardpad">
        <div className="small muted">আজকের বিক্রি</div>
        <div className="num" style={{ fontSize: 32 }}>{tk(c.total)}</div>
        <div className="grid2" style={{ marginTop: 10, gap: 8 }}>
          <div style={{ background: 'var(--brand-soft)', borderRadius: 12, padding: '8px 10px' }}>
            <div className="tiny in b">+ জমা</div><div className="num in" style={{ fontSize: 20 }}>{tk(c.sales + c.coll)}</div>
            <div className="tiny muted">বিক্রি {bn(c.sales)} · আদায় {bn(c.coll)}</div>
          </div>
          <div style={{ background: 'var(--out-soft)', borderRadius: 12, padding: '8px 10px' }}>
            <div className="tiny out b">− বাকি ও খরচ</div><div className="num out" style={{ fontSize: 20 }}>{tk(c.credit + c.exp)}</div>
            <div className="tiny muted">বাকি {bn(c.credit)} · খরচ {bn(c.exp)}</div>
          </div>
        </div>
      </div> : <div className="sum card cardpad"><div className="small muted">আসসালামু আলাইকুম</div><div className="num" style={{ fontSize: 24 }}>{user}</div><div className="tiny muted">আপনি যা যা করতে পারবেন নিচে আছে</div></div>}
      <div className="pad stack">
        <div className="group"><div className="grid4">
          {actions.map(([s, ic, t]) => <button key={s} className="qa" onClick={() => (s === 'sale' ? startSale() : s === 'collect' ? setCollect(true) : s === 'more' ? resetTo('more') : go(s))}><Circle n={ic} size={50} tone={s === 'sale' ? 'solid' : 'brand'} />{t}</button>)}
        </div></div>
        {(low.length > 0 || (req > 0 && (can('order') || can('sell'))) || (can('closing') && fl) || (owner && (rq || waitDel || oldTrips.length)) || (can('closing') && (unv.length > 0 || c.missed)) || um > 0) && (
          <>
            <div className="sec">দেখে নিন</div>
            <div className="stack" style={{ gap: 8 }}>
              {owner && oldTrips.map((t) => { const days = Math.round((new Date(today()) - new Date(t.date)) / 864e5); return <Alert key={t.id} onClick={() => go('tripClose', { id: t.id })} tag="ডেলিভারি">{t.person}এর ট্রিপ <b>{days === 1 ? 'গতকাল থেকে' : bn(days) + ' দিন ধরে'}</b> খোলা</Alert>; })}
              {owner && waitDel > 0 && <Alert onClick={() => go('deliveries')} tag="ডেলিভারি"><b>{bn(waitDel)}টি</b> মেমো পাঠানো বাকি</Alert>}
              {can('closing') && unv.length > 0 && <Alert onClick={() => go('closing')} tag="অনলাইন"><b>{bn(unv.length)}টি</b> অনলাইন টাকা যাচাই বাকি · {tk(r2(unv.reduce((a, x) => a + x.amount, 0)))}</Alert>}
              {low.slice(0, 2).map((p) => <Alert key={p.id} onClick={() => go('product', { pid: p.id })} tag="মাল কম">{p.name}: আর <b>{bn(p.stock)}টি</b></Alert>)}
              {low.length > 2 && <Alert onClick={() => go('stock', { tab: 'low' })} tag="মাল কম">আরো {bn(low.length - 2)}টি মাল কমে গেছে</Alert>}
              {req > 0 && (can('order') || can('sell')) && <Alert onClick={() => go('orders')} tag="অর্ডার"><b>{bn(req)}টি</b> অর্ডার বিল করা বাকি</Alert>}
              {can('closing') && c.missed && <Alert onClick={() => go('closing')} tag="ক্যাশ">গতকাল দোকান বন্ধ করা হয়নি</Alert>}
              {can('closing') && fl > 0 && <Alert onClick={() => go('closing')} tag="দেখুন"><b>{bn(fl)}টি</b> জিনিস মালিকের দেখা বাকি (কম দাম, সীমার বেশি বাকি, খরচ)</Alert>}
              {owner && (db.securityLog || []).filter((x) => !x.seen).length > 0 && <Alert onClick={() => update((d) => { (d.securityLog || []).forEach((x) => { x.seen = true; }); })} tag="সতর্ক">{(db.securityLog || []).filter((x) => !x.seen).slice(-1).map((x) => x.name + 'এর নম্বরে ' + bn(x.n) + ' বার ভুল পিন · ' + dm(x.t.slice(0, 10)))[0]} — দেখলাম</Alert>}
              {um > 0 && <Alert onClick={() => go(can('closing') ? 'closing' : 'stock')} tag="মেলানো"><b>{bn(um)}টি</b> দ্রুত বিক্রি স্টকে মেলানো বাকি</Alert>}
              {owner && rq > 0 && <Alert onClick={() => go('repairs')} tag="মেরামত"><b>{bn(rq)}টি</b> ফেরত মাল মেরামতের অপেক্ষায়</Alert>}
            </div>
          </>
        )}
      </div>
      {collect && <CollectDue onClose={() => setCollect(false)} />}
    </>
  );
}
function Alert({ tag, onClick, children }) {
  return <button className="alert" onClick={onClick}><span className="dot" /><span style={{ flex: 1 }}>{children}</span><span className="tag">{tag}</span><Ic n="next" s={18} /></button>;
}

/* ================= SALE ================= */
function Steps({ n }) {
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 13, fontWeight: 600 }} aria-label={'ধাপ ' + bn(n) + ' এর ৩'}>
      {[1, 2, 3].map((i) => <span key={i} style={{ width: 24, height: 24, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: i === n ? '#FFFFFF' : 'rgba(255,255,255,.18)', color: i === n ? '#17663F' : '#FFFFFF' }}>{bn(i)}</span>)}
    </div>
  );
}
// Each sellable line: one per variant (only shops that turned variation on see more than one), plus repaired stock.
function sellables(db, filter) {
  const out = [];
  db.products.filter((p) => p.type !== 'part' && filter(p)).forEach((p) => {
    p.variants.forEach((v) => out.push({ key: p.id + ':' + v.id, p, v, variant: 'new', avail: v.stock, name: p.name + (p.hasVar ? ' · ' + (v.name || 'সাধারণ') : '') }));
    if (p.repaired > 0) out.push({ key: p.id + ':r', p, v: p.variants[0], variant: 'repaired', avail: p.repaired, name: p.name + ' (মেরামতি)' });
  });
  return out;
}
function CatChips({ value, onChange }) {
  const { db } = useApp();
  const [pick, setPick] = useState(false);
  const tops = [...new Set([...(db.recentCats || []).map((id) => catTop(db, id)), ...db.categories.filter((k) => !k.parentId).map((k) => k.id)])].filter(Boolean).slice(0, 5);
  const inTops = !value || tops.includes(value);
  return (
    <>
      <div className="chips">
        <button className={!value ? 'on' : ''} onClick={() => onChange('')}>সব</button>
        {!inTops && <button className="on" onClick={() => setPick(true)}>{kById(db, value).name}</button>}
        {tops.map((id) => <button key={id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>{kById(db, id).name}</button>)}
        <button onClick={() => setPick(true)}>সব ক্যাটাগরি ({bn(db.categories.length)}) ▾</button>
      </div>
      {pick && <CategoryPicker allowAny onClose={() => setPick(false)} onPick={(k) => { onChange(k ? k.id : ''); setPick(false); }} />}
    </>
  );
}

function Sale() {
  const { db, cart, setCart, go, say } = useApp();
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [quick, setQuick] = useState(false); const [scan, setScan] = useState(false);
  const list = sellables(db, (p) => inCat(db, p, cat) && matchProduct(p, q));
  const [shown, sentinel, more] = usePaged('sale:' + cat + q, list.length);
  const qtyOf = (k) => (cart.items.find((i) => i.key === k) || {}).qty || 0;
  const count = cart.items.reduce((a, i) => a + i.qty, 0);
  const add = (e) => {
    if (qtyOf(e.key) >= e.avail) { say('স্টকে আর নেই'); return; }
    setCart((c) => {
      const items = c.items.slice(); const ex = items.find((i) => i.key === e.key);
      if (ex) ex.qty += 1; else items.push({ key: e.key, pid: e.p.id, vid: e.v.id, variant: e.variant, name: e.name, qty: 1, price: 0, touched: false, quick: false, max: e.avail });
      return { ...c, items };
    });
  };
  const addCode = (code) => { const r = byBarcode(db, code); if (!r) return false; const e = sellables(db, (p) => p.id === r.p.id).find((x) => x.v.id === r.v.id && x.variant === 'new'); if (e) { add(e); say(e.name + ' যোগ হলো'); setQ(''); } return true; };
  return (
    <>
      <Header title="মাল বাছুন" right={<Steps n={1} />} />
      <div className="pad stack" style={{ paddingBottom: 0 }}>
        <SearchBox value={q} onChange={setQ} placeholder="নাম বা লোকাল নাম" onEnter={(v) => v && addCode(v)} scan={() => setScan(true)} />
        <CatChips value={cat} onChange={setCat} />
        <div className="grid2">
          {list.slice(0, shown).map((e) => {
            const n = qtyOf(e.key); const lowNow = e.variant === 'new' && e.avail <= e.p.lowAt;
            return (
              <button key={e.key} className={'tile' + (n ? ' on' : '')} disabled={e.avail <= 0} onClick={() => add(e)}>
                {n > 0 && <span className="cnt">{bn(n)}</span>}
                <span className="ph" style={{ height: 80, width: '100%' }}><PIc p={e.p} s={40} w={1.5} /></span>
                <span className="nm">{e.name}</span>
                <span className="small" style={{ marginTop: 2 }}>{e.avail <= 0 ? <span className="tag r">স্টক নেই</span> : lowNow ? <span className="tag">স্টক {bn(e.avail)} · কম</span> : <span className="muted">স্টক {bn(e.avail)}</span>}</span>
              </button>
            );
          })}
          <button className="tile" style={{ gridColumn: 'span 2', flexDirection: 'row', alignItems: 'center', gap: 12, borderStyle: 'dashed', borderColor: 'var(--brand)' }} onClick={() => setQuick(true)}>
            <Circle n="bolt" size={42} />
            <span><span className="b" style={{ display: 'block' }}>লিস্টে নেই? এখনই বেচুন</span><span className="small muted">নাম আর দাম দিন, পরে স্টকে মিলাবেন</span></span>
          </button>
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
        <div style={{ height: 8 }} />
      </div>
      <div className="bar">
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="num in" style={{ fontSize: 28 }}>{bn(count)}</span><span className="small" style={{ lineHeight: 1.2 }}>টা মাল<br />বাছা হয়েছে</span>
          {count > 0 && <button className="mini" style={{ marginLeft: 'auto' }} onClick={() => setCart((c) => ({ ...c, items: [] }))}>মুছুন</button>}
        </div>
        <button className="btn btn-pri" disabled={!count} onClick={() => go('checkout')}>দাম দিন</button>
      </div>
      {quick && <QuickSale onClose={() => setQuick(false)} />}
      {scan && <ScanSheet onClose={() => setScan(false)} onFound={(r) => { addCode(r.v.barcode); setScan(false); }} />}
    </>
  );
}
function QuickSale({ onClose }) {
  const { setCart, say } = useApp();
  const [name, setName] = useState(''); const [price, setPrice] = useState(0); const [qty, setQty] = useState(1);
  const add = () => {
    if (!name.trim() || !price) { say('নাম আর দাম দুটোই দিন'); return; }
    setCart((c) => ({ ...c, items: [...c.items, { key: uid('q'), pid: null, vid: null, variant: null, name: name.trim(), qty, price, touched: true, quick: true, max: 999 }] }));
    say('যোগ হলো — দিন শেষে স্টকে মিলিয়ে নেবেন'); onClose();
  };
  return (
    <Sheet title="লিস্টে নেই এমন মাল" onClose={onClose}>
      <div className="stack">
        <label className="lbl">মালের নাম
          <span style={{ display: 'flex', gap: 8 }}><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ইয়ারফোন" />
            <button className="btn btn-pri" style={{ width: 52, minHeight: 52, padding: 0 }} aria-label="মুখে বলুন" onClick={() => listen(setName, say)}><Ic n="mic" /></button></span>
        </label>
        <div className="grid2" style={{ alignItems: 'end' }}>
          <AmountField places={4} label="দাম (প্রতিটি)" value={price} onChange={setPrice} />
          <div className="lbl">কয়টি<Stepper value={qty} onChange={setQty} min={1} /></div>
        </div>
        <button className="btn btn-pri btn-full" onClick={add}>বিলে যোগ করুন</button>
      </div>
    </Sheet>
  );
}

function Checkout() {
  const { db, cart, setCart, update, resetTo, say, user, can } = useApp();
  const [pick, setPick] = useState(false); const [kp, setKp] = useState(null);
  const cust = cart.customerId ? cById(db, cart.customerId) : null;
  const b2b = cust && cust.kind === 'b2b';
  const thresh = (it) => { if (it.quick) return 0; const p = pById(db, it.pid); return b2b ? p.ws : p.min; };
  const lines = cart.items.map((it) => ({ ...it, price: it.touched || it.quick ? it.price : thresh(it) }));
  const raw = r2(lines.reduce((a, l) => a + r2(l.qty * l.price), 0)); // each line rounded once, then added
  const total = roundTotal(raw, db.settings.rounding);
  const roundAdj = r2(total - raw);
  // পুরো পেলাম and কিছু বাকি share one flow: a cash box + online lines. Only the starting cash differs.
  const payMode = cart.payMode || (cart.pay === 'credit' ? 'credit' : 'full');
  const onl = payMode === 'credit' ? [] : cart.online || [];
  const onlSum = r2(onl.reduce((a, x) => a + x.amount, 0));
  const maxCash = Math.max(0, r2(total - onlSum));
  const cashRest = maxCash;
  const cashVal = payMode === 'credit' ? 0 : cart.cash == null ? (payMode === 'full' ? maxCash : 0) : cart.cash;
  const cashOver = cashVal > maxCash + 0.001;
  const payLines = payMode === 'credit' ? [] : [...(cashVal > 0 ? [{ acc: 'cash', amount: cashVal }] : []), ...onl];
  const leftToPay = Math.max(0, r2(total - onlSum - cashVal));
  const paid = r2(Math.min(total, payLines.reduce((a, x) => a + x.amount, 0)));
  const due = r2(total - paid);
  // tabs are quick presets for the lines below; the highlighted tab follows the lines
  const [payEdit, setPayEdit] = useState(null);
  const shownTab = payMode === 'credit' ? 'credit' : due > 0 ? 'part' : 'full';
  const pickTab = (k) => { setCart((c) => ({ ...c, payMode: k, cash: k === 'part' ? 0 : null, cashTxt: null, online: k === 'credit' ? [] : c.online })); setPayEdit(null); };
  const typeCash = (txt) => {
    const raw = bn(en(txt).replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'));
    setCart((c) => ({ ...c, payMode: c.payMode === 'credit' ? 'part' : c.payMode || 'full', cash: num(raw), cashTxt: raw }));
  };
  const prevDue = cust ? customerDue(db, cust.id) : 0;
  const overLimit = cust && cust.limit > 0 && prevDue + due > cust.limit;
  const deliver = featureOn('delivery') && (cart.deliver == null ? !!cart.orderId : cart.deliver);
  const setItem = (key, patch) => setCart((c) => ({ ...c, items: c.items.map((i) => (i.key === key ? { ...i, ...patch } : i)).filter((i) => i.qty > 0) }));
  const finish = () => {
    if (!lines.length) return;
    if (cashOver || onlSum > total + 0.001) { say('বিলের চেয়ে বেশি টাকা লেখা হয়েছে — ঠিক করুন'); return; }
    if (due > 0 && !can('credit')) { say('বাকি দেওয়ার অনুমতি নেই — পুরো টাকা নিন'); return; }
    if (!can('belowMin') && lines.some((l) => !l.quick && l.price < thresh(l))) { say('কমপক্ষে দামের নিচে বেচার অনুমতি নেই — দাম ঠিক করুন'); return; }
    if (due > 0 && !cust) { say('বাকি রাখতে হলে কাস্টমার বাছুন'); setPick(true); return; }
    if (deliver && !cust) { say('পৌঁছে দিতে হলে কাস্টমার বাছুন'); setPick(true); return; }
    const no = db.settings.memoNo; const saleId = uid();
    const lineIds = lines.map(() => uuid()); const payIds = payLines.map(() => uuid()); // server mode: the phone names lines + payments (sales rule 14)
    update((d) => {
      d.settings.memoNo += 1;
      if (cart.reissueOf) cancelMemo(d, cart.reissueOf, cart.reissueWhy || 'ভুল ঠিক করা', user, no);
      const items = lines.map((it, k) => {
        const p = it.pid ? d.products.find((x) => x.id === it.pid) : null;
        let avg = 0; let fifo = 0;
        if (p) {
          avg = p.cost;
          if (it.variant === 'repaired') { p.repaired -= it.qty; mv(d, p.id, 'salerep', -it.qty, 'repaired', 'মেমো ' + no, p.cost); fifo = avg; }
          else fifo = deliver ? reserveOut(d, p.id, it.vid, it.qty, 'মেমো ' + no, undefined, { no, idx: k }) : stockOut(d, p.id, it.vid, it.qty, 'sale', 'মেমো ' + no, undefined, { no, idx: k });
        }
        return { ...(SERVER ? { lineId: lineIds[k] } : {}), pid: it.pid, vid: it.vid || null, name: it.name, variant: it.variant, qty: it.qty, price: it.price, cost: avg, costFifo: fifo, min: p ? (b2b ? p.ws : p.min) : 0, quick: !!it.quick, matched: !it.quick, reviewed: !!cart.orderId,
          warranty: p ? p.warranty : null, warrantyUntil: p && !b2b ? addPeriod(today(), p.warranty) : null };
      });
      d.sales.push({ id: saleId, no, date: today(), time: nowTime(), customerId: cart.customerId, staff: user, items, subtotal: raw, roundAdj, total, paid, due, pays: payLines.map(({ auto, ...x }, k) => ({ ...x, ...(SERVER ? { id: payIds[k] } : {}), by: user, at: stamp(), verified: isCash(x) || !!x.verified })), kind: 'sale', refNo: null, orderId: cart.orderId, note: cart.note || '', reissueOf: cart.reissueOf || null, history: [], overLimit: overLimit ? { limit: cust.limit, over: r2(prevDue + due - cust.limit), ok: false } : null, delivery: deliver ? { status: 'pending', tripId: null, got: [], log: [{ t: stamp(), by: user, text: 'বিল হলো — পৌঁছে দিতে হবে' }] } : null });

      if (cust) d.recentBuyers = [cust.id, ...d.recentBuyers.filter((x) => x !== cust.id)].slice(0, 6);
      if (cart.orderId) {
        const o = d.orders.find((x) => x.id === cart.orderId); o.status = 'billed'; o.billNo = no; o.billNote = cart.note || '';
        if (cart.changeText) o.log.push({ t: today(), text: cart.changeText });
        o.log.push({ t: today(), text: 'মেমো ' + dn(no) + ' বিল করলেন ' + user });
      }
    });
    if (SERVER) {
      const old = cart.reissueOf ? db.sales.find((x) => x.no === cart.reissueOf) : null;
      const vidOf = (it) => it.vid || ((db.products.find((x) => x.id === it.pid) || { variants: [] }).variants[0] || {}).id;
      enqueue({
        path: '/sales',
        body: {
          id: saleId, number: deviceCode(db) + '-' + no, business_date: today(), customer_id: cart.customerId || null, total, note: cart.note || null,
          lines: lines.map((it, k) => (it.quick ? { id: lineIds[k], quick: true, name: it.name, qty: it.qty, price: it.price }
            : { id: lineIds[k], product_id: it.pid, variant_id: vidOf(it), qty: it.qty, price: it.price, ...(it.variant === 'repaired' ? { repaired: true } : {}) })),
          payments: payLines.map((x, k) => [x, payIds[k]]).filter(([x]) => x.amount).map(([x, id]) => (isCash(x) ? { id, account_id: null, amount: x.amount }
            : { id, account_id: x.acc, amount: x.amount, ...(x.trx ? { trx_id: x.trx } : {}), ...(x.sent ? { sent_amount: x.sent } : {}) })),
          delivery: !!deliver,
          ...(old ? { reissue_of_sale_id: old.id, reissue_reason: cart.reissueWhy || 'ভুল ঠিক করা' } : {}),
          ...(cart.orderId ? { order_id: cart.orderId, ...(cart.changeText ? { order_change_note: cart.note || cart.changeText } : {}) } : {}),
        },
        makes: [saleId], uses: [cart.customerId, old && old.id, cart.orderId, ...lines.map((it) => it.pid)], 
        label: 'মেমো ' + dn(no) + ' · ' + tk(total),
      });
    }
    setCart(emptyCart()); resetTo('bill', { no });
  };
  return (
    <>
      <Header title="দাম ও টাকা" sub={cart.orderId ? 'অর্ডার থেকে বিল' : cart.reissueOf ? 'মেমো ' + dn(cart.reissueOf) + ' এর বদলে — বিক্রি শেষ চাপলে পুরনোটা বাতিল হবে' : null} right={<Steps n={2} />} />
      <div className="pad stack">
        <button className="card li" onClick={() => !cart.orderId && setPick(true)}>
          <Ava c={cust} />
          <span style={{ flex: 1 }}>
            <span className="b" style={{ display: 'block' }}>{cust ? cust.name : 'সাধারণ কাস্টমার'}</span>
            {cust ? <span className="tiny out b">আগের বাকি {tk(prevDue)}{cust.limit ? ' · সীমা ' + tk(cust.limit) : ''}</span> : <span className="tiny muted">বাকি দিলে কাস্টমার বাছুন</span>}
          </span>
          {!cart.orderId && <Ic n="next" s={20} />}
        </button>
        <div className="card list">
          {lines.map((l) => {
            const t = thresh(l); const low = !l.quick && l.price < t;
            return (
              <div key={l.key} style={{ padding: '12px 14px' }}>
                <div className="row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="b">{l.name}{l.quick && <span className="tag n" style={{ marginLeft: 6 }}>দ্রুত</span>}</div>
                    <div className="tiny muted">{l.quick ? 'লিস্টের বাইরে' : (b2b ? 'পাইকারি ' : 'কমপক্ষে ') + tk(t)}</div>
                  </div>
                  <button className={'amt compact' + (low ? ' warnamt' : '')} style={{ width: 116 }} onClick={() => setKp(l.key)} aria-label={l.name + ' এর দাম'}>{tk(l.price)}</button>
                </div>
                <div className="row" style={{ marginTop: 8 }}>
                  <Stepper value={l.qty} onChange={(v) => setItem(l.key, { qty: v })} min={0} max={l.max} />
                  <span className="b">= {tk(r2(l.qty * l.price))}</span>
                </div>
                {low && <div className="warn" style={{ marginTop: 8 }}><Ic n="warn" s={18} />{can('belowMin') ? 'দাম কম! বেচা যাবে, মালিক পরে দেখবেন।' : 'দাম কম! এই দামে বেচার অনুমতি নেই।'}</div>}
                {!low && l.pid && pById(db, l.pid) && l.price < pById(db, l.pid).cost && <div className="warn" style={{ marginTop: 8 }}><Ic n="warn" s={18} />এই দামে লস হতে পারে — মালিক দেখবেন।</div>}
              </div>
            );
          })}
        </div>
        {cart.note && <div className="card cardpad small"><b>বদলের নোট:</b> {cart.note}</div>}
        {featureOn('delivery') && <div className="sec">মাল কীভাবে যাবে?</div>}
        {featureOn('delivery') && <div className="seg">{[[false, 'হাতে হাতে'], [true, 'পৌঁছে দিতে হবে']].map(([k, t]) => <button key={t} className={deliver === k ? 'on' : ''} onClick={() => setCart((c) => ({ ...c, deliver: k }))}>{t}</button>)}</div>}
        {deliver && <div className="tiny muted" style={{ padding: '0 2px' }}>মাল “পথে” তে যাবে — দোকানে পৌঁছালে বিক্রি আর বাকি পাকা হবে</div>}
        {cust && prevDue < 0 && <div className="card cardpad small" style={{ background: 'var(--brand-soft)', borderColor: 'transparent' }}>আগের অগ্রিম {tk(-prevDue)} — এই বিলের বাকি থেকে নিজে থেকে কাটা যাবে</div>}
        <div className="sec">টাকা কীভাবে?</div>
        <div className="seg">{[['full', 'পুরো পেলাম'], ...(can('credit') ? [['credit', 'পুরো বাকি'], ['part', 'কিছু বাকি']] : [])].map(([k, t]) => <button key={k} className={shownTab === k ? 'on' : ''} onClick={() => pickTab(k)}>{t}</button>)}</div>
        {payMode === 'credit' ? (
          <div className="card cardpad stack" style={{ gap: 4 }}>
            <div className="small">এই মেমোতে টাকা পাইনি</div>
            <div className="row"><span>বাকি খাতায় যাবে</span><b className="out">{tk(total)}</b></div>
            {cust && <div className="row tiny muted"><span>মোট বাকি হবে</span><span>{tk(r2(prevDue + total))}</span></div>}
          </div>
        ) : <>
          <div className="card list">
            <div className="row" style={{ padding: '10px 14px' }}>
              <PayIcon acc="cash" />
              <span style={{ flex: 1 }}>ক্যাশে পেলাম</span>
              <label className={'cashbox' + (cashOver ? ' bad' : '')}><span>৳</span><input inputMode="decimal" value={cart.cashTxt != null && cart.cash != null ? cart.cashTxt : cashVal ? bn(String(cashVal)) : ''} placeholder="০" onChange={(e) => typeCash(e.target.value)} onFocus={(e) => e.target.select()} aria-label="ক্যাশে কত পেলেন" autoFocus={payMode === 'part'} /></label>
            </div>
            {onl.map((x, i) => (
              <div key={i} className="row" style={{ padding: '10px 14px' }}>
                <PayIcon acc={x.acc} />
                <button style={{ flex: 1, minWidth: 0, textAlign: 'left', border: 0, background: 'none', color: 'var(--ink)', padding: 0 }} onClick={() => setPayEdit(i)}>
                  <span style={{ display: 'block' }}>{accName(db, x.acc)}</span>
                  <span className="tiny muted">{x.trx ? 'TrxID ' + x.trx : 'TrxID নেই'}{x.sent && x.sent !== x.amount ? ' · চার্জসহ ' + tk(x.sent) : ''}</span>
                </button>
                <b className="num" style={{ fontSize: 17 }}>{tk(x.amount)}</b>
                <button className="iconbtn" style={{ width: 34, height: 34, color: 'var(--ink2)' }} onClick={() => setCart((c) => ({ ...c, online: onl.filter((_, j) => j !== i) }))} aria-label="বাদ দিন"><Ic n="x" s={16} /></button>
              </div>
            ))}
          </div>
          {cashOver && <div className="small" role="alert" style={{ color: 'var(--out)', padding: '0 2px', display: 'flex', gap: 6, alignItems: 'center' }}><Ic n="warn" s={16} />ক্যাশ সর্বোচ্চ {tk(maxCash)} — এর বেশি লেখা যাবে না, ঠিক করুন</div>}
          {(db.settings.payAccounts || []).length > 0 && <>
            <button className="paymore" disabled={leftToPay <= 0} onClick={() => setPayEdit('new')}><Ic n="plus" s={16} />{onl.length ? 'আরেকটা অনলাইন' : 'বিকাশ/ব্যাংকে পেলাম'}</button>
            {leftToPay <= 0 && !cashOver && onl.length === 0 && <div className="tiny muted" style={{ padding: '0 2px', marginTop: -6 }}>অনলাইনে নিলে আগে ক্যাশের টাকা কমান</div>}
          </>}
          <div className="card cardpad stack" style={{ gap: 4 }}>
            <div className="row"><span>মোট পেলাম</span><b className={cashOver ? 'out' : 'in'}>{tk(r2(cashVal + onlSum))}</b></div>
            {cashOver ? <div className="row out small b"><span>বিলের চেয়ে বেশি</span><span>{tk(r2(cashVal + onlSum - total))}</span></div>
              : due > 0 ? <div className="row"><span>{can('credit') ? 'বাকি খাতায় যাবে' : 'বাকি রাখার অনুমতি নেই'}</span><b className="out">{tk(due)}</b></div>
              : <div className="row in small b"><span>পুরো টাকা পেলাম</span><span>বাকি নেই</span></div>}
          </div>
          {payEdit !== null && (() => {
            const others = r2(onl.reduce((a, x, j) => a + (j === payEdit ? 0 : x.amount), 0));
            const leftNow = Math.max(0, r2(total - others - cashVal));
            const init = payEdit === 'new' ? null : onl[payEdit];
            return <PaySheet onlineOnly noMore init={init} left={leftNow} prefill={payEdit === 'new' ? leftNow : undefined}
              onClose={() => setPayEdit(null)}
              onDone={(x) => { setCart((c) => ({ ...c, cash: c.cash == null ? cashVal : c.cash, online: payEdit === 'new' ? [...onl, x] : onl.map((y, j) => (j === payEdit ? x : y)) })); setPayEdit(null); }} />;
          })()}
        </>}
        {overLimit && <div className="warn"><Ic n="warn" s={18} />সীমা পার হচ্ছে: মোট বাকি হবে {tk(prevDue + due)}। বিক্রি হবে, মালিক দেখবেন।</div>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar">
        <div style={{ flex: 1 }}><div className="small muted">মোট{roundAdj ? ' · রাউন্ড ' + (roundAdj > 0 ? '+' : '−') + tk(Math.abs(roundAdj)) : ''}</div><div className="num" style={{ fontSize: 28 }}>{tk(total)}</div></div>
        <button className="btn btn-pri" disabled={!lines.length || cashOver} onClick={finish}><Ic n="check" s={22} w={2.4} />বিক্রি শেষ</button>
      </div>
      {kp && (() => { const l = lines.find((x) => x.key === kp);
        return <Keypad places={4} title={l.name} hint={'প্রতিটির দাম · ' + (b2b ? 'পাইকারি ' : 'কমপক্ষে ') + tk(thresh(l))} value={l.price} onClose={() => setKp(null)} onDone={(n) => { setItem(kp, { price: n, touched: true }); setKp(null); }} />; })()}
      {pick && <BuyerPicker walkIn onClose={() => setPick(false)} onPick={(x) => { setCart((c) => ({ ...c, customerId: x ? x.id : null })); setPick(false); }} />}
    </>
  );
}

/* ================= BILL ================= */
// Retail memo shows the warranty end date; wholesale memo shows only the period (the shop gives its own warranty).
const wLine = (i, b2b) => i.name + ' ' + wText(i.warranty) + (!b2b && i.warrantyUntil ? ' (' + dmy(i.warrantyUntil) + ' পর্যন্ত)' : '');
function memoText(db, s) {
  const c = s.customerId ? cById(db, s.customerId) : null; const b2b = c && c.kind === 'b2b';
  const lines = s.items.map((i) => '• ' + i.name + ' × ' + bn(i.qty) + ' = ' + tk(r2(i.qty * i.price))).join('\n');
  let t = '*' + db.settings.shop + '*\n' + (s.kind === 'replace' ? 'ওয়ারেন্টি বদল মেমো' : 'ক্যাশ মেমো') + ' নং ' + dn(s.no) + ' · ' + dmy(s.date) + '\n' + (c ? 'নাম: ' + c.name + '\n' : '') + '\n' + lines + '\n\nমোট: ' + tk(s.total);
  if (s.roundAdj) t += ' (রাউন্ড ' + (s.roundAdj > 0 ? '+' : '−') + tk(Math.abs(s.roundAdj)) + ')';
  if (s.kind === 'sale' && salePays(s).some((x) => !isCash(x))) t += '\n' + salePays(s).map((x) => accName(db, x.acc) + ': ' + tk(x.amount) + (x.trx ? ' (' + x.trx + ')' : '')).join('\n');
  if (s.kind === 'sale') { t += '\nজমা: ' + tk(s.paid); if (s.due) t += '\nএই মেমোর বাকি: ' + tk(s.due); if (c) { const cd = customerDue(db, c.id); t += cd < 0 ? '\nদোকানের অগ্রিম: ' + tk(-cd) : '\nসর্বমোট বাকি: ' + tk(cd); } const back = s.delivery && db.payments.filter((p) => p.refund && p.memoNo === s.no).reduce((a2, p) => a2 - p.amount, 0); if (back) t += '\nনগদ ফেরত: ' + tk(back); }
  const w = s.items.filter((i) => i.warranty && i.warranty.n).map((i) => wLine(i, b2b));
  if (w.length) t += '\n\nওয়ারেন্টি: ' + w.join(', ');
  if (s.note) t += '\nনোট: ' + s.note;
  return t + '\n\nধন্যবাদ, আবার আসবেন';
}
function Memo({ s }) {
  const { db } = useApp();
  const c = s.customerId ? cById(db, s.customerId) : null; const b2b = c && c.kind === 'b2b';
  const w = s.items.filter((i) => i.warranty && i.warranty.n);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div className="perf" />
      <div className="memo print-area">
        <div className="head">
          <div style={{ fontSize: 19, fontWeight: 700 }} className="g">{db.settings.shop}</div>
          <div style={{ fontSize: 12 }}>{db.settings.address} · {bn(db.settings.phone)}</div>
          <div style={{ display: 'inline-block', marginTop: 6, background: '#17663F', color: '#FFFFFF', padding: '1px 12px', borderRadius: 999, fontWeight: 600, fontSize: 12 }}>{s.kind === 'replace' ? 'ওয়ারেন্টি বদল মেমো' : 'ক্যাশ মেমো'}</div>
        </div>
        <div className="row" style={{ padding: '8px 0 2px' }}><span>নং <b>{dn(s.no)}</b></span><span>তারিখ <b>{dmy(s.date)}</b></span></div>
        <div style={{ paddingBottom: 8 }}>নাম <b>{c ? c.name : 'সাধারণ কাস্টমার'}</b></div>
        {s.refNo && <div style={{ paddingBottom: 8 }}>আগের মেমো <b>{dn(s.refNo)}</b></div>}
        {s.reissueOf && <div style={{ paddingBottom: 8 }}>বাতিল মেমো <b>{dn(s.reissueOf)}</b> এর বদলে</div>}
        {s.cancelled && <div style={{ margin: '0 0 8px', border: '2px solid #B42318', color: '#B42318', borderRadius: 6, textAlign: 'center', fontWeight: 700, padding: 4 }}>বাতিল মেমো{s.cancelled.newNo ? ' · নতুন মেমো ' + dn(s.cancelled.newNo) : ''}</div>}
        <div className="t th"><span>বিবরণ</span><span>সং</span><span>টাকা</span></div>
        {s.items.map((i, k) => <div key={k} className="t"><span>{i.name}</span><span>{bn(i.qty)}</span><span>{bn(r2(i.qty * i.price))}</span></div>)}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '8px 4px 0' }}>
          {!!s.roundAdj && <div className="row"><span>রাউন্ড</span><span>{s.roundAdj > 0 ? '+' : '−'}{tk(Math.abs(s.roundAdj))}</span></div>}
          <div className="row b" style={{ fontSize: 15 }}><span>মোট</span><span>{tk(s.total)}</span></div>
          {s.kind === 'sale' && <>
            {salePays(s).length > 1 || salePays(s).some((x) => !isCash(x)) ? salePays(s).map((x, i) => <div key={i} className="row"><span>{accName(db, x.acc)}{x.trx ? ' · ' + x.trx : ''}</span><span>{tk(x.amount)}</span></div>)
              : <div className="row"><span>জমা</span><span>{tk(s.paid)}</span></div>}
            <div className="row"><span>এই মেমোর বাকি</span><span>{tk(s.due)}</span></div>
            {c && <div className="row b" style={{ borderTop: '1.5px solid #17663F', marginTop: 4, paddingTop: 4 }}><span>{customerDue(db, c.id) < 0 ? 'দোকানের অগ্রিম' : 'সর্বমোট বাকি'}</span><span>{tk(Math.abs(customerDue(db, c.id)))}</span></div>}
          </>}
        </div>
        {s.note && <div style={{ marginTop: 8, fontSize: 12 }}>নোট: {s.note}</div>}
        {w.length > 0 && <div style={{ marginTop: 10, border: '1px dashed #17663F', borderRadius: 6, padding: '5px 8px', fontSize: 12 }}>ওয়ারেন্টি: {w.map((i) => wLine(i, b2b)).join(', ')}</div>}
        <div className="row" style={{ marginTop: 12, alignItems: 'flex-end', fontSize: 12 }}><span>বিক্রেতা: {s.staff}</span><span style={{ borderTop: '1px solid #16211B', paddingTop: 2 }}>স্বাক্ষর</span></div>
      </div>
    </div>
  );
}
// Everything that happened to a memo, newest last, with links.
// Cancel an old memo — only called when its replacement memo is saved.
function cancelMemo(d, no, reason, user, newNo) {
  const x = d.sales.find((y) => y.no === no); if (!x || x.cancelled) return;
  x.cancelled = { date: today(), by: user, reason, newNo: newNo || null };
  const reserved = notYet(x);
  x.items.forEach((i) => { if (!i.pid || (i.quick && !i.matched)) return;
    if (i.variant === 'repaired') { pById(d, i.pid).repaired += i.qty; mv(d, i.pid, 'void', i.qty, 'repaired', 'মেমো ' + no); return; }
    if (reserved) transitMove(d, i.pid, i.vid, i.qty, 'void', 'মেমো ' + no);
    stockIn(d, i.pid, i.vid, i.qty, i.cost, 'void', 'মেমো ' + no); });
  if (x.delivery) { (d.trips || []).forEach((t) => { if (t.status === 'open') t.memoNos = t.memoNos.filter((n) => n !== no); }); x.delivery.status = 'pending'; x.delivery.tripId = null; }
}
function memoHistory(db, s) {
  const ev = [{ date: s.date, text: (s.kind === 'replace' ? 'ওয়ারেন্টি বদলের মেমো' : 'বিক্রি হলো') + (s.time ? ' · ' + s.time : ''), by: s.staff }];
  if (s.refNo) ev.push({ date: s.date, text: 'মেমো ' + dn(s.refNo) + ' এর ওয়ারেন্টি বদল', link: s.refNo });
  if (s.reissueOf) ev.push({ date: s.date, text: 'বাতিল মেমো ' + dn(s.reissueOf) + ' এর বদলে তৈরি', link: s.reissueOf });
  db.returns.filter((r) => r.saleNo === s.no).forEach((r) => {
    if (r.type === 'commercial') ev.push({ date: r.date, text: bn(r.qty) + 'টি ' + r.name + ' ফেরত (' + r.reason + ') · ' + tk(r.amount) + (r.method === 'due' ? ' বাকি থেকে কাটা' : ' নগদ ফেরত'), by: r.staff, tag: 'ফেরত' });
    else { const rm = db.sales.find((x) => x.kind === 'replace' && x.refNo === s.no && x.date === r.date && x.items.some((i) => i.pid === r.pid)); ev.push({ date: r.date, text: bn(r.qty) + 'টি ' + r.name + ' ওয়ারেন্টিতে বদল', by: r.staff, link: rm && rm.no, tag: 'বদল' }); }
  });
  (s.history || []).forEach((h) => ev.push({ date: h.t, text: h.text, by: h.by }));
  if (isDel(s)) (s.delivery.log || []).forEach((h) => ev.push({ date: h.t, text: h.text, by: h.by, tag: 'ডেলিভারি' }));
  if (s.cancelled) ev.push({ date: s.cancelled.date, text: 'বাতিল: ' + s.cancelled.reason + (s.cancelled.newNo ? ' · নতুন মেমো ' + dn(s.cancelled.newNo) : ''), by: s.cancelled.by, link: s.cancelled.newNo, tag: 'বাতিল' });
  return ev.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}
export function memoBadges(db, s) {
  const b = [];
  if (s.cancelled) b.push(['tag r', 'বাতিল']);
  if (db.returns.some((r) => r.saleNo === s.no && r.type === 'commercial')) b.push(['tag', 'ফেরত আছে']);
  if (db.returns.some((r) => r.saleNo === s.no && r.type === 'warranty')) b.push(['tag g', 'বদল হয়েছে']);
  if (s.kind === 'replace') b.push(['tag n', 'বদলের মেমো']);
  if (isDel(s) && !s.cancelled) { const [cl, t] = DSTAT[s.delivery.status]; const tr = s.delivery.tripId && db.trips.find((x) => x.id === s.delivery.tripId); b.push([cl, t + (s.delivery.status === 'onway' && tr ? ' · ' + tr.person : '')]); }
  return b;
}
function Bill({ no }) {
  const { db, setCart, say, resetTo, go, back, update, owner, user, can } = useApp();
  const s = saleByNo(db, no);
  const [cancel, setCancel] = useState(false); const [why, setWhy] = useState('');
  if (!s) return <><Header title="মেমো" /><div className="empty">মেমো পাওয়া গেল না</div></>;
  const c = s.customerId ? cById(db, s.customerId) : null;
  const text = memoText(db, s);
  const fresh = s.date === today() && !s.cancelled && (s.history || []).length === 0 && !db.returns.some((r) => r.saleNo === s.no);
  const share = [['print', 'প্রিন্ট', () => window.print()], ['wa', 'হোয়াটসঅ্যাপ', () => openWhatsApp(text, waOf(c))], ['msg', 'মেসেঞ্জার', () => shareText(text, say)]];
  const hist = memoHistory(db, s);
  const canCancel = can('cancel') && s.kind === 'sale' && !s.cancelled && !db.returns.some((r) => r.saleNo === s.no) && !(isDel(s) && s.delivery.status === 'onway');
  const doCancel = () => {
    if (!why.trim()) { say('কেন বাতিল করছেন লিখুন'); return; }
    setCart({ items: s.items.map((i) => ({ key: uid('r'), pid: i.pid, vid: i.vid, variant: i.variant, name: i.name, qty: i.qty, price: i.price, touched: true, quick: !i.pid || (i.quick && !i.matched), max: 9999 })),
      customerId: s.customerId, orderId: null, note: '', changeText: '', reissueOf: no, reissueWhy: why.trim(), deliver: isDel(s) ? true : false,
      // same money as the old memo: cash part, online lines (with TrxID), and what was left as বাকি
      ...(() => { const ps = salePays(s).filter((x) => !(x.rejected && x.rejected.mode === 'revert')); const cash = r2(ps.filter(isCash).reduce((a, x) => a + x.amount, 0)); const onl = ps.filter((x) => !isCash(x)).map(({ by, at, ...x }) => x);
        return s.paid <= 0 ? { pay: 'credit', payMode: 'credit', cash: 0, online: [] } : { pay: s.due > 0 ? 'part' : 'cash', payMode: s.due > 0 ? 'part' : 'full', cash, cashTxt: null, online: onl }; })() });
    setCancel(false); say('ঠিক করে “বিক্রি শেষ” চাপলে তবেই মেমো ' + dn(no) + ' বাতিল হবে'); go('checkout');
  };
  return (
    <>
      {fresh ? <header className="hdr">
        <div className="hdr-row" style={{ padding: '14px 12px' }}>
          <button className="iconbtn" onClick={back} aria-label="ফিরে যান"><Ic n="back" s={26} w={2} /></button>
          <span className="circ" style={{ width: 40, height: 40, background: '#FFFFFF', color: '#17663F' }}><Ic n="check" s={24} w={2.6} /></span>
          <div style={{ flex: 1 }}><div className="h-title">{s.kind === 'replace' ? 'বদল হয়ে গেছে' : 'বিক্রি হয়ে গেছে'}</div><div className="h-sub">{db.settings.online ? 'সার্ভারে উঠে গেছে' : 'ফোনে রাখা আছে · নেট এলে উঠে যাবে'}</div></div>
          <button className="iconbtn" onClick={() => resetTo('home')} aria-label="হোমে যান"><Ic n="home" /></button>
        </div>
      </header> : <Header title={'মেমো ' + dn(s.no)} sub={dmy(s.date) + (c ? ' · ' + c.name : '')} right={<div style={{ display: 'flex', gap: 4 }}>{memoBadges(db, s).map(([cl, t]) => <span key={t} className={cl}>{t}</span>)}</div>} />}
      {isDel(s) && !s.cancelled && <div className="pad" style={{ paddingBottom: 0 }}><div className="card cardpad row">
        <span><span className="small muted" style={{ display: 'block' }}>ডেলিভারি</span><span className={DSTAT[s.delivery.status][0]}>{DSTAT[s.delivery.status][1]}</span>
          {s.delivery.receiver && <span className="tiny muted"> · নিলেন {s.delivery.receiver}</span>}</span>
        {s.delivery.photo && <img src={s.delivery.photo} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover' }} />}
      </div></div>}
      <div className="memo-wrap"><Memo s={s} /></div>
      <div className="pad stack" style={{ paddingTop: 0 }}>
        <div className="group"><div className="grid3">{share.map(([ic, t, fn]) => <button key={ic} className="qa" onClick={fn}><Circle n={ic} size={50} />{t}</button>)}</div></div>
        {fresh && can('sell') && <button className="btn btn-pri btn-full" onClick={() => { setCart(emptyCart()); resetTo('sale'); }}><Ic n="plus" />আরেকটা বিক্রি</button>}
        <div className="sec">ইতিহাস</div>
        <div className="card list">
          {hist.map((h, i) => (
            <button key={i} className="li" disabled={!h.link} onClick={() => h.link && go('bill', { no: h.link })} style={{ alignItems: 'flex-start' }}>
              <Circle n={h.tag === 'বাতিল' ? 'x' : h.tag === 'ফেরত' ? 'ret' : h.tag === 'বদল' ? 'wrench' : 'history'} size={34} tone={h.tag === 'বাতিল' ? 'red' : h.tag ? 'warn' : 'brand'} />
              <span style={{ flex: 1 }}><span className="small" style={{ display: 'block' }}>{h.text}</span><span className="tiny muted">{dmy(h.date)}{h.by ? ' · ' + h.by : ''}</span></span>
              {h.link && <span className="small" style={{ color: 'var(--brand-t)', fontWeight: 600 }}>মেমো {bn(h.link)} ›</span>}
            </button>
          ))}
        </div>
        {canCancel && <button className="btn btn-sec btn-full" style={{ color: 'var(--out)', borderColor: 'var(--out)', fontSize: 15 }} onClick={() => setCancel(true)}><Ic n="x" />বাতিল করে নতুন মেমো</button>}
        {can('cancel') && s.kind === 'sale' && !s.cancelled && !canCancel && <div className="tiny muted">এই মেমোতে ফেরত/বদল হয়েছে, তাই বাতিল করা যাবে না — দরকার হলে আবার ফেরত নিন।</div>}
      </div>
      {cancel && <Sheet title={'মেমো ' + dn(no) + ' বাতিল?'} onClose={() => setCancel(false)}>
        <div className="stack">
          <div className="small muted">মেমো মোছা হবে না — “বাতিল” লেখা থাকবে। মাল স্টকে ফিরবে, বাকি আর টাকার হিসাব থেকে বাদ যাবে। তারপর একই মাল নিয়ে নতুন মেমো খুলবে, ঠিক করে নিন।</div>
          <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="কেন বাতিল? (দরকারি) যেমন: ভুল দাম" aria-label="বাতিলের কারণ" />
          <button className="btn btn-danger btn-full" onClick={doCancel}>বাতিল করে নতুন মেমো খুলুন</button>
        </div>
      </Sheet>}
    </>
  );
}

// "মেমো 1020" / "GRN ২০৫" → { memo } / { grn }
function refOf(ref) {
  const m = /(মেমো|GRN)\s*([0-9০-৯]+)/.exec(ref || ''); if (!m) return null;
  const n = Number(en(m[2])); return m[1] === 'GRN' ? { grn: n } : { memo: n };
}
/* ================= STOCK & PRODUCT ================= */
function Stock({ tab: initTab }) {
  const { db, go, owner, can } = useApp();
  const [tab, setTab] = useState(initTab || 'all'); const [q, setQ] = useState(''); const [cat, setCat] = useState('');
  const [cp, setCp] = useState(false); const [labels, setLabels] = useState(false); const [scan, setScan] = useState(false);
  const tabs = [['all', 'সব'], ['low', 'কম স্টক'], ...(featureOn('production') ? [['own', 'নিজস্ব'], ['part', 'যন্ত্রাংশ']] : []), ...(featureOn('returns') ? [['bad', 'নষ্ট/মেরামতি']] : [])];
  const list = db.products.filter((p) => {
    if (!matchProduct(p, q) || !inCat(db, p, cat)) return false;
    if (tab === 'low') return p.stock <= p.lowAt;
    if (tab === 'own') return p.type === 'assembled';
    if (tab === 'part') return p.type === 'part';
    if (tab === 'bad') return p.damaged > 0 || p.repaired > 0;
    return true;
  });
  const [shown, sentinel, more] = usePaged('stock:' + tab + cat + q, list.length);
  return (
    <>
      <Header title="মাল ও স্টক" sub={bn(db.products.length) + 'টি মাল'} noBack right={owner && <button className="mini" onClick={() => go('productForm')}><Ic n="plus" s={18} />নতুন মাল</button>} />
      <div className="pad stack">
        <SearchBox value={q} onChange={setQ} placeholder="নাম, লোকাল নাম বা SKU" onEnter={(v) => { const r = byBarcode(db, v); if (r) go('product', { pid: r.p.id }); }} scan={() => setScan(true)} />
        <div className="chips">{tabs.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        <button className="card li" style={{ padding: '10px 14px' }} onClick={() => setCp(true)}><Circle n="box" size={34} /><span style={{ flex: 1 }} className="small">ক্যাটাগরি: <b>{cat ? catPath(db, cat) : 'সব'}</b></span>{cat ? <span className="mini" onClick={(e) => { e.stopPropagation(); setCat(''); }}>সরান</span> : <Ic n="next" s={18} />}</button>
        {owner && <div className={db.settings.barcode.on ? 'grid3' : 'grid2'}>
          <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => go('purchase')}><Ic n="truck" />মাল কেনা</button>
          {can('make') && <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => go('assembly')}><Ic n="build" />মাল তৈরি</button>}
          {db.settings.barcode.on && <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => setLabels(true)}><Ic n="print" />লেবেল</button>}
        </div>}
        <div className="card list">
          {list.length === 0 && <div className="empty">এখানে কোনো মাল নেই</div>}
          {list.slice(0, shown).map((p) => (
            <button key={p.id} className="li" onClick={() => go('product', { pid: p.id })}>
              <span className="ph" style={{ width: 46, height: 46 }}><PIc p={p} s={24} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="b" style={{ display: 'block' }}>{p.name}</span>
                <span className="tiny muted">{catPath(db, p.catId) || 'ক্যাটাগরি নেই'}{p.type !== 'part' && ' · কমপক্ষে ' + tk(p.min)}{can('cost') && ' · কেনা ' + tk(p.cost)}</span>
                {(p.damaged > 0 || p.repaired > 0 || p.hasVar) && <span style={{ display: 'flex', gap: 4, marginTop: 3 }}>{p.hasVar && <span className="tag g">{bn(p.variants.length)}টি ধরন</span>}{p.damaged > 0 && <span className="tag r">নষ্ট {bn(p.damaged)}</span>}{p.repaired > 0 && <span className="tag n">মেরামতি {bn(p.repaired)}</span>}</span>}
              </span>
              <span style={{ textAlign: 'right' }}><span className={'num' + (p.stock <= p.lowAt ? ' out' : '')} style={{ fontSize: 22, display: 'block' }}>{bn(p.stock)}</span>{p.stock <= p.lowAt && <span className="tag">কম</span>}</span>
            </button>
          ))}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
      {cp && <CategoryPicker allowAny onClose={() => setCp(false)} onPick={(k) => { setCat(k ? k.id : ''); setCp(false); }} />}
      {labels && <BulkLabels onClose={() => setLabels(false)} />}
      {scan && <ScanSheet onClose={() => setScan(false)} onFound={(r) => { setScan(false); go('product', { pid: r.p.id }); }} />}
    </>
  );
}
function BulkLabels({ onClose }) {
  const [pick, setPick] = useState(true); const [items, setItems] = useState([]);
  if (pick) return <ProductPicker title="কোন মালের লেবেল?" filter={() => true} onClose={() => (items.length ? setPick(false) : onClose())} onPick={(p) => { setItems((x) => [...x.filter((y) => y.p.id !== p.id), ...p.variants.map((v) => ({ p, v, qty: Math.max(1, v.stock) }))]); setPick(false); }} />;
  return (
    <>
      <LabelSheet key={items.length} items={items} onClose={onClose} />
      <div className="bar" style={{ zIndex: 60 }}><button className="btn btn-sec btn-full" onClick={() => setPick(true)}><Ic n="plus" />আরো মাল যোগ করুন</button></div>
    </>
  );
}

function ProductDetail({ pid }) {
  const { db, update, go, owner, say, can, user } = useApp();
  const p = pById(db, pid);
  const [sheet, setSheet] = useState(null);
  const [ws, setWs] = useState(p ? p.ws : 0); const [mn, setMn] = useState(p ? p.min : 0);
  const [dq, setDq] = useState(1); const [why, setWhy] = useState('ভেঙে গেছে'); const [dv, setDv] = useState(p ? p.variants[0].id : null);
  const [f, setF] = useState('all'); const [month, setMonth] = useState('');
  const all = p ? productMoves(db, pid) : [];
  const moves = all.filter((m) => (f === 'all' || m.group === f) && (!month || m.date.startsWith(month)));
  const [shown, sentinel, more] = usePaged('mv:' + pid + f + month, moves.length);
  if (!p) return <><Header title="মাল" /><div className="empty">মাল পাওয়া যায়নি</div></>;
  const sold = soldQty(db, pid); const rep = replacedQty(db, pid);
  const rate = sold ? Math.round((rep / sold) * 1000) / 10 : 0;
  const bc = db.settings.barcode.on;
  const savePrice = () => {
    qPrice(p, ws, mn);
    update((d) => { const x = pById(d, pid);
      if (x.ws !== ws) { d.priceLog.push({ date: today(), pid, field: 'ws', from: x.ws, to: ws, by: user, logged: true }); logTo(x, 'পাইকারি দাম ' + tk(x.ws) + ' › ' + tk(ws)); }
      if (x.min !== mn) { d.priceLog.push({ date: today(), pid, field: 'min', from: x.min, to: mn, by: user, logged: true }); logTo(x, 'কমপক্ষে দাম ' + tk(x.min) + ' › ' + tk(mn)); }
      x.ws = ws; x.min = mn; });
    setSheet(null); say('নতুন দাম রাখা হলো। কেনা দাম একই থাকলো।');
  };
  const dvStock = vOf(p, dv).stock;
  const markDamaged = () => {
    if (dq > dvStock) { say('স্টকে এত নেই'); return; }
    if (SERVER) enqueue({ path: '/stock/damaged', uses: [pid], label: 'নষ্ট মাল · ' + p.name + ' · ' + bn(dq) + 'টি', body: { id: uuid(), product_id: pid, variant_id: dv, qty: dq, reason: why, business_date: today() } });
    update((d) => { stockOut(d, pid, dv, dq, 'damage', why); pById(d, pid).damaged += dq; addDamVar(pById(d, pid), dv, dq); mv(d, pid, 'damage', dq, 'damaged', why); logTo(pById(d, pid), bn(dq) + 'টি নষ্ট লেখা হলো (' + why + ')'); });
    setSheet(null); say(bn(dq) + 'টি নষ্ট মালে গেল (' + why + ')');
  };
  const resolve = (how) => { const dvar = damVar(p); const rpid = uid();
    if (SERVER) enqueue({ path: '/stock/damaged/resolve', uses: [pid], label: 'নষ্ট মাল · ' + p.name + ' · ' + ({ back: 'সাপ্লায়ার বদলে দিল', loss: 'লস', repair: 'মেরামতে' })[how],
      body: { id: uuid(), product_id: pid, variant_id: dvar, qty: 1, action: { back: 'supplier_replaced', loss: 'loss', repair: 'repair' }[how], ...(how === 'repair' ? { repair_ids: [rpid] } : {}), business_date: today() } });
    update((d) => {
    const x = pById(d, pid); x.damaged -= 1; addDamVar(x, dvar, -1); mv(d, pid, how === 'back' ? 'supback' : how === 'loss' ? 'loss' : 'tofix', -1, 'damaged');
    logTo(x, how === 'back' ? '১টি নষ্ট মাল সাপ্লায়ার বদলে দিল' : how === 'loss' ? '১টি নষ্ট মাল লস ধরা হলো' : '১টি নষ্ট মাল মেরামতে পাঠানো হলো');
    if (how === 'back') stockIn(d, pid, null, 1, x.cost, 'supback', 'সাপ্লায়ার');
    if (how === 'loss') d.losses.push({ id: uid(), date: today(), pid, qty: 1, amount: x.cost, reason: 'নষ্ট — লস' });
    if (how === 'repair') { d.repairs.push({ id: rpid, pid, date: today(), saleNo: null, status: 'queue', cost: 0, note: 'নষ্ট মাল থেকে' }); mv(d, pid, 'tofix', 1, 'repair'); }
  }); };
  const Stat = ({ v, t, cls }) => <div className="card" style={{ padding: '10px 8px', textAlign: 'center' }}><div className={'num ' + (cls || '')} style={{ fontSize: 24 }}>{v}</div><div className="tiny muted">{t}</div></div>;
  const openRef = (ref) => { const r = refOf(ref); if (!r) return; if (r.memo && saleByNo(db, r.memo)) go('bill', { no: r.memo }); if (r.grn && can('grn')) go('grn', { no: r.grn }); };
  const BUCKET = { repaired: 'মেরামতি স্টক', damaged: 'নষ্ট মাল', repair: 'মেরামতের লাইন', transit: 'পথে', maker: 'কারিগরের হাতে' };
  return (
    <>
      <Header title={p.name} sub={catPath(db, p.catId) || (p.type === 'part' ? 'যন্ত্রাংশ' : 'ক্যাটাগরি নেই')}
        right={owner && <button className="iconbtn" onClick={() => go('productForm', { pid })} aria-label="মাল বদলান"><Ic n="edit" /></button>} />
      <div className="pad stack">
        <div className="grid3">
          <Stat v={bn(p.stock)} t="ভালো স্টক" cls={p.stock <= p.lowAt ? 'out' : ''} />
          {featureOn('delivery') && <Stat v={bn(p.transit || 0)} t="পথে (ডেলিভারি)" />}
          {featureOn('returns') && <Stat v={bn(p.damaged)} t="নষ্ট" cls={p.damaged ? 'out' : ''} />}
        </div>
        {p.tags.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}><span className="tiny muted" style={{ alignSelf: 'center' }}>লোকাল নাম:</span>{p.tags.map((t) => <span key={t} className="tag g">{t}</span>)}</div>}
        {p.type !== 'part' && <div className="grid3">
          {can('cost') && <div className="card" style={{ padding: 10 }}><div className="tiny muted">কেনা (গড়)</div><div className="num" style={{ fontSize: 19 }}>{tk(p.cost)}</div></div>}
          <div className="card" style={{ padding: 10 }}><div className="tiny muted">পাইকারি</div><div className="num" style={{ fontSize: 19 }}>{tk(p.ws)}</div></div>
          <div className="card" style={{ padding: 10, background: 'var(--brand-soft)', borderColor: 'transparent' }}><div className="tiny in">কমপক্ষে</div><div className="num in" style={{ fontSize: 19 }}>{tk(p.min)}</div></div>
        </div>}
        {can('cost') && <div className="card cardpad row small"><span className="muted">শেষ কেনা দাম (আজ আবার কিনতে লাগবে)</span><b>{tk(p.lastCost)}</b></div>}
        {p.type === 'part' && can('cost') && <div className="card cardpad row small"><span className="muted">কেনা দাম (গড়)</span><b>{tk(p.cost)}</b></div>}
        {p.type !== 'part' && featureOn('returns') && <div className="card cardpad">
          <div className="row"><span className="b">ওয়ারেন্টি: {wText(p.warranty)}</span>{rate >= 5 && <span className="tag r">বেশি বদল</span>}</div>
          <div className="row small" style={{ marginTop: 6 }}><span>বিক্রি <b>{bn(sold)}</b></span><span>বদল <b>{bn(rep)}</b></span><span>হার <b className={rate >= 5 ? 'out' : ''}>{bn(rate)}%</b></span></div>
          {p.serial && <div className="tiny muted" style={{ marginTop: 4 }}>সিরিয়াল রাখা হয়</div>}
        </div>}
        <div className="card list">
          {p.variants.map((v) => (
            <div key={v.id} style={{ padding: '10px 14px' }}>
              <div className="row"><span className="b">{p.hasVar ? v.name || 'সাধারণ' : 'কোড'}</span>{p.hasVar && <span className="small">স্টক <b>{bn(v.stock)}</b></span>}</div>
              <div className="row tiny muted" style={{ marginTop: 2 }}><span>SKU: {v.sku}</span>{bc && <span>বারকোড: {v.barcode || '—'}</span>}</div>
              {bc && v.barcode && <div style={{ marginTop: 6, background: '#FFFFFF', borderRadius: 8, padding: 4, width: 'fit-content' }}><Barcode code={v.barcode} h={34} /></div>}
            </div>
          ))}
        </div>
        {owner && <div className="grid2">
          {p.type !== 'part' && <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => setSheet('price')}><Ic n="tag" />দাম বদল</button>}
          {featureOn('returns') && <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => setSheet('dmg')}><Ic n="warn" />নষ্ট লিখুন</button>}
          {p.type === 'assembled' && featureOn('production') ? <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => go('jobNew', { pid })}><Ic n="build" />আরো তৈরি</button>
            : <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => go('purchase', { pid })}><Ic n="truck" />মাল কেনা</button>}
          {bc && <button className="btn btn-sec" style={{ minHeight: 46, fontSize: 15 }} onClick={() => setSheet('labels')}><Ic n="print" />লেবেল প্রিন্ট</button>}
        </div>}
        {owner && featureOn('returns') && p.damaged > 0 && <div className="card cardpad stack" style={{ gap: 8 }}>
          <div className="b">নষ্ট {bn(p.damaged)}টি — কী করবেন?</div>
          {p.type === 'assembled'
            ? <button className="mini soft" onClick={() => { resolve('repair'); say('১টি মেরামতে পাঠানো হলো'); }}>১টি মেরামতে পাঠান</button>
            : <div className="grid2"><button className="mini soft" onClick={() => { resolve('back'); say('সাপ্লায়ার বদলে দিল — স্টকে ফিরলো'); }}>সাপ্লায়ার বদলে দিল</button><button className="mini danger" onClick={() => { resolve('loss'); say('১টি লস হিসেবে লেখা হলো'); }}>লস ধরুন</button></div>}
          {p.type !== 'assembled' && supRetOn() && <button className="mini soft" onClick={() => go('supRet', { pid })}>সাপ্লায়ারকে ফেরত (টাকা ফেরত / পাওনা কাটা)</button>}
        </div>}
        {p.type === 'assembled' && <div className="card cardpad">
          <div className="b" style={{ marginBottom: 6 }}>১টি বানাতে লাগে</div>
          {p.bom.map((b) => { const part = pById(db, b.pid); return <div key={b.pid} className="row small" style={{ padding: '3px 0' }}><span>{part.name} × {bn(b.qty)}</span><span className="muted">স্টক {bn(part.stock)}{can('cost') && ' · ' + tk(r2(part.cost * b.qty))}</span></div>; })}
        </div>}
        <div className="sec">মালের হিসাব (কোথা থেকে এলো, কোথায় গেল)</div>
        <div className="chips">{[['all', 'সব'], ['in', 'এলো'], ['out', 'গেলো'], ...(featureOn('returns') ? [['bad', 'নষ্ট/মেরামত']] : [])].map(([k, t]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{t}</button>)}</div>
        <MonthFilter rows={all} value={month} onChange={setMonth} />
        <div className="card" style={{ overflow: 'visible' }}>
          {!moves.length && <div className="empty">কিছু নেই</div>}
          {groupByMonth(moves.slice(0, shown)).map((g) => (
            <div key={g.ym}>
              <div className="mhead">{g.label}</div>
              {g.rows.map((m) => (
                <div key={m.id} className="row" onClick={() => openRef(m.ref)} style={{ padding: '10px 14px', alignItems: 'flex-start', borderTop: '1px solid var(--line)', cursor: refOf(m.ref) ? 'pointer' : 'default' }}>
                  <Circle n={m.group === 'in' ? 'in' : m.group === 'out' ? 'out' : 'warn'} size={34} tone={m.group === 'in' ? 'brand' : m.group === 'out' ? 'red' : 'warn'} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="b small">{m.label}{m.bucket !== 'good' && <span className="tag n" style={{ marginLeft: 6 }}>{BUCKET[m.bucket]}</span>}</div>
                    <div className="tiny muted">{dm(m.date)}{m.at ? ' ' + bn(m.at.slice(11)) : ''}{m.by ? ' · ' + m.by : ''}{m.ref ? ' · ' + bn(m.ref) : ''}{p.hasVar && m.vid ? ' · ' + (vOf(p, m.vid).name || 'সাধারণ') : ''}{can('cost') && m.cost ? ' · ' + tk(m.cost) + '/টি' : ''}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className={'b ' + (m.qty > 0 ? 'in' : 'out')}>{m.qty > 0 ? '+' : '−'}{bn(Math.abs(m.qty))}</div>
                    {m.bal !== null && <div className="tiny muted">স্টক {bn(m.bal)}</div>}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <PageFoot shown={shown} total={moves.length} sentinel={sentinel} more={more} />
        {owner && <History src={{ k: 'product', id: pid }} title="মালের তথ্যে কে কী করলো" />}
      </div>
      {sheet === 'price' && <Sheet title="বাজারে দাম বদলেছে?" onClose={() => setSheet(null)}>
        <div className="stack">
          <div className="small muted">শুধু বেচার দাম বদলাবে। যে দামে কিনেছেন ({tk(p.cost)}) সেটা একই থাকবে, তাই লাভের হিসাব ঠিক থাকবে।</div>
          <div className="grid2"><AmountField places={4} label="পাইকারি দাম" value={ws} onChange={setWs} /><AmountField places={4} label="কমপক্ষে খুচরা" value={mn} onChange={setMn} /></div>
          <LossWarn cost={p.cost} ws={ws} min={mn} />
          <button className="btn btn-pri btn-full" onClick={savePrice}>নতুন দাম রাখুন</button>
        </div>
      </Sheet>}
      {sheet === 'dmg' && <Sheet title="নষ্ট মাল লিখুন" onClose={() => setSheet(null)}>
        <div className="stack">
          {p.hasVar && <div className="chips">{p.variants.map((v) => <button key={v.id} className={dv === v.id ? 'on' : ''} onClick={() => setDv(v.id)}>{v.name || 'সাধারণ'} ({bn(v.stock)})</button>)}</div>}
          <div className="row"><span className="b">কয়টি নষ্ট?</span><Stepper value={dq} onChange={setDq} min={1} max={Math.max(1, dvStock)} /></div>
          <div className="chips" style={{ flexWrap: 'wrap' }}>{['ভেঙে গেছে', 'চলছে না', 'হারিয়ে গেছে', 'অন্য'].map((w) => <button key={w} className={why === w ? 'on' : ''} onClick={() => setWhy(w)}>{w}</button>)}</div>
          <button className="btn btn-danger btn-full" onClick={markDamaged}>নষ্ট হিসেবে রাখুন</button>
        </div>
      </Sheet>}
      {sheet === 'labels' && <LabelSheet items={p.variants.map((v) => ({ p, v, qty: Math.max(1, v.stock) }))} onClose={() => setSheet(null)} />}
    </>
  );
}

function ProductForm({ pid }) {
  const { db, update, back, say, online } = useApp();
  const ex = pid ? pById(db, pid) : null;
  const [f, setF] = useState(() => (ex ? clone(ex) : { id: null, name: '', catId: null, type: 'trade', cost: 0, ws: 0, min: 0, lowAt: 5, warranty: null, icon: 'box', serial: false, bom: [], tags: [], hasVar: false, variants: [] }));
  const [rows, setRows] = useState(() => (ex ? ex.variants.map((v) => ({ id: v.id, name: v.name, sku: v.sku, stock: v.stock, open: 0 })) : [{ id: null, name: '', sku: '', stock: 0, open: 0 }]));
  const [cp, setCp] = useState(false); const [more, setMore] = useState(!!ex); const [partPick, setPartPick] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const bomCost = r2(f.bom.reduce((a, b) => a + (pById(db, b.pid) || { cost: 0 }).cost * b.qty, 0));
  const setBom = (partId, qty) => setF((x) => { const has = x.bom.some((b) => b.pid === partId); const bom = qty <= 0 ? x.bom.filter((b) => b.pid !== partId) : has ? x.bom.map((b) => (b.pid === partId ? { ...b, qty } : b)) : [...x.bom, { pid: partId, qty }]; return { ...x, bom }; });
  const setRow = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const [askLoss, setAskLoss] = useState(false); const fileRef = useRef(null);
  const save = (lossOk) => {
    if (!f.name.trim()) { say('মালের নাম দিন'); return; }
    if (f.type === 'assembled' && !f.bom.length) { say('কোন কোন যন্ত্রাংশ লাগে বাছুন'); return; }
    if (f.hasVar && rows.some((r) => !r.name.trim())) { say('প্রতিটি ধরনের নাম দিন (যেমন: কালো, নীল)'); return; }
    if (lossOk !== true && lossOk !== 'deleted' && f.type !== 'part' && f.type !== 'assembled' && (f.ws < f.cost || f.min < f.cost)) { setAskLoss(true); return; }
    // server mode: a removed variant is deleted on the server first (online only, decision 18)
    const left = ex ? ex.variants.filter((v) => rows.some((r) => r.id === v.id) || v.stock > 0) : [];
    const gone = ex ? ex.variants.filter((v) => !(f.hasVar ? left : left.slice(0, 1)).includes(v)) : [];
    if (SERVER && gone.length && lossOk !== 'deleted') {
      online(async () => { for (const v of gone) await api('/products/' + ex.id + '/variants/' + v.id, { method: 'DELETE' }); }, () => save('deleted'));
      return;
    }
    const qk = uuid(); const nid = uid('p');
    update((d) => {
      const top = f.catId ? kById(d, catTop(d, f.catId)) : null;
      const base = { ...f, name: f.name.trim(), icon: (top && ICON_FOR_TOP[top.name]) || (ex ? ex.icon : 'box'), cost: f.type === 'assembled' && !ex ? bomCost : f.cost };
      if (ex) {
        const x = pById(d, ex.id);
        const ch = [];
        if (x.name !== base.name) ch.push('নাম');
        if (x.catId !== base.catId) ch.push('ক্যাটাগরি');
        if (x.ws !== base.ws || x.min !== base.min || (x.type !== 'assembled' && x.cost !== base.cost)) ch.push('দাম');
        if (JSON.stringify(x.tags) !== JSON.stringify(base.tags)) ch.push('লোকাল নাম');
        if (JSON.stringify(x.warranty) !== JSON.stringify(base.warranty)) ch.push('ওয়ারেন্টি');
        if (x.lowAt !== base.lowAt) ch.push('কম স্টকের সীমা');
        if (x.hasVar !== base.hasVar || rows.some((r) => !r.id || vOf(x, r.id).name !== r.name.trim())) ch.push('ধরন');
        if (JSON.stringify(x.bom) !== JSON.stringify(base.bom)) ch.push('যন্ত্রাংশ');
        if ((x.photo || null) !== (base.photo || null)) ch.push('ছবি');
        if (ch.length) logTo(x, 'বদলালেন: ' + ch.join(', '));
        Object.assign(x, { name: base.name, catId: base.catId, type: base.type, ws: base.ws, min: base.min, lowAt: base.lowAt, warranty: base.warranty, serial: base.serial, bom: base.bom, tags: base.tags, hasVar: base.hasVar, icon: base.icon, photo: base.photo || null });
        if (x.type !== 'assembled') x.cost = base.cost;
        const added = [];
        rows.forEach((r) => { if (r.id) { vOf(x, r.id).name = r.name.trim(); } else { const v = newVariant(d, r.name.trim()); x.variants.push(v); added.push({ ...v, open: r.open }); if (r.open > 0) stockIn(d, x.id, v.id, r.open, x.cost, 'opening', ''); } });
        const keep = new Set(rows.filter((r) => r.id).map((r) => r.id));
        x.variants = x.variants.filter((v) => keep.has(v.id) || !ex.variants.some((o) => o.id === v.id) || v.stock > 0);
        if (!x.hasVar) { x.variants = x.variants.slice(0, 1); x.variants[0].name = ''; }
        qProduct(qk, ex, x, added.filter((a) => x.variants.some((v) => v.id === a.id)));
      } else {
        const id = nid;
        const p = { ...base, id, lastCost: base.cost, stock: 0, damaged: 0, repaired: 0, batches: [], variants: [], log: [] };
        d.products.push(p); logTo(p, 'নতুন মাল তৈরি হলো');
        const added = [];
        (f.hasVar ? rows : rows.slice(0, 1)).forEach((r) => { const v = newVariant(d, f.hasVar ? r.name.trim() : ''); p.variants.push(v); added.push({ ...v, open: r.open }); if (r.open > 0) stockIn(d, id, v.id, r.open, p.cost, 'opening', ''); });
        qProduct(qk, null, p, added);
      }
      if (f.catId) d.recentCats = [f.catId, ...(d.recentCats || []).filter((x) => x !== f.catId)].slice(0, 6);
    });
    say(ex ? 'মাল বদলানো হলো' : 'নতুন মাল রাখা হলো'); back();
  };
  const canVar = f.type === 'trade';
  return (
    <>
      <Header title={ex ? 'মাল বদলান' : 'নতুন মাল'} right={<span className="own">মালিক</span>} />
      <div className="pad stack">
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="ph" style={{ width: 96, height: 96, border: '1.5px dashed var(--brand)', flexDirection: 'column', gap: 4, fontWeight: 600, fontSize: 13 }} onClick={() => fileRef.current && fileRef.current.click()}>{f.photo ? <img src={f.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : <><Ic n="cam" s={30} />ছবি তুলুন</>}</button>
          <div className="lbl" style={{ flex: 1 }}>মালের নাম (দরকারি)
            <span style={{ display: 'flex', gap: 6 }}><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} />
              <button className="btn btn-pri" style={{ width: 52, minHeight: 52, padding: 0 }} aria-label="মুখে বলুন" onClick={() => listen((t) => set('name', t), say)}><Ic n="mic" /></button></span>
          </div>
        </div>
        {featureOn('production') && <div className="seg">{[['trade', 'কিনে বেচি'], ['assembled', 'নিজে বানাই'], ['part', 'যন্ত্রাংশ']].map(([k, t]) => <button key={k} className={f.type === k ? 'on' : ''} onClick={() => setF((x) => ({ ...x, type: k, hasVar: k === 'trade' ? x.hasVar : false }))}>{t}</button>)}</div>}
        <button className="card li" onClick={() => setCp(true)}><Circle n="box" size={38} /><span style={{ flex: 1 }}><span className="tiny muted" style={{ display: 'block' }}>ক্যাটাগরি</span><span className="b">{f.catId ? catPath(db, f.catId) : 'বাছুন বা নতুন তৈরি করুন'}</span></span><Ic n="next" s={18} /></button>
        {f.type === 'assembled' && <div className="card cardpad stack" style={{ gap: 8 }}>
          <div className="b">১টি বানাতে কী কী লাগে?</div>
          {!f.bom.length && <div className="small muted">এখনো কোনো যন্ত্রাংশ বাছা হয়নি</div>}
          {f.bom.map((b) => { const pt = pById(db, b.pid); if (!pt) return null; return (
            <div key={b.pid} className="row" style={{ gap: 8 }}>
              <span style={{ flex: 1, minWidth: 0 }}><span className="small b" style={{ display: 'block' }}>{pt.name}</span><span className="tiny muted">{tk(pt.cost)} × {bn(b.qty)} = {tk(r2(pt.cost * b.qty))} · স্টক {bn(pt.stock)}</span></span>
              <Stepper value={b.qty} onChange={(v) => setBom(b.pid, Math.max(1, v))} min={1} max={99} />
              <button className="iconbtn" style={{ width: 36, height: 36, color: 'var(--out)' }} onClick={() => setBom(b.pid, 0)} aria-label={pt.name + ' বাদ দিন'}><Ic n="x" s={18} /></button>
            </div>); })}
          <button className="btn btn-soft btn-full" style={{ fontSize: 15, minHeight: 46 }} onClick={() => setPartPick(true)}><Ic n="plus" />যন্ত্রাংশ যোগ করুন</button>
          <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><span className="b">যন্ত্রাংশের খরচ</span><span className="num" style={{ fontSize: 20 }}>{tk(bomCost)}</span></div>
        </div>}
        <div className="grid3" style={{ alignItems: 'end' }}>
          {f.type !== 'assembled' && <AmountField places={4} compact label="কেনা দাম" value={f.cost} onChange={(v) => set('cost', v)} />}
          {f.type !== 'part' && <AmountField places={4} compact label="পাইকারি" value={f.ws} onChange={(v) => set('ws', v)} />}
          {f.type !== 'part' && <AmountField places={4} compact label="কমপক্ষে" value={f.min} onChange={(v) => set('min', v)} />}
        </div>
        {!ex && !f.hasVar && <div className="card row" style={{ padding: '10px 14px' }}><span>এখন স্টকে কয়টি?<br /><span className="tiny muted">শুরুর স্টক হিসেবে লেখা হবে</span></span><span style={{ width: 120 }}><AmountField compact value={rows[0].open} prefix="" decimal={false} onChange={(v) => setRow(0, { open: v })} title="এখন স্টক" /></span></div>}
        {!more && <button className="btn btn-soft btn-full" style={{ fontSize: 15 }} onClick={() => setMore(true)}><Ic n="plus" />{'আরো তথ্য (লোকাল নাম, ' + (featureOn('returns') ? 'ওয়ারেন্টি, ' : '') + 'রঙ/সাইজ)'}</button>}
        {more && <>
          <div className="card cardpad stack" style={{ gap: 8 }}><div className="b">লোকাল নাম / ট্যাগ</div><div className="tiny muted">দোকানে যে নামে ডাকে, খুঁজলে এই নামেও পাওয়া যাবে।</div><TagInput value={f.tags} onChange={(v) => set('tags', v)} /></div>
          {f.type !== 'part' && featureOn('returns') && <div className="card cardpad stack" style={{ gap: 8 }}><div className="b">ওয়ারেন্টি</div><WarrantyPicker value={f.warranty} onChange={(v) => set('warranty', v)} /></div>}
          <div className="card list">
            <div className="row" style={{ padding: '10px 14px' }}><span>কম হলে জানাবে<br /><span className="tiny muted">স্টক এর নিচে নামলে</span></span><Stepper value={f.lowAt} onChange={(v) => set('lowAt', v)} /></div>
            {f.type !== 'part' && <label className="row" style={{ padding: '12px 14px' }}><span>সিরিয়াল / IMEI রাখবো?</span><input type="checkbox" checked={f.serial} onChange={(e) => set('serial', e.target.checked)} style={{ width: 24, height: 24, accentColor: 'var(--brand)' }} /></label>}
            {canVar && <label className="row" style={{ padding: '12px 14px' }}><span>রঙ / সাইজ আছে?<br /><span className="tiny muted">একই মালের কয়েকটা ধরন হলে চালু করুন</span></span><input type="checkbox" checked={f.hasVar} disabled={ex && ex.hasVar && rows.length > 1} onChange={(e) => set('hasVar', e.target.checked)} style={{ width: 24, height: 24, accentColor: 'var(--brand)' }} /></label>}
          </div>
          {canVar && f.hasVar && <div className="card cardpad stack" style={{ gap: 8 }}>
            <div className="b">ধরনগুলো</div>
            {rows.map((r, i) => (
              <div key={i} className="row" style={{ gap: 8 }}>
                <input className="input" style={{ flex: 1 }} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder={'যেমন: ' + ['কালো', 'নীল', 'লাল'][i % 3]} aria-label="ধরনের নাম" />
                {r.id ? <span className="tiny muted" style={{ width: 70, textAlign: 'right' }}>স্টক {bn(r.stock)}</span>
                  : <span style={{ width: 90 }}><AmountField compact value={r.open} prefix="" decimal={false} onChange={(v) => setRow(i, { open: v })} title="শুরুর স্টক" /></span>}
                {(!r.id || r.stock === 0) && rows.length > 1 && <button className="iconbtn" style={{ color: 'var(--out)' }} onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="বাদ দিন"><Ic n="trash" s={20} /></button>}
              </div>
            ))}
            <button className="mini soft" onClick={() => setRows([...rows, { id: null, name: '', sku: '', stock: 0, open: 0 }])}><Ic n="plus" s={16} />আরেকটি ধরন</button>
            <div className="tiny muted">প্রতিটি ধরনের আলাদা স্টক, SKU আর বারকোড থাকবে।</div>
          </div>}
        </>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-pri btn-full" onClick={() => save()}>মাল রাখুন</button></div>
      {cp && <CategoryPicker onClose={() => setCp(false)} onPick={(k) => { set('catId', k ? k.id : null); setCp(false); }} />}
      {partPick && <ProductPicker title="কোন যন্ত্রাংশ লাগে?" filter={(x) => x.type === 'part' && x.id !== f.id && !f.bom.some((b) => b.pid === x.id)} onClose={() => setPartPick(false)} onPick={(x) => { setBom(x.id, 1); setPartPick(false); }} />}
      {askLoss && <Sheet title="এই দামে বেচলে লস হবে" onClose={() => setAskLoss(false)}>
        <div className="stack">
          <LossWarn cost={f.cost} ws={f.ws} min={f.min} />
          <div className="small muted">ভুল করে লেখা হলে ঠিক করুন। জেনে-বুঝে কম দাম রাখলে (যেমন পুরনো মাল ছাড়তে) রাখতে পারেন।</div>
          <div className="grid2"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setAskLoss(false)}>দাম ঠিক করি</button><button className="btn btn-pri" onClick={() => { setAskLoss(false); save(true); }}>তবুও রাখুন</button></div>
        </div>
      </Sheet>}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && readPhoto(e.target.files[0], (u) => set('photo', u))} /> {/* last: tests count the form inputs in order */}
    </>
  );
}

/* ================= SUPPLIERS ================= */
function SupplierForm({ init, onClose, onSave }) {
  const { say } = useApp();
  const [f, setF] = useState({ address: '', ...(init || { name: '', phone: '', openingDue: 0 }) });
  return (
    <Sheet title={init ? 'সাপ্লায়ার বদলান' : 'নতুন সাপ্লায়ার'} onClose={onClose}>
      <div className="stack">
        <label className="lbl">নাম (দরকারি)<input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="lbl">মোবাইল<input className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label className="lbl">ঠিকানা (ঐচ্ছিক)<input className="input" value={f.address || ''} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="যেমন: পাটুয়াটুলী, ঢাকা" /></label>
        {!init && <AmountField label="আগের পাওনা (না থাকলে ০)" value={f.openingDue} onChange={(v) => setF({ ...f, openingDue: v })} />}
        <button className="btn btn-pri btn-full" onClick={() => { if (!f.name.trim()) { say('নাম দিন'); return; } onSave({ ...f, name: f.name.trim() }); }}>রাখুন</button>
      </div>
    </Sheet>
  );
}
function SupplierPicker({ onPick, onClose }) {
  const { db, update, say } = useApp();
  const [q, setQ] = useState(''); const [add, setAdd] = useState(false);
  const recent = db.recentSuppliers.map((id) => sById(db, id)).filter(Boolean).slice(0, 3);
  const list = db.suppliers.filter((s) => !q || s.name.includes(q.trim()) || s.phone.includes(q.trim()));
  const [shown, sentinel, more] = usePaged('sp:' + q, list.length);
  const Row = ({ s }) => <button className="li" onClick={() => onPick(s)}><span className="ava">{s.name.slice(0, 2)}</span><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{s.name}</span><span className="tiny muted">{bn(s.phone)}</span></span><span className="small out">{supplierDue(db, s.id) ? tk(supplierDue(db, s.id)) : ''}</span></button>;
  if (add) return <SupplierForm onClose={() => setAdd(false)} onSave={(f) => { const id = uid('s'); update((d) => { const x = { id, ...f, log: [] }; logTo(x, 'নতুন সাপ্লায়ার যোগ হলো'); d.suppliers.push(x); qSupplier(id, null, x); }); say(f.name + ' যোগ হলো'); onPick({ id, ...f }); }} />;
  return (
    <Sheet title="সাপ্লায়ার বাছুন" onClose={onClose}>
      <div className="stack">
        <SearchBox value={q} onChange={setQ} placeholder="নাম বা মোবাইল" />
        <div className="card list" style={{ maxHeight: '46vh', overflow: 'auto' }}>
          {!q && recent.length > 0 && <><div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সম্প্রতি</div>{recent.map((s) => <Row key={'r' + s.id} s={s} />)}<div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সব সাপ্লায়ার ({bn(db.suppliers.length)})</div></>}
          {list.slice(0, shown).map((s) => <Row key={s.id} s={s} />)}{!list.length && <div className="empty">পাওয়া যায়নি</div>}
          <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
        </div>
        <button className="btn btn-sec btn-full" onClick={() => setAdd(true)}><Ic n="plus" />নতুন সাপ্লায়ার</button>
      </div>
    </Sheet>
  );
}
function Suppliers({ filter: initF }) {
  const { db, go, update, say } = useApp();
  const [q, setQ] = useState(''); const [f, setF] = useState(initF || 'all'); const [add, setAdd] = useState(false);
  const rows = db.suppliers.map((s) => ({ s, due: supplierDue(db, s.id) }))
    .filter((x) => (f === 'all' || x.due > 0) && (!q || x.s.name.includes(q.trim()) || x.s.phone.includes(q.trim())))
    .sort((a, b) => b.due - a.due);
  const [shown, sentinel, more] = usePaged('sup:' + f + q, rows.length);
  const total = db.suppliers.reduce((a, s) => a + supplierDue(db, s.id), 0);
  return (
    <>
      <Header title="সাপ্লায়ার খাতা" sub={'মোট দেবো ' + tk(total)} right={<button className="mini" onClick={() => setAdd(true)}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <SearchBox value={q} onChange={setQ} placeholder="নাম বা মোবাইল দিয়ে খুঁজুন" />
        <div className="seg">{[['all', 'সব (' + bn(db.suppliers.length) + ')'], ['due', 'পাওনা আছে']].map(([k, t]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{t}</button>)}</div>
        <div className="card list">
          {!rows.length && <div className="empty">কেউ নেই</div>}
          {rows.slice(0, shown).map(({ s, due }) => (
            <button key={s.id} className="li" onClick={() => go('supplier', { sid: s.id })}>
              <span className="ava">{s.name.slice(0, 2)}</span>
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{s.name}</span><span className="tiny muted">{bn(s.phone)} · {bn(db.grns.filter((g) => g.supplierId === s.id).length)}টি GRN</span></span>
              <span className={'b ' + (due > 0 ? 'out' : 'muted')}>{due > 0 ? tk(due) : 'পাওনা নেই'}</span>
            </button>
          ))}
        </div>
        <PageFoot shown={shown} total={rows.length} sentinel={sentinel} more={more} />
      </div>
      {add && <SupplierForm onClose={() => setAdd(false)} onSave={(v) => { const id = uid('s'); update((d) => { const x = { id, ...v, log: [] }; logTo(x, 'নতুন সাপ্লায়ার যোগ হলো'); d.suppliers.push(x); qSupplier(id, null, x); }); say(v.name + ' যোগ হলো'); setAdd(false); }} />}
    </>
  );
}
// Ledger table grouped by month, with a month filter and paging.
function LedgerTable({ rows, cols, totalLabel, total, onRow, pkey }) {
  const [month, setMonth] = useState('');
  const list = rows.filter((r) => !month || (r.date || '').startsWith(month));
  const [shown, sentinel, more] = usePaged('lg:' + pkey + month, list.length);
  return (
    <>
      <MonthFilter rows={rows} value={month} onChange={setMonth} />
      <div className="khata" style={{ overflow: 'visible' }}>
        <div className="kr head"><span>তারিখ</span><span>বিবরণ</span><span>{cols[0]}</span><span>{cols[1]}</span></div>
        {groupByMonth(list.slice(0, shown)).map((g) => (
          <div key={g.ym || 'old'}>
            <div className="mhead">{g.label}</div>
            {g.rows.map((r, i) => <div key={i} className="kr" onClick={() => onRow && onRow(r)} style={{ cursor: onRow && (r.grn || r.memo) ? 'pointer' : 'default', color: r.memo || r.grn ? undefined : undefined }}><span>{dm(r.date)}</span><span>{r.text}</span><span className="kin">{r.inn ? bn(r.inn) : ''}</span><span className="kout">{r.out ? bn(r.out) : ''}</span></div>)}
          </div>
        ))}
        {!month && <div className="kr" style={{ fontWeight: 700 }}><span /><span>{totalLabel}</span><span /><span className="kout">{bn(total)}</span></div>}
      </div>
      <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
    </>
  );
}
function SupplierDetail({ sid }) {
  const { db, update, go, say, user, me } = useApp();
  const s = sById(db, sid);
  const [pay, setPay] = useState(false); const [edit, setEdit] = useState(false); const [sr, setSr] = useState(null);
  if (!s) return <><Header title="সাপ্লায়ার" /><div className="empty">পাওয়া যায়নি</div></>;
  const due = supplierDue(db, sid); const rows = supplierLedger(db, sid);
  return (
    <>
      <Header title={s.name} sub={[s.phone && bn(s.phone), s.address].filter(Boolean).join(' · ')} right={<button className="iconbtn" onClick={() => setEdit(true)} aria-label="সাপ্লায়ার বদলান"><Ic n="edit" /></button>} />
      <div className="pad stack">
        <div className="card cardpad row"><div><div className="small muted">আমি দেবো</div><div className={'num ' + (due > 0 ? 'out' : '')} style={{ fontSize: 28 }}>{tk(due)}</div></div><Circle n="supplier" size={50} /></div>
        <div className="grid2">
          <button className="btn btn-pri" style={{ fontSize: 16 }} onClick={() => setPay(true)}><Ic n="wallet" />টাকা দিলাম</button>
          <button className="btn btn-sec" style={{ fontSize: 16 }} onClick={() => go('purchase', { sid })}><Ic n="truck" />মাল কেনা</button>
        </div>
        {supRetOn() && <button className="btn btn-soft btn-full" style={{ fontSize: 16 }} onClick={() => go('supRet', { sid })}><Ic n="ret" />মাল ফেরত দিলাম</button>}
        <LedgerTable pkey={'s' + sid} rows={rows} cols={['দিলাম', 'মাল এলো']} totalLabel="মোট পাওনা" total={due} onRow={(r) => (r.grn ? go('grn', { no: r.grn }) : r.supRet && setSr((db.supReturns || []).find((x) => x.id === r.supRet)))} />
        <div className="tiny muted">GRN বা ফেরতে চাপ দিলে কোন মাল ছিল দেখাবে।</div>
        {sr && <Sheet title={'ফেরত ' + dn(sr.no) + ' · ' + dmy(sr.date)} onClose={() => setSr(null)}>
          <div className="card list">{sr.items.map((i, k) => { const p = pById(db, i.pid); return <div key={k} className="li"><span style={{ flex: 1 }}>{p ? vName(p, i.vid) : ''}{i.bucket === 'damaged' ? ' (নষ্ট)' : ''}<br /><span className="tiny muted">{bn(i.qty)}টি × {tk(i.price)}</span></span><b>{tk(r2(i.qty * i.price))}</b></div>; })}</div>
          <div className="row" style={{ marginTop: 10 }}><span>মোট ফেরত {tk(sr.total)}{sr.cash ? ' · নগদ পেলাম ' + tk(sr.cash) : ''}</span><span className="tiny muted">{sr.by}</span></div>
        </Sheet>}
        <History src={{ k: 'supplier', id: sid }} title="সাপ্লায়ারের তথ্যে কে কী করলো" />
      </div>
      {pay && <Keypad title={s.name + ' কে দিলাম'} hint={'পাওনা ' + tk(due)} value={0} onClose={() => setPay(false)} onDone={(n) => { if (n > 0) { const spId = uid(); qSupplierPay(spId, sid, n, null, s.name); update((d) => d.supplierPayments.push({ id: spId, date: today(), supplierId: sid, amount: n, by: user, byId: me.id, at: stamp() })); say(tk(n) + ' দেওয়া লেখা হলো'); } setPay(false); }} />}
      {edit && <SupplierForm init={{ name: s.name, phone: s.phone }} onClose={() => setEdit(false)} onSave={(v) => { const qk = uuid(); update((d) => { const x = sById(d, sid); const old = clone(x); const ch = []; if (x.name !== v.name) ch.push('নাম'); if (x.phone !== v.phone) ch.push('মোবাইল'); x.name = v.name; x.phone = v.phone; if (ch.length) logTo(x, 'বদলালেন: ' + ch.join(', ')); qSupplier(qk, old, x); }); say('বদলানো হলো'); setEdit(false); }} />}
    </>
  );
}

/* ================= PURCHASE (GRN) ================= */
function Purchase({ pid: initPid, sid: initSid }) {
  const { db, update, say, back, user, me } = useApp();
  const [sid, setSid] = useState(initSid || null);
  const [lines, setLines] = useState(() => { const p = initPid && pById(db, initPid); return p && !p.hasVar ? [{ key: uid(), pid: p.id, vid: p.variants[0].id, qty: 10, cost: p.lastCost }] : []; });
  const [paid, setPaid] = useState(0); const [challan, setChallan] = useState('');
  const [pickS, setPickS] = useState(false); const [pickP, setPickP] = useState(false); const [pickV, setPickV] = useState(null); const [scan, setScan] = useState(false);
  const [after, setAfter] = useState(null); // { prices: [...], labels: [...] } shown after saving
  const s = sid && sById(db, sid);
  const total = r2(lines.reduce((a, l) => a + l.qty * l.cost, 0));
  const setLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (p, v) => setLines((ls) => (ls.some((l) => l.vid === v.id) ? ls : [...ls, { key: uid(), pid: p.id, vid: v.id, qty: 10, cost: p.lastCost }]));
  const save = () => {
    if (!s) { say('সাপ্লায়ার বাছুন'); setPickS(true); return; }
    const ok = lines.filter((l) => l.qty > 0 && l.cost > 0);
    if (!ok.length) { say('মাল, সংখ্যা আর দাম দিন'); return; }
    const no = db.settings.grnNo; const gid = uid();
    if (SERVER) enqueue({ path: '/grns', makes: [gid], uses: [sid, ...ok.map((l) => l.pid)], label: 'GRN ' + dn(no) + ' · ' + s.name + ' · ' + tk(total),
      body: { id: gid, number: deviceCode(db) + '-' + no, business_date: today(), supplier_id: sid, ...(challan.trim() ? { challan_no: challan.trim() } : {}),
        lines: ok.map((l) => ({ product_id: l.pid, variant_id: l.vid || pById(db, l.pid).variants[0].id, qty: l.qty, purchase_price: l.cost })), paid_amount: Math.min(paid, total) } });
    const prices = []; const seen = new Set();
    ok.forEach((l) => { const p = pById(db, l.pid); if (!seen.has(p.id) && l.cost !== p.lastCost && p.type !== 'part') { seen.add(p.id); const diff = r2(l.cost - p.lastCost); prices.push({ pid: p.id, name: p.name, oldCost: p.lastCost, newCost: l.cost, oldWs: p.ws, oldMin: p.min, ws: r2(p.ws + diff), min: r2(p.min + diff) }); } });
    update((d) => {
      d.settings.grnNo += 1;
      ok.forEach((l) => { stockIn(d, l.pid, l.vid, l.qty, l.cost, 'grn', 'GRN ' + no); pById(d, l.pid).lastCost = l.cost; });
      d.grns.push({ id: gid, no, date: today(), supplierId: sid, challan: challan.trim(), items: ok.map((l) => ({ pid: l.pid, vid: l.vid, qty: l.qty, cost: l.cost })), paid: Math.min(paid, total), by: user, byId: me.id, at: stamp() });
      d.recentSuppliers = [sid, ...d.recentSuppliers.filter((x) => x !== sid)].slice(0, 5);
    });
    say('GRN ' + dn(no) + ': ' + bn(ok.length) + 'টি মাল স্টকে উঠলো');
    const cfg = db.settings.barcode;
    const labels = cfg.on && cfg.afterGrn ? ok.map((l) => ({ pid: l.pid, vid: l.vid, qty: l.qty })) : [];
    if (prices.length || labels.length) setAfter({ prices, labels, gid }); else back();
  };
  if (after && after.prices.length) return <PriceSuggest grnId={after.gid} rows={after.prices} onDone={() => (after.labels.length ? setAfter({ ...after, prices: [] }) : back())} />;
  if (after && after.labels.length) {
    const items = after.labels.map((x) => { const p = pById(db, x.pid); return { p, v: vOf(p, x.vid), qty: x.qty }; });
    return <><Header title="লেবেল প্রিন্ট করবেন?" /><LabelSheet title="নতুন মালের লেবেল" items={items} onClose={back} /></>;
  }
  return (
    <>
      <Header title="মাল কেনা (GRN)" sub={'GRN নং ' + dn(db.settings.grnNo)} right={<span className="own">মালিক</span>} />
      <div className="pad stack">
        <button className="card li" onClick={() => setPickS(true)}>
          {s ? <span className="ava">{s.name.slice(0, 2)}</span> : <Circle n="supplier" size={42} />}
          <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{s ? s.name : 'সাপ্লায়ার বাছুন'}</span>{s ? <span className="tiny out">আগের পাওনা {tk(supplierDue(db, s.id))}</span> : <span className="tiny muted">খুঁজুন বা নতুন যোগ করুন</span>}</span>
          <Ic n="next" s={20} />
        </button>
        <input className="input" value={challan} onChange={(e) => setChallan(e.target.value)} placeholder="চালান / ইনভয়েস নং (না থাকলে খালি)" aria-label="চালান নং" />
        <div className="sec">কোন কোন মাল এলো? ({bn(lines.length)})</div>
        {lines.map((l) => { const p = pById(db, l.pid); const st = p.stock; const newAvg = r2((Math.max(0, st) * p.cost + l.qty * l.cost) / Math.max(1, Math.max(0, st) + l.qty)); return (
          <div key={l.key} className="card cardpad stack" style={{ gap: 8 }}>
            <div className="row"><span className="row" style={{ gap: 10 }}><span className="ph" style={{ width: 38, height: 38 }}><PIc p={p} s={20} /></span><span><b>{vName(p, l.vid)}</b><br /><span className="tiny muted">স্টক {bn(vOf(p, l.vid).stock)} · শেষ কেনা {tk(p.lastCost)}</span></span></span>
              <button className="iconbtn" style={{ color: 'var(--out)' }} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="বাদ দিন"><Ic n="trash" s={20} /></button></div>
            <div className="grid2" style={{ alignItems: 'end' }}>
              <AmountField compact label="কয়টি" prefix="" decimal={false} value={l.qty} onChange={(v) => setLine(l.key, { qty: v })} />
              <AmountField places={4} compact label="প্রতিটির দাম" value={l.cost} onChange={(v) => setLine(l.key, { cost: v })} warn={l.cost !== p.lastCost} />
            </div>
            <div className="row tiny muted"><span>{l.cost !== p.lastCost ? <span className="tag">দাম বদলেছে: {tk(p.lastCost)} › {tk(l.cost)}</span> : 'নতুন গড় কেনা দাম ' + tk(newAvg)}</span><b style={{ color: 'var(--ink)' }}>{tk(r2(l.qty * l.cost))}</b></div>
          </div>); })}
        <div className={db.settings.barcode.on ? 'grid2' : ''}>
          <button className="btn btn-soft btn-full" onClick={() => setPickP(true)}><Ic n="plus" />মাল যোগ করুন</button>
          {db.settings.barcode.on && <button className="btn btn-soft btn-full" onClick={() => setScan(true)}><Ic n="id" />স্ক্যান করে যোগ</button>}
        </div>
        <div className="card cardpad"><div className="row"><span>মোট দাম</span><span className="num" style={{ fontSize: 24 }}>{tk(total)}</span></div></div>
        <AmountField label="এখন কত দিলেন?" value={paid} onChange={setPaid} />
        <div className="row"><span className="b in">+ দিলাম {tk(Math.min(paid, total))}</span><span className="b out">− পাওনা থাকলো {tk(Math.max(0, r2(total - paid)))}</span></div>
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-pri btn-full" onClick={save}>স্টকে তুলুন</button></div>
      {pickS && <SupplierPicker onClose={() => setPickS(false)} onPick={(x) => { setSid(x.id); setPickS(false); }} />}
      {pickP && <ProductPicker title="কোন মাল এলো?" filter={(x) => x.type !== 'assembled'} onClose={() => setPickP(false)} onPick={(x) => { setPickP(false); if (x.hasVar) setPickV(x); else addLine(x, x.variants[0]); }} />}
      {pickV && <VariantPick p={pickV} onClose={() => setPickV(null)} onPick={(v) => { addLine(pickV, v); setPickV(null); }} />}
      {scan && <ScanSheet onClose={() => setScan(false)} onFound={(r) => { addLine(r.p, r.v); setScan(false); say(vName(r.p, r.v.id) + ' যোগ হলো'); }} />}
    </>
  );
}
// ---------- সাপ্লায়ারকে ফেরত: goods the supplier accepted back (purchases.md rule 12–16) ----------
// The server can switch it off per shop (features.supplier_returns); demo always has it.
const supRetOn = () => featureOn('supplier_returns') && featureOn('purchases');
function SupReturn({ sid: initSid, pid: initPid }) {
  const { db, update, say, back, user, me } = useApp();
  const [sid, setSid] = useState(initSid || null);
  const [lines, setLines] = useState(() => { const p = initPid && pById(db, initPid); return p ? [{ key: uid(), pid: p.id, vid: damVar(p), bucket: p.damaged > 0 ? 'damaged' : 'good', qty: 1, price: p.lastCost }] : []; });
  const [cash, setCash] = useState(0);
  const [pickS, setPickS] = useState(false); const [pickP, setPickP] = useState(false); const [pickV, setPickV] = useState(null);
  const s = sid && sById(db, sid);
  const total = r2(lines.reduce((a, l) => a + l.qty * l.price, 0));
  const due = s ? supplierDue(db, s.id) : 0; const after = r2(due - (total - Math.min(cash, total)));
  const setLine = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (p, v) => setLines((ls) => (ls.some((l) => l.vid === v.id && l.bucket === 'good') ? ls : [...ls, { key: uid(), pid: p.id, vid: v.id, bucket: 'good', qty: 1, price: p.lastCost }]));
  const left = (l) => { const p = pById(db, l.pid); return l.bucket === 'damaged' ? p.damaged : vOf(p, l.vid).stock; };
  const save = () => {
    if (!s) { say('সাপ্লায়ার বাছুন'); setPickS(true); return; }
    const ok = lines.filter((l) => l.qty > 0);
    if (!ok.length) { say('মাল, সংখ্যা আর দাম দিন'); return; }
    const over = ok.find((l) => l.qty > left(l)); if (over) { say(pById(db, over.pid).name + ': ' + (over.bucket === 'damaged' ? 'নষ্ট মাল' : 'স্টকে') + ' আছে ' + bn(left(over)) + 'টি'); return; }
    if (cash > total + 0.001) { say('নগদ ফেরতের চেয়ে বেশি হতে পারে না'); return; }
    const no = db.settings.supRetNo || 1; const id = uid(); const ref = 'সাপ্লায়ারকে ফেরত ' + docNo(db, no);
    // damaged stock is per variant on the server: send a variant that holds it
    const vidFor = (l) => { const p = pById(db, l.pid); return l.bucket === 'damaged' && !((p.damagedVar || {})[l.vid] > 0) ? damVar(p) : l.vid || p.variants[0].id; };
    if (SERVER) enqueue({ path: '/supplier-returns', makes: [id], uses: [sid, ...ok.map((l) => l.pid)], label: 'ফেরত ' + dn(no) + ' · ' + s.name + ' · ' + tk(total),
      body: { id, number: deviceCode(db) + '-' + no, business_date: today(), supplier_id: sid, cash_amount: cash,
        lines: ok.map((l) => ({ product_id: l.pid, variant_id: vidFor(l), bucket: l.bucket, qty: l.qty, unit_price: l.price })) } });
    update((d) => {
      d.settings.supRetNo = no + 1;
      const items = ok.map((l) => {
        const x = pById(d, l.pid); const cost = x.cost; const vid = vidFor(l);
        if (l.bucket === 'damaged') { x.damaged -= l.qty; addDamVar(x, vid, -l.qty); mv(d, x.id, 'supret', -l.qty, 'damaged', ref); }
        else stockOut(d, x.id, l.vid, l.qty, 'supret', ref);
        // loss / gain is worked out by the report from these lines (as the server does)
        return { pid: l.pid, vid, bucket: l.bucket, qty: l.qty, price: l.price, cost };
      });
      d.supReturns = d.supReturns || [];
      d.supReturns.push({ id, no, date: today(), supplierId: sid, items, total, cash: Math.min(cash, total), note: '', by: user, byId: me.id, at: stamp() });
    });
    say(ref + ' রাখা হলো'); back();
  };
  return (
    <>
      <Header title="সাপ্লায়ারকে ফেরত" sub={'ফেরত নং ' + dn(db.settings.supRetNo || 1)} />
      <div className="pad stack">
        <button className="card li" onClick={() => setPickS(true)}>
          {s ? <span className="ava">{s.name.slice(0, 2)}</span> : <Circle n="supplier" size={42} />}
          <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{s ? s.name : 'সাপ্লায়ার বাছুন'}</span>{s ? <span className="tiny out">আগের পাওনা {tk(due)}</span> : <span className="tiny muted">যে সাপ্লায়ার মাল ফেরত নিলো</span>}</span>
          <Ic n="next" s={20} />
        </button>
        <div className="sec">কোন মাল ফেরত দিলেন? ({bn(lines.length)})</div>
        {lines.map((l) => { const p = pById(db, l.pid); return (
          <div key={l.key} className="card cardpad stack" style={{ gap: 8 }}>
            <div className="row"><span className="row" style={{ gap: 10 }}><span className="ph" style={{ width: 38, height: 38 }}><PIc p={p} s={20} /></span><span><b>{vName(p, l.vid)}</b><br /><span className="tiny muted">স্টক {bn(vOf(p, l.vid).stock)}{p.damaged > 0 ? ' · নষ্ট ' + bn(p.damaged) : ''} · শেষ কেনা {tk(p.lastCost)}</span></span></span>
              <button className="iconbtn" style={{ color: 'var(--out)' }} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="বাদ দিন"><Ic n="trash" s={20} /></button></div>
            <div className="seg">{[['good', 'ভালো'], ['damaged', 'নষ্ট']].map(([k, t]) => <button key={k} className={l.bucket === k ? 'on' : ''} disabled={k === 'damaged' && !(p.damaged > 0)} onClick={() => setLine(l.key, { bucket: k })}>{t}</button>)}</div>
            <div className="grid2" style={{ alignItems: 'end' }}>
              <AmountField compact label="কয়টি" prefix="" decimal={false} value={l.qty} onChange={(v) => setLine(l.key, { qty: v })} warn={l.qty > left(l)} />
              <AmountField places={4} compact label="প্রতিটির দাম" value={l.price} onChange={(v) => setLine(l.key, { price: v })} />
            </div>
            <div className="row tiny muted"><span>{l.qty > left(l) ? <span className="tag">{l.bucket === 'damaged' ? 'নষ্ট মাল' : 'স্টকে'} আছে {bn(left(l))}টি</span> : l.bucket === 'damaged' ? 'নষ্ট মাল থেকে যাবে' : 'ভালো স্টক থেকে যাবে'}</span><b style={{ color: 'var(--ink)' }}>{tk(r2(l.qty * l.price))}</b></div>
          </div>); })}
        <button className="btn btn-soft btn-full" onClick={() => setPickP(true)}><Ic n="plus" />মাল যোগ করুন</button>
        <div className="card cardpad"><div className="row"><span>মোট ফেরত</span><span className="num" style={{ fontSize: 24 }}>{tk(total)}</span></div></div>
        <AmountField label="নগদ পেলাম" value={cash} onChange={setCash} warn={cash > total} />
        {s && <div className="row"><span className="muted">পাওনা {tk(due)} › </span><span className={'b ' + (after < 0 ? 'in' : 'out')}>{after < 0 ? 'অগ্রিম ' + tk(-after) : tk(after)}</span></div>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-pri btn-full" onClick={save}>রাখুন</button></div>
      {pickS && <SupplierPicker onClose={() => setPickS(false)} onPick={(x) => { setSid(x.id); setPickS(false); }} />}
      {pickP && <ProductPicker title="কোন মাল ফেরত দিলেন?" filter={(x) => x.type !== 'assembled'} onClose={() => setPickP(false)} onPick={(x) => { setPickP(false); if (x.hasVar) setPickV(x); else addLine(x, x.variants[0]); }} />}
      {pickV && <VariantPick p={pickV} onClose={() => setPickV(null)} onPick={(v) => { addLine(pickV, v); setPickV(null); }} />}
    </>
  );
}
// After a GRN: suggest new selling prices when the purchase price changed. Never changes them on its own.
function PriceSuggest({ grnId, rows: init, onDone }) {
  const { update, say, user } = useApp();
  const [rows, setRows] = useState(init);
  const set = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = () => {
    if (SERVER && grnId) enqueue({ path: '/grns/' + grnId + '/prices', uses: [grnId], label: 'মাল কেনার পর নতুন দাম', body: { prices: rows.map((r) => ({ product_id: r.pid, ws_price: r.ws, min_price: r.min })) } });
    update((d) => rows.forEach((r) => { const x = pById(d, r.pid);
      if (x.ws !== r.ws) { d.priceLog.push({ date: today(), pid: r.pid, field: 'ws', from: x.ws, to: r.ws, by: user, logged: true }); logTo(x, 'মাল কেনার পর পাইকারি দাম ' + tk(x.ws) + ' › ' + tk(r.ws)); }
      if (x.min !== r.min) { d.priceLog.push({ date: today(), pid: r.pid, field: 'min', from: x.min, to: r.min, by: user, logged: true }); logTo(x, 'মাল কেনার পর কমপক্ষে দাম ' + tk(x.min) + ' › ' + tk(r.min)); }
      x.ws = r.ws; x.min = r.min; }));
    say('নতুন বেচার দাম রাখা হলো'); onDone();
  };
  return (
    <>
      <Header title="কেনা দাম বদলেছে" sub="বেচার দামও বদলাবেন?" />
      <div className="pad stack">
        {rows.map((r, i) => (
          <div key={r.pid} className="card cardpad stack" style={{ gap: 8 }}>
            <div className="b">{r.name}</div>
            <div className="row small"><span className="muted">কেনা দাম</span><span>{tk(r.oldCost)} › <b className={r.newCost > r.oldCost ? 'out' : 'in'}>{tk(r.newCost)}</b></span></div>
            <div className="grid2" style={{ alignItems: 'end' }}>
              <AmountField places={4} compact label={'পাইকারি (আগে ' + tk(r.oldWs) + ')'} value={r.ws} onChange={(v) => set(i, { ws: v })} />
              <AmountField places={4} compact label={'কমপক্ষে (আগে ' + tk(r.oldMin) + ')'} value={r.min} onChange={(v) => set(i, { min: v })} />
            </div>
            <LossWarn cost={r.newCost} ws={r.ws} min={r.min} />
          </div>
        ))}
        <div className="tiny muted">প্রস্তাবিত দামে আগের মতো একই টাকা লাভ ধরা হয়েছে। চাইলে বদলান।</div>
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-sec" style={{ flex: 1, fontSize: 15 }} onClick={onDone}>আগের দামই থাক</button><button className="btn btn-pri" style={{ flex: 1.2 }} onClick={save}>নতুন দাম রাখুন</button></div>
    </>
  );
}

/* ================= মাল তৈরি: staff run jobs, owner stocks in ================= */
const JOB_ROW = { made: ['check', 'brand', 'বানালাম'], fail: ['x', 'red', 'নষ্ট যন্ত্রাংশ'], take: ['plus', 'warn', 'আরো নিলাম'], return: ['ret', 'brand', 'ফেরত দিলাম'], start: ['build', 'brand', ''], submit: ['receipt', 'brand', ''], approve: ['check', 'brand', ''], back: ['ret', 'red', ''] };
function JobCard({ j, onClick, showWho }) {
  const { db, owner, can } = useApp();
  const p = pById(db, j.pid); const pct = Math.min(100, Math.round((j.made / j.target) * 100)); const fv = failedValue(db, j); const fr = j.made * j.bomCost + fv ? Math.round((fv / (j.made * j.bomCost + fv)) * 100) : 0;
  const pend = jobPendingChecks(j).length; const fresh = j.status === 'running' && j.start === today() && j.made === 0 && failedCount(j) === 0;
  const tag = j.status === 'review' ? (owner ? ['tag', 'যাচাই করুন'] : ['tag n', 'মালিক দেখছেন']) : j.status === 'done' ? ['tag g', 'শেষ'] : j.partialNote ? ['tag', 'আংশিক অনুমোদন'] : fresh ? ['tag g', 'এইমাত্র শুরু'] : null;
  return (
    <button className="li" style={{ display: 'block' }} onClick={onClick}>
      <div className="row"><b>{p.name}{showWho ? ' · ' + j.by : ''}</b>{tag ? <span className={tag[0]}>{tag[1]}</span> : <span className="tiny muted">শুরু {dm(j.start)}</span>}</div>
      <div className="tiny muted">লক্ষ্য {bn(j.target)} · বানানো {bn(j.made)}{fv ? (can('cost') ? <> · নষ্ট <span className={fr >= 10 ? 'out' : ''}>{tk(fv)} ({bn(fr)}%)</span></> : ' · নষ্ট যন্ত্রাংশ ' + bn(failedCount(j)) + 'টি') : ''}</div>
      {j.status === 'running' && j.partialNote && j.partialNote.note && <div className="tiny" style={{ marginTop: 2, color: 'var(--warn-t)' }}>মালিকের নোট: {j.partialNote.note}</div>}
      <div className="barline" style={{ marginTop: 6 }}><div style={{ width: pct + '%' }} /></div>
    </button>
  );
}
let hubTab = null; // remembered so coming back lands on the same tab
function Assembly() {
  const { db, go, owner, me } = useApp();
  const mine = (db.jobs || []).filter((j) => owner || j.byId === me.id);
  const tabsDef = owner
    ? [['review', 'যাচাই বাকি', (j) => j.status === 'review'], ['running', 'চলছে', (j) => j.status === 'running'], ['done', 'শেষ', (j) => j.status === 'done']]
    : [['running', 'চলছে', (j) => j.status !== 'done'], ['done', 'শেষ', (j) => j.status === 'done']];
  const [tab, setTab0] = useState(() => hubTab || (owner && mine.some((j) => j.status === 'review') ? 'review' : 'running'));
  const setTab = (k) => { hubTab = k; setTab0(k); };
  const pick = tabsDef.find((t) => t[0] === tab) || tabsDef[0];
  const list = mine.filter(pick[2]).slice().reverse();
  const [shown, sentinel, more] = usePaged('jobs:' + tab, list.length);
  const empty = { review: 'যাচাই করার মতো জমা নেই', running: 'এখন কোনো কাজ চলছে না', done: 'শেষ হওয়া কাজ নেই' }[pick[0]];
  return (
    <>
      <Header title="মাল তৈরি" sub={owner ? 'সবার কাজ' : 'আমার কাজ · ' + me.name} right={owner && <button className="mini" style={{ background: 'transparent', color: '#FFFFFF', borderColor: 'rgba(255,255,255,.6)' }} onClick={() => go('jobReport')}><Ic n="chart" s={16} />হিসাব</button>} />
      <div className="pad stack">
        <div className="seg">{tabsDef.map(([k, t, fn]) => { const n = mine.filter(fn).length; return <button key={k} className={pick[0] === k ? 'on' : ''} onClick={() => setTab(k)}>{t}{k !== 'done' ? ' ' + bn(n) : ''}</button>; })}</div>
        {pick[0] === 'running' && <button className="btn btn-sec btn-full" style={{ borderStyle: 'dashed', minHeight: 48 }} onClick={() => go('jobNew')}><Ic n="plus" />নতুন কাজ</button>}
        <div className="card list">
          {!list.length && <div className="empty">{empty}</div>}
          {list.slice(0, shown).map((j) => <JobCard key={j.id} j={j} showWho={owner} onClick={() => go('job', { id: j.id })} />)}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
    </>
  );
}
function JobReportPage() {
  return <><Header title="তৈরির হিসাব" sub="তারিখ, কারিগর আর মাল দিয়ে দেখুন" /><div className="pad stack"><JobReport /></div></>;
}
// People who may do production work: anyone active with the "মাল তৈরি করা" permission.
const makersOf = (db) => db.staff.filter((u) => u.active && canFor(db, u, 'make'));
function MakerPick({ value, onChange }) {
  const { db } = useApp();
  const [open, setOpen] = useState(false);
  const list = makersOf(db); const cur = db.staff.find((u) => u.id === value);
  return (
    <div className="lbl">কার কাজ? <span className="tiny muted">(শুধু মালিক বদলাতে পারেন)</span>
      {list.length <= 5 ? <div className="chips" style={{ flexWrap: 'wrap' }}>{list.map((u) => <button key={u.id} className={value === u.id ? 'on' : ''} onClick={() => onChange(u.id)}>{u.name}{u.role === 'owner' ? ' (আমি)' : ''}</button>)}</div>
        : <button className="card li" onClick={() => setOpen(true)}><span className="ava">{cur ? cur.name.slice(0, 2) : '?'}</span><span className="b" style={{ flex: 1 }}>{cur ? cur.name : 'কারিগর বাছুন'}</span><Ic n="next" s={18} /></button>}
      {open && <Sheet title="কারিগর বাছুন" onClose={() => setOpen(false)}><div className="card list">{list.map((u) => <button key={u.id} className="li" onClick={() => { onChange(u.id); setOpen(false); }}><span className="ava">{u.name.slice(0, 2)}</span><span className="b">{u.name}</span></button>)}</div></Sheet>}
      {!list.length && <span className="tiny out">কারো “মাল তৈরি করা” অনুমতি নেই — স্টাফ ও অনুমতি থেকে দিন</span>}
    </div>
  );
}
function JobNew({ pid: initPid }) {
  const { db, update, say, back, go, me, user, owner, can, online } = useApp();
  const [who, setWho] = useState(() => { if (!owner) return me.id; const m = makersOf(db).find((u) => u.role !== 'owner'); return m ? m.id : me.id; });
  const [pid, setPid] = useState(initPid || null); const [pick, setPick] = useState(!initPid);
  const [qty, setQty] = useState(10);
  const p = pid && pById(db, pid);
  const rows = p ? p.bom.map((b) => { const part = pById(db, b.pid); return { part, need: b.qty * qty, have: part.stock }; }) : [];
  const short = rows.filter((r) => r.have < r.need);
  const unit = p ? r2(p.bom.reduce((a, b) => a + pById(db, b.pid).cost * b.qty, 0)) : 0;
  const save = () => {
    if (!p) { setPick(true); return; }
    if (!qty) { say('কয়টি বানাবেন লিখুন'); return; }
    if (short.length) { say('যন্ত্রাংশ কম আছে — আগে যন্ত্রাংশ কিনুন বা লক্ষ্য কমান'); return; }
    let id = null;
    const w = db.staff.find((u) => u.id === who) || me;
    const jid = uid('j');
    online(() => api('/jobs', { method: 'POST', body: { id: jid, product_id: pid, variant_id: p.variants[0].id, target_qty: qty, maker_staff_id: w.id, business_date: today() } }), () => {
    update((d) => { const j = jobStart(d, { pid, target: qty, labour: 0, start: today(), byId: w.id, by: w.name }); j.id = jid; if (w.id !== me.id) j.entries.push({ t: stamp(), by: user, kind: 'start', qty: 0, text: 'কাজ দিলেন ' + user + ' → ' + w.name }); id = j.id; });
    hubTab = 'running'; say(who === me.id ? 'কাজ শুরু হলো — যন্ত্রাংশ আপনার হাতে' : 'কাজ দেওয়া হলো — যন্ত্রাংশ ' + w.name + 'এর হাতে'); back(); });
  };
  return (
    <>
      <Header title="নতুন কাজ" sub={owner ? 'কাজ দিন' : user} />
      <div className="pad stack">
        {owner && <MakerPick value={who} onChange={setWho} />}
        <button className="card li" onClick={() => setPick(true)}>
          {p ? <span className="ph" style={{ width: 44, height: 44 }}><PIc p={p} s={24} /></span> : <Circle n="build" size={44} />}
          <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{p ? p.name : 'কী বানাবেন? বাছুন'}</span>{p && <span className="tiny muted">স্টক {bn(p.stock)}</span>}</span><Ic n="next" s={18} />
        </button>
        <AmountField label="কয়টি বানাবেন? (লক্ষ্য)" prefix="" decimal={false} value={qty} onChange={setQty} />
        <div className="tiny muted" style={{ padding: '0 2px' }}>শুরুর তারিখ: আজ, {dmy(today())}</div>
        {p && <div className="card list">
          <div className="row small b" style={{ padding: '10px 14px' }}><span>যন্ত্রাংশ</span><span>লাগবে / আছে</span></div>
          {rows.map((r) => <div key={r.part.id} className="row" style={{ padding: '10px 14px' }}><span>{r.part.name}</span><span className={r.have < r.need ? 'out b' : ''}>{bn(r.need)} / {bn(r.have)}</span></div>)}
        </div>}
        {short.length > 0 && <div className="warn"><Ic n="warn" s={18} />যন্ত্রাংশ কম আছে — আগে যন্ত্রাংশ কিনুন বা লক্ষ্য কমান</div>}
        {p && can('cost') && <div className="card cardpad row"><span>প্রতিটির যন্ত্রাংশ খরচ</span><span className="num" style={{ fontSize: 22 }}>{tk(unit)}</span></div>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-pri btn-full" disabled={!p || !!short.length} onClick={save}>কাজ শুরু · যন্ত্রাংশ নিলাম</button></div>
      {pick && <ProductPicker title="কী বানাবেন?" filter={(x) => x.type === 'assembled'} onClose={() => (p ? setPick(false) : back())}
        onPick={(x) => { setPid(x.id); setPick(false); }} />}
    </>
  );
}
// ---------- server mode: production (step 2f). Maker entries + removal are queued; the rest is online only. ----------
// Called inside update() with the entry the data.js helper just wrote (its id is the server's id too).
function qJobEntry(key, job, e) {
  if (!SERVER || !e) return;
  const body = { id: e.id, kind: e.kind, business_date: today(), ...(e.kind === 'fail' ? { parts: e.parts.map((x) => ({ part_id: x.pid, qty: x.qty })) } : { qty: e.qty }), ...(e.pid ? { part_id: e.pid } : {}) };
  enqueue({ key, path: '/jobs/' + job.id + '/entries', makes: [e.id], uses: [job.id], label: 'কাজ ' + dn(job.no) + ' · ' + ({ take: 'যন্ত্রাংশ নিলাম', return: 'ফেরত দিলাম', made: 'বানালাম', fail: 'নষ্ট' })[e.kind] + ' ' + bn(e.qty), body });
}
const jobPost = (id, what, body) => api('/jobs/' + id + '/' + what, { method: 'POST', body: { business_date: today(), ...body } });
// the owner's tick names the server's check: the entry that made it has the same id on both sides
async function checkIdOf(db, fresh, job, c) {
  const e = job.entries.find((x) => x.ref === c.id); const n = await fresh(); const nj = n.jobs.find((x) => x.id === job.id);
  const ne = e && nj && nj.entries.find((x) => x.id === e.id);
  if (!ne || !ne.ref) throw new Error('সার্ভারে খুঁজে পাওয়া যায়নি — একটু পরে আবার চেষ্টা করুন');
  return ne.ref;
}

function JobPage({ id }) {
  const { db, update, say, owner, me, user, back, can, online } = useApp();
  const j = (db.jobs || []).find((x) => x.id === id);
  const [add, setAdd] = useState(null); const [n, setN] = useState(1); const [part, setPart] = useState(null);
  const [priceFor, setPriceFor] = useState(false); const [reassign, setReassign] = useState(false); const [confirm, setConfirm] = useState(false);
  const [retForm, setRetForm] = useState(null); const [decide, setDecide] = useState(null); const [note, setNote] = useState('');
  const [undo, setUndo] = useState(null); const [dupOk, setDupOk] = useState(false); const [failForm, setFailForm] = useState({});
  const [tickAsk, setTickAsk] = useState(null); const [found, setFound] = useState(null); const [foundQty, setFoundQty] = useState(1); const [newWs, setNewWs] = useState(null); const [newMin, setNewMin] = useState(null);
  if (!j) return <><Header title="কাজ" /><div className="empty">কাজ পাওয়া যায়নি</div></>;
  const p = pById(db, j.pid); const isMine = j.byId === me.id;
  const held = jobHeld(db, j); const checks = j.checks || []; const pend = checks.filter((c) => !c.ok);
  const real = jobRealWith(db, j); const toStock = j.made - (j.stocked || 0);
  const splitNow = j.status !== 'done' ? jobMissingSplit(db, j) : { other: [], fail: [] }; const realEnd = j.status !== 'done' ? jobRealIfFinish(db, j) : null;
  const canWork = j.status === 'running' && (isMine || owner);
  const groups = groupByDay(j.entries.slice().reverse().map((e) => ({ ...e, date: e.t.slice(0, 10) })));
  const room = Math.min(...p.bom.map((b) => Math.floor(Math.max(0, held[b.pid] || 0) / b.qty)));
  const checkOf = (ref) => checks.find((c) => c.id === ref);
  const recentSame = (kind, q, pid) => j.entries.some((e) => !e.removed && e.kind === kind && e.qty === q && (e.pid || null) === (pid || null) && e.by === user && (Date.now() - new Date(e.t.replace(' ', 'T')).getTime()) < 3 * 60 * 1000);
  const failList = p.bom.map((b) => ({ pid: b.pid, qty: failForm[b.pid] || 0 })).filter((x) => x.qty > 0);
  const failSig = failList.map((x) => x.pid + ':' + x.qty).join(',');
  const doAdd = () => {
    if (add === 'fail') {
      if (!failList.length) { say('কোন যন্ত্রাংশ নষ্ট হলো লিখুন'); return; }
      if (failList.some((x) => x.qty > Math.max(0, held[x.pid] || 0))) { say('হাতে এত যন্ত্রাংশ নেই'); return; }
      if (!dupOk && j.entries.some((e) => !e.removed && e.kind === 'fail' && e.by === user && (e.parts || []).map((x) => x.pid + ':' + x.qty).join(',') === failSig && Date.now() - new Date(e.t.replace(' ', 'T')).getTime() < 3 * 60 * 1000)) { setDupOk(true); return; }
      const qk = uuid(); update((d) => { const x = d.jobs.find((y) => y.id === id); jobFail(d, x, failList); qJobEntry(qk, x, x.entries[x.entries.length - 1]); });
      setAdd(null); setFailForm({}); setDupOk(false); return;
    }
    if (!n) { say('কয়টি লিখুন'); return; }
    if (!dupOk && recentSame(add, n, add === 'take' ? part : null)) { setDupOk(true); return; }
    if (add === 'made' && n > room) { say('হাতে যন্ত্রাংশ আছে ' + bn(room) + 'টির — আগে “+ যন্ত্রাংশ” নিন'); return; }
    if (add === 'take' && !part) { say('কোন যন্ত্রাংশ বাছুন'); return; }
    if (add === 'take' && n > pById(db, part).stock) { say('স্টকে এত নেই'); return; }
    const qk = uuid(); update((d) => { const x = d.jobs.find((y) => y.id === id); if (add === 'made') jobMade(d, x, n); if (add === 'take') jobTake(d, x, part, n); qJobEntry(qk, x, x.entries[x.entries.length - 1]); });
    setAdd(null); setN(1); setPart(null); setDupOk(false);
  };
  const doReturn = () => {
    const rows = Object.entries(retForm).filter(([, q]) => q > 0); if (!rows.length) { say('কয়টি ফেরত দিলেন লিখুন'); return; }
    const qk = uuid(); update((d) => { const x = d.jobs.find((y) => y.id === id); rows.forEach(([pid, q], i) => { jobReturn(d, x, pid, q); qJobEntry(qk + i, x, x.entries[x.entries.length - 1]); }); });
    setRetForm(null); say('ফেরত লেখা হলো — মালিক হাতে পেয়ে টিক দেবেন');
  };
  const submit = () => online(() => jobPost(id, 'submit', {}), () => { update((d) => { jobSubmit(d, d.jobs.find((y) => y.id === id)); }); setConfirm(false); hubTab = 'running'; say('জমা দেওয়া হলো — মালিক দেখবেন'); back(); });
  const finishMiss = decide === 'finish' ? jobMissing(db, j) : [];
  const doDecide = () => online(() => jobPost(id, decide === 'partial' ? 'partial' : 'finish', note.trim() ? { note: note.trim() } : {}), () => {
    update((d) => { const x = d.jobs.find((y) => y.id === id); if (decide === 'partial') jobPartial(d, x, note.trim()); else jobFinish(d, x); });
    say(decide === 'partial' ? 'স্টকে উঠলো — কাজ আবার চলছে' : 'কাজ শেষ — স্টকে উঠলো'); setDecide(null); setNote('');
  });
  const costFor = (kind) => (kind === 'finish' ? realEnd : real);
  const warnFor = (c) => (c != null && (c >= p.min ? 'কমপক্ষে দাম ' + tk(p.min) : c >= p.ws ? 'পাইকারি ' + tk(p.ws) : null));
  const warn = warnFor(real);
  const Stat = ({ v, t, cls }) => <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className={'num ' + (cls || '')} style={{ fontSize: 20 }}>{v}</div><div className="tiny muted">{t}</div></div>;
  const partsRows = p.bom.map((b) => { const taken = j.issued[b.pid] || 0; const ret = j.returned[b.pid] || 0; const used = b.qty * j.made; const bad = (j.failedParts || {})[b.pid] || 0; const wait = pend.filter((c) => c.kind === 'return' && c.pid === b.pid).reduce((a, c) => a + c.qty, 0); return { pid: b.pid, taken, ret, used, bad, left: taken - ret - used - bad, wait }; });
  const partsTxt = (list) => (list || []).map((x) => pById(db, x.pid).name + ' ' + bn(x.qty)).join(', ');
  const checkLabel = (c) => (c.kind === 'return' ? 'ফেরত · ' + pById(db, c.pid).name + ' ' + bn(c.qty) : 'নষ্ট মাল · ' + partsTxt(c.parts));
  return (
    <>
      <Header title={p.name} sub={'কাজ ' + dn(j.no) + ' · ' + j.by + ' · শুরু ' + dmy(j.start)} right={owner && j.status === 'running' && <button className="mini" style={{ background: 'transparent', color: '#FFFFFF', borderColor: 'rgba(255,255,255,.6)' }} onClick={() => setReassign(true)}>কাজ দিন</button>} />
      <div className="pad stack">
        {j.status === 'review' && !owner && <div className="card cardpad" style={{ background: 'var(--warn-soft)', borderColor: 'transparent' }}><span className="small" style={{ color: 'var(--warn-t)' }}><b>জমা দেওয়া হয়েছে</b> — মালিক দেখছেন। এখন বদলানো যাবে না।</span></div>}
        {j.status === 'running' && j.partialNote && <div className="card cardpad" style={{ background: 'var(--warn-soft)', borderColor: 'transparent' }}><div className="small" style={{ color: 'var(--warn-t)' }}><b>আংশিক অনুমোদন</b> · {bn(j.partialNote.qty)}টি স্টকে উঠেছে · {j.partialNote.by}</div>{j.partialNote.note && <div className="tiny muted">নোট: {j.partialNote.note}</div>}</div>}
        {j.status === 'done' && <div className="card cardpad" style={{ background: 'var(--brand-soft)', borderColor: 'transparent' }}><div className="small in"><b>শেষ</b> · মোট স্টকে উঠেছে {bn(j.stocked || 0)}টি · {j.doneBy}</div>{j.lostValue > 0 && <div className="tiny muted">{can('cost') ? 'ফেরত আসেনি ' + tk(j.lostValue) + ' — “মাল তৈরির খরচ” এ গেছে' : 'কিছু যন্ত্রাংশ ফেরত আসেনি'}</div>}</div>}
        {j.status === 'done' && (j.lost || []).some((x) => x.qty - (x.found || 0) > 0) && <>
          <div className="sec">ফেরত আসেনি</div>
          <div className="card list">{j.lost.map((x, i) => { const left = x.qty - (x.found || 0); return (
            <div key={i} className="row" style={{ padding: '10px 14px' }}>
              <span style={{ flex: 1 }} className="small">{pById(db, x.pid).name} {bn(left)}টি{x.kind === 'fail' ? ' (নষ্ট)' : ''}<br /><span className="tiny muted">{can('cost') ? tk(r2((x.value / x.qty) * left)) : ''}{x.found ? (can('cost') ? ' · ' : '') + 'আগে পেয়েছেন ' + bn(x.found) : ''}</span></span>
              {left > 0 ? (owner && <button className="mini soft" onClick={() => { setFound(i); setFoundQty(left); }}>পরে পেলাম</button>) : <span className="tag g">পেয়েছি</span>}
            </div>); })}</div>
        </>}
        <div className="grid3"><Stat v={bn(j.made) + '/' + bn(j.target)} t="বানানো" /><Stat v={bn(failedCount(j))} t="নষ্ট যন্ত্রাংশ" cls="out" />{owner && j.status === 'review' ? <Stat v={bn(toStock)} t="স্টকে উঠবে" /> : <Stat v={bn(Math.max(0, j.target - j.made))} t="বাকি" />}</div>
        <div className="barline"><div style={{ width: Math.min(100, Math.round((j.made / j.target) * 100)) + '%' }} /></div>

        <div className="sec">যন্ত্রাংশের হিসাব</div>
        <div className="card list">
          <div className="row tiny muted b" style={{ padding: '8px 14px' }}><span style={{ flex: 1 }}>যন্ত্রাংশ</span><span style={{ width: 34, textAlign: 'right' }}>নিলো</span><span style={{ width: 40, textAlign: 'right' }}>লাগলো</span><span style={{ width: 32, textAlign: 'right' }}>নষ্ট</span><span style={{ width: 34, textAlign: 'right' }}>ফেরত</span><span style={{ width: 34, textAlign: 'right' }}>হাতে</span></div>
          {partsRows.map((r) => (
            <div key={r.pid} className="row small" style={{ padding: '9px 14px' }}>
              <span style={{ flex: 1, minWidth: 0 }}>{pById(db, r.pid).name}{r.wait > 0 && <><br /><span className="tag">{bn(r.wait)} দেখা বাকি</span></>}</span>
              <span style={{ width: 34, textAlign: 'right' }}>{bn(r.taken)}</span><span style={{ width: 40, textAlign: 'right' }}>{bn(r.used)}</span><span style={{ width: 32, textAlign: 'right' }} className={r.bad ? 'out' : ''}>{bn(r.bad)}</span><span style={{ width: 34, textAlign: 'right' }}>{bn(r.ret)}</span><b style={{ width: 34, textAlign: 'right' }}>{bn(Math.max(0, r.left))}</b>
            </div>
          ))}
        </div>

        {owner && j.status === 'review' && checks.length > 0 && <>
          <div className="sec">হাতে পেলেন? <span className="tiny muted">(ফেরত আর নষ্ট মাল)</span></div>
          <div className="card list">
            {checks.slice().reverse().map((c) => (
              <div key={c.id} className="row" style={{ padding: '10px 14px', gap: 10 }}>
                <input type="checkbox" checked={c.ok} onChange={() => setTickAsk(c)} style={{ width: 24, height: 24, accentColor: 'var(--brand)', flex: 'none' }} aria-label={checkLabel(c)} />
                <span style={{ flex: 1 }} className="small">{checkLabel(c)}<br /><span className="tiny muted">লিখেছেন {c.by} · {dmy(c.t.slice(0, 10))} {bn(c.t.slice(11))}</span>
                  {c.ok && <><br /><span className="tiny in">পেয়েছি · {c.okBy} {bn((c.okAt || '').slice(11))}</span></>}</span>
                {c.ok ? <button className="mini" style={{ color: 'var(--out)' }} onClick={() => setTickAsk(c)}>ভুল টিক</button> : <span className="tiny muted">{c.kind === 'return' ? 'টিক দিলে স্টকে' : 'টিক দিলে নষ্ট মালে'}</span>}
              </div>))}
          </div>
        </>}

        {owner && j.status === 'review' && <>
          <div className="sec">খরচ</div>
          <div className="card list">
            <div className="row" style={{ padding: '10px 14px' }}><span>মজুরি (প্রতিটি)<br /><span className="tiny muted">ঐচ্ছিক — মালিক চাইলে দেবেন</span></span><span style={{ width: 110 }}><AmountField compact value={j.labour || 0} title="মজুরি (প্রতিটি)" onChange={(v) => online(() => jobPost(id, 'labour', { labour_per_unit: v }), () => update((d) => { const x = d.jobs.find((y) => y.id === id); if ((x.labour || 0) !== v) x.entries.push({ t: stamp(), by: user, kind: 'start', qty: 0, text: 'মজুরি ' + tk(x.labour || 0) + ' › ' + tk(v) }); x.labour = v; x.unitCost = r2(x.bomCost + v); }))} /></span></div>
            <div className="row" style={{ padding: '10px 14px' }}><span>স্টকের খরচ<br /><span className="tiny muted">যন্ত্রাংশ {tk(j.bomCost)}{j.labour ? ' + মজুরি ' + tk(j.labour) : ''}</span></span><b>{tk(j.unitCost)}/টি</b></div>
            <div className="row" style={{ padding: '10px 14px' }}><span>আসল খরচ (এখন)<br /><span className="tiny muted">নষ্টসহ · শুধু দেখার জন্য</span></span><b style={{ color: 'var(--warn-t)' }}>{real != null ? tk(real) : '—'}/টি</b></div>
            {realEnd != null && realEnd !== real && <div className="row" style={{ padding: '10px 14px', background: 'var(--out-soft)' }}><span className="out">শেষ করলে<br /><span className="tiny">টিক বাকি / হাতে: {splitNow.other.map((x) => pById(db, x.pid).name + ' ' + bn(x.qty)).join(', ')}</span></span><b className="out">{tk(realEnd)}/টি</b></div>}
          </div>
          {warn && <div className="card cardpad" style={{ background: 'var(--out-soft)', borderColor: 'transparent' }}><div className="small out">আসল খরচ {tk(real)} — {warn} এর সমান বা বেশি</div><button className="mini" style={{ marginTop: 8 }} onClick={() => setPriceFor(true)}>দাম বদলান</button></div>}
        </>}

        <div className="sec">কী কী হলো</div>
        <div className="card" style={{ overflow: 'visible' }}>
          {groups.map((g) => (
            <div key={g.d}>
              <div className="mhead">{dayLabel(g.d)}</div>
              {g.rows.map((e, i) => { const [ic, tone, label] = JOB_ROW[e.kind] || JOB_ROW.start; const c = e.ref && checkOf(e.ref); return (
                <div key={i} className="row" style={{ padding: '9px 14px', borderTop: '1px solid var(--line)' }}>
                  <Circle n={ic} size={30} tone={tone} />
                  <span style={{ flex: 1, opacity: e.removed ? 0.5 : 1 }} className="small"><span style={{ textDecoration: e.removed ? 'line-through' : 'none' }}>{e.text || (e.kind === 'fail' && e.parts ? label + ' · ' + partsTxt(e.parts) : label + ' ' + bn(e.qty) + (e.pid ? ' · ' + pById(db, e.pid).name : ''))}</span>
                    {e.removed ? <><br /><span className="tiny muted">মুছেছেন {e.removed.by} · {bn(e.removed.t.slice(11))}</span></>
                      : c && <> <span className={c.ok ? 'tag g' : c.lost ? 'tag r' : 'tag'}>{c.ok ? 'মালিক পেয়েছেন ✓' : c.lost ? 'পাওয়া যায়নি' : 'মালিক দেখা বাকি'}</span></>}</span>
                  <span className="tiny muted" style={{ textAlign: 'right' }}>{e.by} {bn(e.t.slice(11))}
                    {canWork && (e.by === user || owner) && jobCanUndo(db, j, e) && <><br /><button className="mini" style={{ marginTop: 4, padding: '2px 8px', color: 'var(--out)' }} onClick={() => setUndo(e)}>মুছুন</button></>}</span>
                </div>); })}
            </div>
          ))}
        </div>
        <div style={{ height: 130 }} />
      </div>

      {canWork && <div className="bar" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-sec" style={{ flex: 1, fontSize: 14, minHeight: 44 }} onClick={() => { setAdd('made'); setN(1); setDupOk(false); }}>+ বানালাম</button>
        <button className="btn btn-sec" style={{ flex: 1, fontSize: 14, minHeight: 44 }} onClick={() => { setAdd('fail'); setFailForm({}); setDupOk(false); }}>+ নষ্ট</button>
        <button className="btn btn-sec" style={{ flex: 1, fontSize: 14, minHeight: 44 }} onClick={() => { setAdd('take'); setN(1); setDupOk(false); setPart(p.bom[0] && p.bom[0].pid); }}>+ যন্ত্রাংশ</button>
        <button className="btn btn-pri btn-full" onClick={() => setConfirm(true)}>জমা দিন</button>
      </div>}
      {owner && j.status === 'review' && <div className="bar">
        <button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setDecide('finish')}>শেষ</button>
        <button className="btn btn-pri" style={{ flex: 1, fontSize: 15 }} onClick={() => setDecide('partial')}>আংশিক অনুমোদন · স্টকে {bn(toStock)}</button>
      </div>}

      {add && <Sheet title={{ made: 'কয়টি বানালেন?', fail: 'কোন যন্ত্রাংশ নষ্ট হলো?', take: 'যন্ত্রাংশ' }[add]} onClose={() => setAdd(null)}>
        <div className="stack">
          {add === 'take' && <>
            <div className="seg">{[['take', 'আরো নিলাম'], ['return', 'ফেরত দিলাম']].map(([k, t]) => <button key={k} className={k === 'take' ? 'on' : ''} onClick={() => { if (k === 'return') { setAdd(null); setRetForm({}); } }}>{t}</button>)}</div>
            <div className="chips" style={{ flexWrap: 'wrap' }}>{p.bom.map((b) => <button key={b.pid} className={part === b.pid ? 'on' : ''} onClick={() => setPart(b.pid)}>{pById(db, b.pid).name}</button>)}</div>
          </>}
          {add === 'fail' ? <>
            <div className="card list">{p.bom.map((b) => { const h = Math.max(0, held[b.pid] || 0); return (
              <div key={b.pid} className="row" style={{ padding: '10px 14px' }}><span style={{ flex: 1 }}>{pById(db, b.pid).name}<br /><span className="tiny muted">হাতে {bn(h)}</span></span><Stepper value={failForm[b.pid] || 0} onChange={(v) => { setFailForm({ ...failForm, [b.pid]: v }); setDupOk(false); }} min={0} max={h} /></div>); })}</div>
            <div className="small muted">শুধু যেটা নষ্ট সেটা লিখুন — বাকি যন্ত্রাংশ আপনার হাতেই থাকবে। নষ্ট মাল মালিককে দিন, টিক দিলে “নষ্ট মালে” যাবে।</div>
            <div className="card cardpad small" style={{ background: 'var(--bg)' }}>লেখার পর: নষ্ট যন্ত্রাংশ <b className="out">{bn(failedCount(j) + failList.reduce((a, x) => a + x.qty, 0))}টি</b></div>
          </> : <>
            {add === 'made' && <div className="tiny muted">হাতের যন্ত্রাংশে আর {bn(room)}টি হবে</div>}
            <div className="row"><span className="b">কয়টি?</span><Stepper value={n} onChange={(v) => { setN(v); setDupOk(false); }} min={1} max={9999} /></div>
            {add === 'made' && <div className="card cardpad small" style={{ background: 'var(--bg)' }}>লেখার পর: বানানো <b>{bn(j.made + n)}/{bn(j.target)}</b>
              {j.made + n > j.target && <div className="tiny" style={{ color: 'var(--warn-t)' }}>লক্ষ্যের চেয়ে বেশি হবে</div>}</div>}
          </>}
          {dupOk && <div className="warn"><Ic n="warn" s={18} />একই লেখা এইমাত্র হয়েছে — আবার লিখবেন? নিশ্চিত হলে আবার চাপুন।</div>}
          <button className="btn btn-pri btn-full" onClick={doAdd}>{dupOk ? 'হ্যাঁ, আবার লিখুন' : 'লিখে রাখুন'}</button>
        </div>
      </Sheet>}
      {retForm && <Sheet title="যন্ত্রাংশ ফেরত দিলাম" onClose={() => setRetForm(null)}>
        <div className="stack">
          <div className="card list">{p.bom.map((b) => { const h = Math.max(0, held[b.pid] || 0); return (
            <div key={b.pid} className="row" style={{ padding: '10px 14px' }}><span style={{ flex: 1 }}>{pById(db, b.pid).name}<br /><span className="tiny muted">হাতে {bn(h)}</span></span><Stepper value={retForm[b.pid] || 0} onChange={(v) => setRetForm({ ...retForm, [b.pid]: v })} min={0} max={h} /></div>); })}</div>
          <div className="tiny muted">মালিক হাতে পেয়ে টিক দিলে তবেই স্টকে যাবে।</div>
          <button className="btn btn-pri btn-full" onClick={doReturn}>ফেরত দিলাম</button>
        </div>
      </Sheet>}
      {confirm && <Sheet title="জমা দেবেন?" onClose={() => setConfirm(false)}>
        <div className="stack">
          <div className="grid3"><Stat v={bn(j.made)} t="বানানো" /><Stat v={bn(failedCount(j))} t="নষ্ট যন্ত্রাংশ" cls="out" /><Stat v={bn(j.target)} t="লক্ষ্য" /></div>
          {Object.values(held).some((q) => q > 0) && <div className="warn" style={{ display: 'block' }}><b>হাতে এখনো যন্ত্রাংশ আছে</b><br />{Object.entries(held).filter(([, q]) => q > 0).map(([pid, q]) => pById(db, pid).name + ' ' + bn(q) + 'টি').join(' · ')}<br />কাজ চলবে তো রেখে দিন, শেষ হলে ফেরত দিন।</div>}
          <div className="small muted">জমা দিলে মালিক দেখবেন — তখন বদলানো যাবে না।</div>
          <button className="btn btn-pri btn-full" onClick={submit}>জমা দিন</button>
          {Object.values(held).some((q) => q > 0) && <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => { setConfirm(false); setRetForm({}); }}>আগে যন্ত্রাংশ ফেরত দিন</button>}
        </div>
      </Sheet>}
      {decide && <Sheet title={decide === 'partial' ? 'আংশিক অনুমোদন' : 'শেষ'} onClose={() => setDecide(null)}>
        <div className="stack">
          <div className="card cardpad small">{bn(toStock)}টি {p.name} স্টকে উঠবে{decide === 'partial' ? '' : ' · কাজ বন্ধ হবে'}
            {pend.length > 0 && decide === 'partial' && <><br /><span className="tiny muted">টিক না দেওয়া ফেরত/নষ্ট মাল পরে টিক দিতে পারবেন</span></>}
            {decide === 'partial' && <><br /><span className="tiny muted">হাতে থাকা যন্ত্রাংশ {j.by}এর কাছেই থাকবে, কাজ চলবে</span></>}</div>
          {decide === 'finish' && finishMiss.length > 0 && <div className="card cardpad small" style={{ background: 'var(--out-soft)', borderColor: 'transparent', color: 'var(--out)' }}>ফেরত আসেনি: {finishMiss.map((x) => pById(db, x.pid).name + ' ' + bn(x.qty)).join(', ')} ({tk(r2(finishMiss.reduce((a, x) => a + x.value, 0)))}) → মাল তৈরির খরচ</div>}
          {decide === 'partial' && <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="নোট (ঐচ্ছিক) — যেমন: বাকি ৭টা কালকের মধ্যে" aria-label="নোট" />}
          {warnFor(costFor(decide)) ? <>
            <div className="warn" style={{ display: 'block' }}><b>আসল খরচ {tk(costFor(decide))}</b> — {warnFor(costFor(decide))} এর সমান বা বেশি। চাইলে এখনই দাম বদলান।</div>
            <div className="grid2"><AmountField places={4} label="পাইকারি দাম" value={newWs ?? p.ws} onChange={setNewWs} /><AmountField places={4} label="কমপক্ষে খুচরা" value={newMin ?? p.min} onChange={setNewMin} /></div>
            <button className="btn btn-pri btn-full" onClick={() => { const ws = newWs ?? p.ws; const mn = newMin ?? p.min; qPrice(p, ws, mn); update((d) => { const x = pById(d, p.id);
              if (x.ws !== ws) { d.priceLog.push({ date: today(), pid: p.id, field: 'ws', from: x.ws, to: ws, by: user, logged: true }); logTo(x, 'পাইকারি দাম ' + tk(x.ws) + ' › ' + tk(ws) + ' (কাজ #' + dn(j.no) + ')'); }
              if (x.min !== mn) { d.priceLog.push({ date: today(), pid: p.id, field: 'min', from: x.min, to: mn, by: user, logged: true }); logTo(x, 'কমপক্ষে দাম ' + tk(x.min) + ' › ' + tk(mn) + ' (কাজ #' + dn(j.no) + ')'); }
              x.ws = ws; x.min = mn; }); setNewWs(null); setNewMin(null); doDecide(); }}>নতুন দামসহ স্টকে তুলুন</button>
            <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => { setNewWs(null); setNewMin(null); doDecide(); }}>আগের দামই থাক</button>
          </> : <button className={'btn btn-full ' + (decide === 'partial' ? 'btn-pri' : 'btn-danger')} onClick={doDecide}>{decide === 'partial' ? 'স্টকে তুলুন, চলছে-তে পাঠান' : 'স্টকে তুলুন, কাজ শেষ'}</button>}
        </div>
      </Sheet>}
      {tickAsk && <Sheet title={tickAsk.ok ? 'ভুল টিক — ফিরিয়ে নেবেন?' : 'হাতে পেয়েছেন?'} onClose={() => setTickAsk(null)}>
        <div className="stack">
          <div className="card cardpad">{checkLabel(tickAsk)}<br /><span className="tiny muted">লিখেছেন {tickAsk.by} · {bn(tickAsk.t.slice(11))}</span></div>
          <div className="small muted">{tickAsk.ok ? (tickAsk.kind === 'return' ? 'যন্ত্রাংশ স্টক থেকে বেরিয়ে আবার “দেখা বাকি” হবে।' : 'নষ্ট মাল থেকে বেরিয়ে আবার “দেখা বাকি” হবে।') : (tickAsk.kind === 'return' ? 'যন্ত্রাংশ স্টকে যাবে।' : 'যন্ত্রাংশ “নষ্ট মালে” যাবে।')}</div>
          <div className="grid2">
            <button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setTickAsk(null)}>না</button>
            <button className={'btn ' + (tickAsk.ok ? 'btn-danger' : 'btn-pri')} onClick={() => { const c = tickAsk; online(async (fresh) => jobPost(id, 'checks/' + (await checkIdOf(db, fresh, j, c)) + '/' + (c.ok ? 'untick' : 'tick'), {}), () => { update((d) => { const x = d.jobs.find((y) => y.id === id); if (c.ok) jobUntick(d, x, c.id); else jobTick(d, x, c.id); }); setTickAsk(null); say(c.ok ? 'টিক ফিরিয়ে নেওয়া হলো' : 'পেয়েছি — লেখা হলো'); }); }}>{tickAsk.ok ? 'হ্যাঁ, ফিরিয়ে নিন' : 'হ্যাঁ, পেয়েছি'}</button>
          </div>
        </div>
      </Sheet>}
      {found !== null && j.lost && j.lost[found] && <Sheet title="পরে পেলাম" onClose={() => setFound(null)}>
        <div className="stack">
          <div className="small">{pById(db, j.lost[found].pid).name} — {j.lost[found].kind === 'fail' ? 'নষ্ট মালে যাবে' : 'স্টকে ফিরবে'}, মাল তৈরির খরচ কমবে।</div>
          <div className="row"><span className="b">কয়টি পেলেন?</span><Stepper value={foundQty} onChange={setFoundQty} min={1} max={j.lost[found].qty - (j.lost[found].found || 0)} /></div>
          <button className="btn btn-pri btn-full" onClick={() => { const row = j.lost[found]; online(() => jobPost(id, 'found', { id: uuid(), part_id: row.pid, broken: row.kind === 'fail', qty: foundQty }), () => { update((d) => { jobFoundLater(d, d.jobs.find((y) => y.id === id), found, foundQty); }); setFound(null); say('পেয়েছি — খরচ কমলো'); }); }}>রাখুন</button>
        </div>
      </Sheet>}
      {undo && <Sheet title="এই লেখা মুছবেন?" onClose={() => setUndo(null)}>
        <div className="stack">
          <div className="card cardpad small">{undo.text || (JOB_ROW[undo.kind] || JOB_ROW.start)[2] + ' ' + bn(undo.qty) + (undo.pid ? ' · ' + pById(db, undo.pid).name : '')} · {undo.by} {bn(undo.t.slice(11))}</div>
          <div className="tiny muted">{undo.kind === 'take' ? 'নেওয়া যন্ত্রাংশ স্টকে ফিরবে।' : 'হিসাব থেকে বাদ যাবে।'} লেখাটি কেটে দেওয়া অবস্থায় থাকবে, কে মুছলো তা দেখা যাবে।</div>
          <button className="btn btn-danger btn-full" onClick={() => { if (SERVER) enqueue({ path: '/jobs/' + id + '/entries/' + undo.id + '/remove', uses: [id, undo.id], label: 'কাজ ' + dn(j.no) + ' · লেখা মুছলাম', body: { reason: 'ভুল লেখা', business_date: today() } }); update((d) => { jobUndo(d, d.jobs.find((y) => y.id === id), undo.id); }); setUndo(null); say('মুছে দেওয়া হলো'); }}>হ্যাঁ, মুছুন</button>
        </div>
      </Sheet>}
      {priceFor && <PriceFix p={p} onClose={() => setPriceFor(false)} />}
      {reassign && <Sheet title="এই কাজ কাকে দেবেন?" onClose={() => setReassign(false)}>
        <div className="stack">
          <div className="small muted">হাতে থাকা যন্ত্রাংশ আর বাকি কাজ নতুন জনের কাছে যাবে। আগের লেখা সব থাকবে।</div>
          <div className="card list">{makersOf(db).filter((u) => u.id !== j.byId).map((u) => <button key={u.id} className="li" onClick={() => online(() => jobPost(id, 'reassign', { maker_staff_id: u.id }), () => { update((d) => { const x = d.jobs.find((y) => y.id === id); x.entries.push({ t: stamp(), by: user, kind: 'start', qty: 0, text: 'কাজ দিলেন ' + x.by + ' → ' + u.name }); x.byId = u.id; x.by = u.name; }); setReassign(false); say(u.name + 'কে দেওয়া হলো'); })}><span className="ava">{u.name.slice(0, 2)}</span><span className="b">{u.name}{u.role === 'owner' ? ' (আমি)' : ''}</span></button>)}</div>
        </div>
      </Sheet>}
    </>
  );
}
// Selling below what it cost: a warning only, never a block.
function LossWarn({ cost, ws, min }) {
  const low = [ws < cost && 'পাইকারি', min < cost && 'কমপক্ষে'].filter(Boolean);
  if (!cost || !low.length) return null;
  return <div className="warn"><Ic n="warn" s={18} />{low.join(' আর ')} দাম কেনা দাম {tk(cost)} এর নিচে — এই দামে বেচলে লস হবে।</div>;
}
// ---------- server mode: prices, GRN, supplier payments (step 2e-1, queued) ----------
function qPrice(p, ws, mn) {
  if (!SERVER) return;
  const body = { ...(p.ws !== ws ? { ws_price: ws } : {}), ...(p.min !== mn ? { min_price: mn } : {}) };
  if (Object.keys(body).length) enqueue({ method: 'PATCH', path: '/products/' + p.id, uses: [p.id], label: 'দাম বদল · ' + p.name, body });
}
function qSupplierPay(id, sid, amount, grnId, name) {
  if (!SERVER) return;
  enqueue({ path: '/supplier-payments', makes: [id], uses: [sid, grnId], label: 'সাপ্লায়ারকে দিলাম · ' + (name || '') + ' · ' + tk(amount),
    body: { id, business_date: today(), supplier_id: sid, ...(grnId ? { grn_id: grnId } : {}), amount } });
}

function PriceFix({ p, onClose }) {
  const { update, say, user } = useApp();
  const [ws, setWs] = useState(p.ws); const [mn, setMn] = useState(p.min);
  return (
    <Sheet title={p.name + ' — দাম বদলান'} onClose={onClose}>
      <div className="stack">
        <div className="grid2"><AmountField places={4} label="পাইকারি দাম" value={ws} onChange={setWs} /><AmountField places={4} label="কমপক্ষে খুচরা" value={mn} onChange={setMn} /></div>
        <LossWarn cost={p.cost} ws={ws} min={mn} />
        <button className="btn btn-pri btn-full" onClick={() => { qPrice(p, ws, mn); update((d) => { const x = pById(d, p.id);
          if (x.ws !== ws) { d.priceLog.push({ date: today(), pid: p.id, field: 'ws', from: x.ws, to: ws, by: user, logged: true }); logTo(x, 'পাইকারি দাম ' + tk(x.ws) + ' › ' + tk(ws)); }
          if (x.min !== mn) { d.priceLog.push({ date: today(), pid: p.id, field: 'min', from: x.min, to: mn, by: user, logged: true }); logTo(x, 'কমপক্ষে দাম ' + tk(x.min) + ' › ' + tk(mn)); }
          x.ws = ws; x.min = mn; }); say('নতুন দাম রাখা হলো'); onClose(); }}>নতুন দাম রাখুন</button>
      </div>
    </Sheet>
  );
}
// Owner overview inside মাল তৈরি: filter by date, person, product.
function jobStats(db, f) {
  const [from, to] = dateRange(f.dt);
  const rows = [];
  (db.jobs || []).forEach((j) => j.entries.forEach((e) => { const d0 = e.t.slice(0, 10); if (!e.removed && (e.kind === 'made' || e.kind === 'fail') && d0 >= from && d0 <= to && (!f.who || j.byId === f.who) && (!f.pid || j.pid === f.pid)) {
    const val = e.kind === 'fail' ? r2((e.parts || []).reduce((a, x) => a + x.qty * pById(db, x.pid).cost, 0)) : r2(e.qty * j.bomCost);
    rows.push({ ...e, date: d0, pid: j.pid, byId: j.byId, person: j.by, bomCost: j.bomCost, labour: j.labour, val }); } }));
  const made = rows.filter((r) => r.kind === 'made').reduce((a, r) => a + r.qty, 0);
  const failed = rows.filter((r) => r.kind === 'fail').reduce((a, r) => a + r.qty, 0);
  const lost = r2(rows.filter((r) => r.kind === 'fail').reduce((a, r) => a + r.val, 0));
  const partsCost = r2(rows.reduce((a, r) => a + r.val, 0));
  const missing = r2((db.jobs || []).filter((j) => j.status === 'done' && j.lostValue && (!f.who || j.byId === f.who) && (!f.pid || j.pid === f.pid) && (j.doneAt || '').slice(0, 10) >= from && (j.doneAt || '').slice(0, 10) <= to).reduce((a, j) => a + j.lostValue, 0));
  const labour = rows.filter((r) => r.kind === 'made').reduce((a, r) => a + r.qty * (r.labour || 0), 0);
  return { rows, made, failed, partsCost, lost, missing, avgReal: made ? r2((partsCost + missing + labour) / made) : 0, rate: partsCost ? Math.round((lost / partsCost) * 100) : 0 };
}
function JobFilters({ f, setF }) {
  const { db } = useApp();
  const [pp, setPp] = useState(false); const [wp, setWp] = useState(false);
  const makers = db.staff.filter((u) => (db.jobs || []).some((j) => j.byId === u.id));
  return (
    <>
      <DateFilter value={f.dt} onChange={(dt) => setF({ ...f, dt })} />
      <div className="chips">
        {makers.length <= 5 ? <>
          <button className={!f.who ? 'on' : ''} onClick={() => setF({ ...f, who: null })}>সবাই</button>
          {makers.map((u) => <button key={u.id} className={f.who === u.id ? 'on' : ''} onClick={() => setF({ ...f, who: u.id })}>{u.name}</button>)}
        </> : <button className={f.who ? 'on' : ''} onClick={() => setWp(true)}>{f.who ? db.staff.find((u) => u.id === f.who).name : 'সব কারিগর'} ▾</button>}
        <button className={f.pid ? 'on' : ''} onClick={() => setPp(true)} style={{ marginLeft: 'auto' }}>{f.pid ? pById(db, f.pid).name : 'সব মাল'} ▾</button>
        {f.pid && <button onClick={() => setF({ ...f, pid: null })}>সরান</button>}
      </div>
      {pp && <ProductPicker title="কোন মাল?" filter={(x) => x.type === 'assembled'} onClose={() => setPp(false)} onPick={(x) => { setF({ ...f, pid: x.id }); setPp(false); }} />}
      {wp && <Sheet title="কারিগর বাছুন" onClose={() => setWp(false)}><div className="card list">
        <button className="li" onClick={() => { setF({ ...f, who: null }); setWp(false); }}><span className="b">সবাই</span></button>
        {makers.map((u) => <button key={u.id} className="li" onClick={() => { setF({ ...f, who: u.id }); setWp(false); }}><span className="ava">{u.name.slice(0, 2)}</span><span className="b">{u.name}</span></button>)}
      </div></Sheet>}
    </>
  );
}
function StatGrid({ st }) {
  return (
    <>
      <div className="grid3">
        <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num" style={{ fontSize: 20 }}>{bn(st.made)}</div><div className="tiny muted">বানানো</div></div>
        <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className={'num' + (st.rate >= 10 ? ' out' : '')} style={{ fontSize: 20 }}>{bn(st.rate)}%</div><div className="tiny muted">নষ্টের হার</div></div>
        <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num" style={{ fontSize: 20 }}>{tk(st.avgReal)}</div><div className="tiny muted">গড় আসল খরচ</div></div>
      </div>
      <div className="grid2">
        <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num" style={{ fontSize: 18 }}>{tk(st.partsCost)}</div><div className="tiny muted">যন্ত্রাংশ খরচ</div></div>
        <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num out" style={{ fontSize: 18 }}>{tk(st.lost)}</div><div className="tiny muted">নষ্টে গেল</div></div>
      </div>
      {st.missing > 0 && <div className="card cardpad row small"><span>হারানো যন্ত্রাংশ (মাল তৈরির খরচ)</span><b className="out">{tk(st.missing)}</b></div>}
    </>
  );
}
function JobReport() {
  const { db, go } = useApp();
  const [f, setF] = useState({ dt: { k: '7' }, who: null, pid: null });
  const st = jobStats(db, f);
  const people = {};
  st.rows.forEach((r) => { const x = (people[r.byId] = people[r.byId] || { name: r.person, made: 0, lost: 0, used: 0 }); x.used += r.val; if (r.kind === 'made') x.made += r.qty; else x.lost += r.val; });
  return (
    <>
      <JobFilters f={f} setF={setF} />
      <StatGrid st={st} />
      <div className="card list">
        {!Object.keys(people).length && <div className="empty">এই সময়ে কিছু বানানো হয়নি</div>}
        {Object.entries(people).map(([uid0, x]) => { const rate = x.used ? Math.round((x.lost / x.used) * 100) : 0; return (
          <button key={uid0} className="li" onClick={() => go('jobPerson', { who: uid0, f })}>
            <span className="ava">{x.name.slice(0, 2)}</span>
            <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{x.name}</span><span className="tiny muted">{bn(x.made)} বানানো · নষ্ট <span className={rate >= 10 ? 'out' : ''}>{tk(r2(x.lost))} ({bn(rate)}%)</span></span></span>
            <Ic n="next" s={18} />
          </button>); })}
      </div>
    </>
  );
}
function JobPerson({ who, f: initF }) {
  const { db } = useApp();
  const [f, setF] = useState({ ...(initF || { dt: { k: '7' }, pid: null }), who });
  const st = jobStats(db, f);
  const u = db.staff.find((x) => x.id === who);
  const days = {}; const prods = {};
  st.rows.forEach((r) => { const d0 = (days[r.date] = days[r.date] || { made: 0, failed: 0, prods: {} }); const pr = (prods[r.pid] = prods[r.pid] || { made: 0, failed: 0 });
    if (r.kind === 'made') { d0.made += r.qty; pr.made += r.qty; d0.prods[r.pid] = (d0.prods[r.pid] || 0) + r.qty; } else { d0.failed += r.val; pr.failed += r.val; } });
  const dayList = Object.entries(days).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const [shown, sentinel, more] = usePaged('jp:' + who + JSON.stringify(f), dayList.length);
  return (
    <>
      <Header title={u ? u.name : 'কারিগর'} sub="দিন অনুযায়ী তৈরি" />
      <div className="pad stack">
        <JobFilters f={f} setF={(x) => setF({ ...x, who })} />
        <StatGrid st={st} />
        <div className="sec">দিন অনুযায়ী</div>
        <div className="card list">
          {!dayList.length && <div className="empty">এই সময়ে কিছু নেই</div>}
          {dayList.slice(0, shown).map(([d0, x]) => (
            <div key={d0} className="row" style={{ padding: '10px 14px' }}>
              <span style={{ flex: 1 }}>{dayLabel(d0)}<br /><span className="tiny muted">{Object.entries(x.prods).map(([pid, q]) => pById(db, pid).name + ' ' + bn(q)).join(' · ') || '—'}</span></span>
              <span><b>{bn(x.made)}</b> <span className={x.failed ? 'tag r' : 'tag n'}>নষ্ট {tk(r2(x.failed))}</span></span>
            </div>))}
        </div>
        <PageFoot shown={shown} total={dayList.length} sentinel={sentinel} more={more} />
        <div className="sec">মাল অনুযায়ী</div>
        <div className="card list">{Object.entries(prods).map(([pid, x]) => <div key={pid} className="row small" style={{ padding: '10px 14px' }}><span>{pById(db, pid).name}</span><span>{bn(x.made)} · নষ্ট {tk(r2(x.failed))}</span></div>)}</div>
      </div>
    </>
  );
}

/* ================= BUYERS & LINES ================= */
function readPhoto(file, done) {
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const s = 160; const cv = document.createElement('canvas'); cv.width = s; cv.height = s;
      const k = Math.max(s / img.width, s / img.height); const w = img.width * k; const h = img.height * k;
      cv.getContext('2d').drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
      done(cv.toDataURL('image/jpeg', 0.72));
    };
    img.src = r.result;
  };
  r.readAsDataURL(file);
}
function LineChips({ value, onChange, all = true, canAdd }) {
  const { db, update, say, can, online } = useApp();
  const [add, setAdd] = useState(false); const [name, setName] = useState('');
  return (
    <>
      <div className="chips">
        <button className={!value ? 'on' : ''} onClick={() => onChange('')}>{all ? 'সব লাইন' : 'লাইন নেই'}</button>
        {db.lines.map((l) => <button key={l.id} className={value === l.id ? 'on' : ''} onClick={() => onChange(l.id)}>{l.name}</button>)}
        {canAdd && can('lines') && <button onClick={() => setAdd(true)}>+ নতুন লাইন</button>}
      </div>
      {add && <Sheet title="নতুন লাইন" onClose={() => setAdd(false)}>
        <div className="stack"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="চরফ্যাশন লাইন" aria-label="লাইনের নাম" />
          <button className="btn btn-pri btn-full" onClick={() => { if (!name.trim()) { say('নাম দিন'); return; } const id = uid('l'); const nm = name.trim(); online(() => api('/lines', { method: 'POST', body: { id, name: nm } }), () => { update((d) => { const l = { id, name: nm, log: [] }; logTo(l, 'নতুন লাইন তৈরি হলো'); d.lines.push(l); }); onChange(id); setName(''); setAdd(false); }); }}>রাখুন</button></div>
      </Sheet>}
    </>
  );
}
const digits = (x) => (x || '').replace(/\D/g, '');
const matchBuyer = (c, q) => !q || c.name.includes(q) || (digits(q) && (digits(c.phone).includes(digits(q)) || digits(c.wa).includes(digits(q))));

function CustomerForm({ init, kind = 'b2b', quick, onClose, onSave }) {
  const { say } = useApp();
  const [f, setF] = useState(() => (init ? { ...init } : { name: '', phone: '', wa: '', sameWa: true, kind, line: '', address: '', photo: null, limit: 0, payDay: '' }));
  const [more, setMore] = useState(!quick || !!init);
  const fileRef = useRef(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = () => { if (!f.name.trim()) { say('দোকানের নাম দিন'); return; } onSave({ ...f, name: f.name.trim(), wa: f.sameWa ? f.phone : f.wa }); };
  return (
    <Sheet title={init ? 'তথ্য বদলান' : quick ? 'নতুন দোকান' : 'নতুন কাস্টমার'} onClose={onClose}>
      <div className="stack">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button className="ph" style={{ width: 64, height: 64, borderRadius: 999, border: '1.5px dashed var(--brand)', overflow: 'hidden', padding: 0 }} onClick={() => fileRef.current && fileRef.current.click()} aria-label="ছবি দিন">
            {f.photo ? <img src={f.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Ic n="cam" s={26} />}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && readPhoto(e.target.files[0], (u) => set('photo', u))} />
          <label className="lbl" style={{ flex: 1 }}>নাম (দরকারি)<input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="রহমান টেলিকম" /></label>
        </div>
        <label className="lbl">মোবাইল নম্বর<input className="input" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="01XXX-XXXXXX" /></label>
        <label className="row small" style={{ justifyContent: 'flex-start', gap: 10 }}><input type="checkbox" checked={f.sameWa} onChange={(e) => set('sameWa', e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--brand)' }} />হোয়াটসঅ্যাপ নম্বর মোবাইল নম্বরই</label>
        {!f.sameWa && <label className="lbl">হোয়াটসঅ্যাপ নম্বর<input className="input" inputMode="tel" value={f.wa} onChange={(e) => set('wa', e.target.value)} /></label>}
        <div className="lbl">লাইন<LineChips value={f.line} onChange={(v) => set('line', v)} all={false} canAdd /></div>
        {!more && <button className="mini" onClick={() => setMore(true)}><Ic n="plus" s={16} />আরো তথ্য (ঠিকানা, ধরন)</button>}
        {more && <>
          <label className="lbl">ঠিকানা<input className="input" value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="দোকান নং, মার্কেট, রোড" /></label>
          <div className="seg">{[['b2b', 'দোকান (পাইকারি)'], ['b2c', 'ব্যক্তি']].map(([k, t]) => <button key={k} className={f.kind === k ? 'on' : ''} onClick={() => set('kind', k)}>{t}</button>)}</div>
        </>}
        <div className="tiny muted">নাম ছাড়া বাকি সব পরে দিলেও হবে।</div>
        <button className="btn btn-pri btn-full" onClick={save}>রাখুন</button>
      </div>
    </Sheet>
  );
}
// Search sheet for many shops: name / phone search, লাইন filter, recent first, add on the spot.
function BuyerPicker({ onPick, onClose, walkIn, kinds = ['b2b', 'b2c'] }) {
  const { db, update, say } = useApp();
  const [q, setQ] = useState(''); const [line, setLine] = useState(''); const [add, setAdd] = useState(false);
  const pool = db.customers.filter((c) => kinds.includes(c.kind));
  const recent = db.recentBuyers.map((id) => cById(db, id)).filter((c) => c && kinds.includes(c.kind)).slice(0, 3);
  const list = pool.filter((c) => (!line || c.line === line) && matchBuyer(c, q.trim()));
  const [shown, sentinel, more] = usePaged('bp:' + line + q, list.length);
  const pick = (c) => { update((d) => { d.recentBuyers = [c.id, ...d.recentBuyers.filter((x) => x !== c.id)].slice(0, 6); }, true); onPick(c); };
  const Row = ({ c }) => (
    <button className="li" onClick={() => pick(c)}>
      <Ava c={c} />
      <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c.name}</span><span className="tiny muted">{c.phone ? bn(c.phone) : 'নম্বর নেই'}{c.line ? ' · ' + lineName(db, c.line) : ''}</span></span>
      {customerDue(db, c.id) > 0 && <span className="small out">{tk(customerDue(db, c.id))}</span>}
    </button>
  );
  if (add) return <CustomerForm quick onClose={() => setAdd(false)} onSave={(v) => { const c = { ...v, id: uid('c'), openingDue: 0, log: [] }; update((d) => { const x = { ...c, log: [] }; logTo(x, 'নতুন দোকান যোগ হলো'); d.customers.push(x); qCustomer(c.id, null, x); }); say(c.name + ' যোগ হলো'); pick(c); }} />;
  return (
    <Sheet title="দোকান বাছুন" onClose={onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <SearchBox value={q} onChange={setQ} placeholder="নাম বা মোবাইল নম্বর" />
        <LineChips value={line} onChange={setLine} />
        <div className="card list" style={{ maxHeight: '46vh', overflow: 'auto' }}>
          {walkIn && !q && !line && <button className="li" onClick={() => onPick(null)}><Ava c={null} /><span className="b" style={{ flex: 1 }}>সাধারণ কাস্টমার</span></button>}
          {!q && !line && recent.length > 0 && <><div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সম্প্রতি</div>{recent.map((c) => <Row key={'r' + c.id} c={c} />)}<div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সব ({bn(pool.length)})</div></>}
          {list.slice(0, shown).map((c) => <Row key={c.id} c={c} />)}
          {!list.length && <div className="empty">পাওয়া যায়নি — নতুন দোকান যোগ করুন</div>}
          <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
        </div>
        <button className="btn btn-sec btn-full" onClick={() => setAdd(true)}><Ic n="plus" />নতুন দোকান যোগ করুন</button>
      </div>
    </Sheet>
  );
}
function BuyerRows({ list, pkey }) {
  const { db, go } = useApp();
  const [shown, sentinel, more] = usePaged(pkey, list.length);
  return (
    <>
      <div className="card list">
        {list.slice(0, shown).map(({ c, due }) => (
          <button key={c.id} className="li" onClick={() => go('customer', { cid: c.id })}>
            <Ava c={c} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="b" style={{ display: 'block' }}>{c.name}</span>
              <span className="tiny muted">{c.line ? lineName(db, c.line) : 'লাইন নেই'}{c.limit ? ' · সীমা ' + tk(c.limit) : ''}</span>
              {c.limit > 0 && <div className="barline" style={{ marginTop: 5 }}><div style={{ width: Math.min(100, (due / c.limit) * 100) + '%', background: due > c.limit ? 'var(--out)' : due / c.limit > 0.8 ? 'var(--warn-line)' : 'var(--brand)' }} /></div>}
            </span>
            {due < 0 ? <span className="b in" style={{ textAlign: 'right' }}>{tk(-due)}<br /><span className="tiny">অগ্রিম</span></span> : <span className={'b ' + (due > 0 ? 'out' : 'muted')}>{due > 0 ? tk(due) : '৳০'}</span>}
          </button>
        ))}
        {!list.length && <div className="empty">কেউ নেই</div>}
      </div>
      <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
    </>
  );
}
function Khata() {
  const { db, update, say } = useApp();
  const [tab, setTab] = useState('b2b'); const [add, setAdd] = useState(false); const [q, setQ] = useState(''); const [line, setLine] = useState('');
  const list = db.customers.filter((c) => c.kind === tab && (!line || c.line === line) && matchBuyer(c, q.trim())).map((c) => ({ c, due: customerDue(db, c.id) })).sort((a, b) => b.due - a.due);
  const total = db.customers.filter((c) => c.kind === tab).reduce((a, c) => a + customerDue(db, c.id), 0);
  return (
    <>
      <Header title="বাকি খাতা" sub={'মোট পাবো ' + tk(total)} noBack right={<button className="mini" onClick={() => setAdd(true)}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <div className="seg">{[['b2b', 'দোকান (বায়ার)'], ['b2c', 'ব্যক্তি']].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        <SearchBox value={q} onChange={setQ} placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন" />
        {tab === 'b2b' && <LineChips value={line} onChange={setLine} />}
        <BuyerRows list={list} pkey={'kh:' + tab + line + q} />
      </div>
      {add && <CustomerForm kind={tab} onClose={() => setAdd(false)} onSave={(c) => { const id = uid('c'); update((d) => { const x = { ...c, id, openingDue: 0, log: [] }; logTo(x, 'নতুন কাস্টমার যোগ হলো'); d.customers.push(x); qCustomer(id, null, x); }); say(c.name + ' খাতায় উঠলো'); setAdd(false); }} />}
    </>
  );
}
function Customer({ cid }) {
  const { db, update, say, owner, user, go, can, me } = useApp();
  const c = cById(db, cid);
  const [pay, setPay] = useState(false); const [lim, setLim] = useState(false); const [edit, setEdit] = useState(false);
  if (!c) return <><Header title="খাতা" /><div className="empty">পাওয়া যায়নি</div></>;
  const due = customerDue(db, cid); const rows = ledger(db, cid);
  const remind = () => openWhatsApp('আসসালামু আলাইকুম ' + c.name + ',\n' + db.settings.shop + ' এ আপনার বাকি ' + tk(due) + '।' + (c.payDay ? ' ' + c.payDay + ' দিনে' : ' সুবিধামতো সময়ে') + ' দিয়ে দিলে উপকার হয়। ধন্যবাদ।', waOf(c));
  return (
    <>
      <Header title={c.name} sub={(c.kind === 'b2b' ? 'দোকান' : 'ব্যক্তি') + (c.line ? ' · ' + lineName(db, c.line) : '')} right={<button className="iconbtn" onClick={() => setEdit(true)} aria-label="তথ্য বদলান"><Ic n="edit" /></button>} />
      <div className="pad stack">
        <div className="card cardpad" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Ava c={c} size={60} />
          <div style={{ flex: 1, minWidth: 0 }} className="small">
            <div>{c.phone ? <><Ic n="phone" s={15} /> {bn(c.phone)}</> : <span className="muted">মোবাইল নেই</span>}</div>
            {waOf(c) && <div><Ic n="wa" s={15} /> {bn(waOf(c))}{c.sameWa ? <span className="muted"> (একই)</span> : ''}</div>}
            {c.address && <div className="muted">{c.address}</div>}
          </div>
        </div>
        <div className="card cardpad">
          <div className="small muted">মোট বাকি</div>
          <div className={'num ' + (due > 0 ? 'out' : 'in')} style={{ fontSize: 30 }}>{tk(Math.max(0, due))}</div>
          {due < 0 && <div className="tag g" style={{ marginTop: 4 }}>অগ্রিম আছে {tk(-due)} · পরের বিলে কাটবে</div>}
          {coming(db, cid) > 0 && <div className="small" style={{ color: 'var(--warn-t)' }}>আসছে: {tk(coming(db, cid))} — পৌঁছালে বাকিতে যোগ হবে</div>}
          {c.limit > 0 && <><div className="barline" style={{ marginTop: 8 }}><div style={{ width: Math.min(100, (due / c.limit) * 100) + '%', background: due > c.limit ? 'var(--out)' : 'var(--brand)' }} /></div>
            <div className="tiny muted" style={{ marginTop: 4 }}>সীমা {tk(c.limit)} · {due > c.limit ? 'সীমা পার হয়েছে' : 'আর ' + tk(r2(c.limit - due)) + ' দেওয়া যাবে'}</div></>}
          {owner && c.kind === 'b2b' && <button className="mini soft" style={{ marginTop: 8 }} onClick={() => setLim(true)}>{c.limit ? 'সীমা বদল' : 'বাকির সীমা দিন'}</button>}
        </div>
        <LedgerTable pkey={'c' + cid} rows={rows} cols={['জমা', 'বাকি']} totalLabel="মোট বাকি" total={due} onRow={(r) => r.memo && go('bill', { no: r.memo })} />
        <div className="tiny muted">মেমোর লাইনে চাপ দিলে মেমো আর তার ইতিহাস খুলবে।</div>
        <History src={{ k: 'customer', id: cid }} title="কাস্টমারের তথ্যে কে কী করলো" />
        <div style={{ height: 70 }} />
      </div>
      <div className="bar">
        {can('collect') && <button className="btn btn-pri" style={{ flex: 1.2 }} onClick={() => setPay(true)}><Ic n="plus" />টাকা পেলাম</button>}
        <button className="btn btn-sec" style={{ flex: 1, fontSize: 16 }} disabled={!waOf(c)} onClick={remind}><Ic n="wa" />তাগাদা</button>
      </div>
      {pay && <PaySheet title={c.name + ' — কীভাবে দিলো?'} askWhere={owner ? null : can('sell') ? 'drawer' : 'me'} left={Math.max(0, due)} onClose={() => setPay(false)} onDone={(x) => { const pid = uid(); update((d) => d.payments.push({ id: pid, date: today(), customerId: cid, amount: x.amount, acc: x.acc, trx: x.trx, sent: x.sent, verified: isCash(x), staff: user, at: stamp(), ...(isCash(x) && x.where === 'me' ? { held: { byId: me.id, by: user } } : {}) })); qCollection(db, cid, x, pid); say(tk(x.amount) + ' জমা হলো' + (isCash(x) ? '' : ' — মালিক দেখে “পেয়েছি” দেবেন')); setPay(false); }} />}
      {lim && <Keypad title="বাকির সীমা" hint="এর বেশি বাকি হলে সতর্ক করবে, আটকাবে না। ০ দিলে সীমা থাকবে না।" value={c.limit} onClose={() => setLim(false)} onDone={(n) => { const qk = uuid(); update((d) => { const x = cById(d, cid); const old = clone(x); if (x.limit !== n) logTo(x, 'বাকির সীমা ' + tk(x.limit) + ' › ' + tk(n)); x.limit = n; qCustomer(qk, old, x); }); setLim(false); }} />}
      {edit && <CustomerForm init={c} onClose={() => setEdit(false)} onSave={(v) => { const qk = uuid(); update((d) => { const x = cById(d, cid); const old = clone(x); const L = { name: 'নাম', phone: 'মোবাইল', wa: 'হোয়াটসঅ্যাপ', line: 'লাইন', address: 'ঠিকানা', photo: 'ছবি', kind: 'ধরন' }; const ch = Object.keys(L).filter((k) => (x[k] || '') !== (v[k] || '')).map((k) => L[k]); Object.assign(x, v); if (ch.length) logTo(x, 'বদলালেন: ' + ch.join(', ')); qCustomer(qk, old, x); }); say('তথ্য রাখা হলো'); setEdit(false); }} />}
    </>
  );
}
function Lines() {
  const { db, go, update, say, online } = useApp();
  const [add, setAdd] = useState(false); const [name, setName] = useState('');
  const stat = (lid) => { const cs = db.customers.filter((c) => c.line === lid); return { n: cs.length, due: cs.reduce((a, c) => a + customerDue(db, c.id), 0), req: db.orders.filter((o) => o.status === 'request' && cs.some((c) => c.id === o.customerId)).length }; };
  const none = stat('');
  return (
    <>
      <Header title="লাইন" sub="বিক্রির ভাগ — নিজের মতো সাজান" right={<button className="mini" onClick={() => setAdd(true)}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <div className="card list">
          {db.lines.map((l) => { const s = stat(l.id); return (
            <button key={l.id} className="li" onClick={() => go('line', { lid: l.id })}>
              <Circle n="buyers" size={42} />
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{l.name}</span><span className="tiny muted">{bn(s.n)}টি দোকান{s.req ? ' · ' + bn(s.req) + 'টি অর্ডার বাকি' : ''}</span></span>
              <span className="small out b">{s.due ? tk(s.due) : ''}</span>
            </button>); })}
          <button className="li" onClick={() => go('line', { lid: '' })}><Circle n="more" size={42} /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>লাইন নেই</span><span className="tiny muted">{bn(none.n)}টি দোকান</span></span><span className="small out b">{none.due ? tk(none.due) : ''}</span></button>
        </div>
      </div>
      {add && <Sheet title="নতুন লাইন" onClose={() => setAdd(false)}>
        <div className="stack"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="চরফ্যাশন লাইন" aria-label="লাইনের নাম" />
          <button className="btn btn-pri btn-full" onClick={() => { if (!name.trim()) { say('নাম দিন'); return; } const id = uid('l'); const nm = name.trim(); online(() => api('/lines', { method: 'POST', body: { id, name: nm } }), () => { update((d) => { const l = { id, name: nm, log: [] }; logTo(l, 'নতুন লাইন তৈরি হলো'); d.lines.push(l); }); setName(''); setAdd(false); }); }}>রাখুন</button></div>
      </Sheet>}
    </>
  );
}
function LineDetail({ lid }) {
  const { db, go, update, say, back, online } = useApp();
  const l = db.lines.find((x) => x.id === lid);
  const [edit, setEdit] = useState(false); const [name, setName] = useState(l ? l.name : '');
  const list = db.customers.filter((c) => (c.line || '') === lid).map((c) => ({ c, due: customerDue(db, c.id) })).sort((a, b) => b.due - a.due);
  const reqs = db.orders.filter((o) => o.status === 'request' && list.some((x) => x.c.id === o.customerId));
  const total = list.reduce((a, x) => a + x.due, 0);
  return (
    <>
      <Header title={l ? l.name : 'লাইন নেই'} sub={bn(list.length) + 'টি দোকান · মোট পাবো ' + tk(total)} right={l && <button className="iconbtn" onClick={() => setEdit(true)} aria-label="লাইন বদলান"><Ic n="edit" /></button>} />
      <div className="pad stack">
        {reqs.length > 0 && <><div className="sec">অর্ডার বিল বাকি ({bn(reqs.length)})</div>
          <div className="card list">{reqs.map((o) => <button key={o.id} className="li" onClick={() => go('order', { oid: o.id })}><Circle n="clip" size={36} /><span style={{ flex: 1 }}>{cById(db, o.customerId).name}<br /><span className="tiny muted">নং {dn(o.no)} · {o.staff}</span></span><Ic n="next" s={18} /></button>)}</div></>}
        <div className="sec">দোকান</div>
        <BuyerRows list={list} pkey={'ln:' + lid} />
        {l && <History src={{ k: 'line', id: lid }} title="লাইনের ইতিহাস" />}
      </div>
      {edit && <Sheet title="লাইন বদলান" onClose={() => setEdit(false)}>
        <div className="stack">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="লাইনের নাম" />
          <button className="btn btn-pri btn-full" onClick={() => { if (!name.trim()) return; const nm = name.trim(); online(() => api('/lines/' + lid, { method: 'PATCH', body: { name: nm } }), () => { update((d) => { const l = d.lines.find((x) => x.id === lid); if (l.name !== nm) logTo(l, 'নাম ' + l.name + ' › ' + nm); l.name = nm; }); setEdit(false); }); }}>রাখুন</button>
          <button className="btn btn-sec btn-full" style={{ color: 'var(--out)', borderColor: 'var(--out)', fontSize: 15 }} onClick={() => online(() => api('/lines/' + lid, { method: 'DELETE' }), () => { update((d) => { d.lines = d.lines.filter((x) => x.id !== lid); d.customers.forEach((c) => { if (c.line === lid) c.line = ''; }); }); say('লাইন মুছে গেল, দোকানগুলো “লাইন নেই” তে গেল'); back(); })}>লাইন মুছুন</button>
        </div>
      </Sheet>}
    </>
  );
}
function Categories() {
  const { db, update, say, online } = useApp();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(null); const [form, setForm] = useState(null);
  const count = (id) => db.products.filter((p) => inCat(db, p, id)).length;
  const kids = (id) => db.categories.filter((k) => k.parentId === id);
  const tops = db.categories.filter((k) => !k.parentId && (!q || k.name.includes(q.trim()) || kids(k.id).some((c) => c.name.includes(q.trim()))));
  const [shown, sentinel, more] = usePaged('cat:' + q, tops.length);
  const del = (k) => {
    if (count(k.id) || kids(k.id).length) { say('এই ক্যাটাগরিতে মাল বা ভাগ আছে — আগে সরান'); return; }
    online(() => api('/categories/' + k.id, { method: 'DELETE' }), () => { update((d) => { d.categories = d.categories.filter((x) => x.id !== k.id); }); say(k.name + ' মুছে গেল'); });
  };
  return (
    <>
      <Header title="ক্যাটাগরি" sub={bn(db.categories.length) + 'টি'} right={<button className="mini" onClick={() => setForm({})}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <SearchBox value={q} onChange={setQ} placeholder="ক্যাটাগরি খুঁজুন" />
        <div className="card list">
          {tops.slice(0, shown).map((k) => { const ch = kids(k.id); const isOpen = open === k.id || (q && ch.some((c) => c.name.includes(q.trim()))); return (
            <div key={k.id}>
              <button className="li" onClick={() => setOpen(open === k.id ? null : k.id)}>
                <Circle n="box" size={38} />
                <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{k.name}</span><span className="tiny muted">{bn(count(k.id))}টি মাল{ch.length ? ' · ' + bn(ch.length) + 'টি ভাগ' : ''}</span></span>
                <Ic n="next" s={18} style={{ transform: isOpen ? 'rotate(90deg)' : 'none' }} />
              </button>
              {isOpen && <div style={{ background: 'var(--bg)', padding: '4px 0 8px' }}>
                {ch.filter((c) => !q || c.name.includes(q.trim()) || k.name.includes(q.trim())).map((c) => <div key={c.id} className="row" style={{ padding: '6px 14px 6px 30px' }}><span className="small">{c.name} <span className="muted">({bn(count(c.id))})</span></span><span style={{ display: 'flex', gap: 6 }}><button className="mini" onClick={() => setForm({ init: c })}><Ic n="edit" s={14} /></button><button className="mini danger" onClick={() => del(c)}><Ic n="trash" s={14} /></button></span></div>)}
                {(k.log || []).length > 0 && <div className="tiny muted" style={{ padding: '2px 14px 0 30px' }}>{k.log.slice(-1).map((h) => h.text + ' · ' + h.by + ' · ' + dm(h.t.slice(0, 10)))[0]}</div>}
                <div style={{ display: 'flex', gap: 6, padding: '6px 14px 0 30px' }}>
                  <button className="mini soft" onClick={() => setForm({ parent: k.id })}><Ic n="plus" s={14} />ভেতরে নতুন ভাগ</button>
                  <button className="mini" onClick={() => setForm({ init: k })}><Ic n="edit" s={14} />নাম বদল</button>
                  <button className="mini danger" onClick={() => del(k)}><Ic n="trash" s={14} /></button>
                </div>
              </div>}
            </div>); })}
          {!tops.length && <div className="empty">এখনো কোনো ক্যাটাগরি নেই — নতুন তৈরি করুন</div>}
        </div>
        <PageFoot shown={shown} total={tops.length} sentinel={sentinel} more={more} />
      </div>
      {form && <CategoryForm init={form.init || (form.parent ? { id: null, name: '', parentId: form.parent } : null)} onClose={() => setForm(null)}
        onSave={(k) => online(() => catCall(db, k), () => { update((d) => { const ex = k.id && d.categories.find((x) => x.id === k.id); if (ex) { if (ex.name !== k.name) logTo(ex, 'নাম ' + ex.name + ' › ' + k.name); if (ex.parentId !== k.parentId) logTo(ex, 'উপরের ক্যাটাগরি বদলালো'); Object.assign(ex, { name: k.name, parentId: k.parentId }); } else { const n = { ...k, id: uid('k'), log: [] }; logTo(n, 'নতুন ক্যাটাগরি তৈরি হলো'); d.categories.push(n); } }); setForm(null); say('রাখা হলো'); })} />}
    </>
  );
}

/* ================= অর্ডার (buyer requests) ================= */
const ORDER_STATUS = { request: ['tag', 'বিল বাকি'], billed: ['tag g', 'বিল হয়েছে'], cancelled: ['tag r', 'বাতিল'] };
function Orders({ tab: initTab }) {
  const { db, go } = useApp();
  const [tab, setTab] = useState(initTab || 'request'); const [line, setLine] = useState('');
  const list = db.orders.filter((o) => (tab === 'done' ? o.status !== 'request' : o.status === 'request') && (!line || (cById(db, o.customerId) || {}).line === line)).slice().reverse();
  const [shown, sentinel, more] = usePaged('ord:' + tab + line, list.length);
  const count = db.orders.filter((o) => o.status === 'request').length;
  return (
    <>
      <Header title="কাস্টমারের অর্ডার" sub="স্টাফ দোকান থেকে আনে, দোকানে বিল হয়" right={<button className="mini" onClick={() => go('orderNew')}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <div className="seg">{[['request', 'বিল বাকি ' + bn(count)], ['done', 'শেষ']].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        <LineChips value={line} onChange={setLine} />
        <div className="card list">
          {!list.length && <div className="empty">কিছু নেই</div>}
          {list.slice(0, shown).map((o) => { const c = cById(db, o.customerId); const [cls, t] = ORDER_STATUS[o.status]; return (
            <button key={o.id} className="li" onClick={() => go('order', { oid: o.id })}>
              <Ava c={c} />
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c.name}</span><span className="tiny muted">নং {dn(o.no)} · {o.staff} · {dm(o.date)} · {bn(o.items.reduce((a, i) => a + i.qty, 0))}টি মাল</span></span>
              <span className={cls}>{t}</span>
            </button>); })}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
    </>
  );
}
// Salesman: pick shop, search products, tap + / −. No stock blocking, only a warning to acknowledge.
function OrderNew() {
  const { db, update, say, back, user } = useApp();
  const [cid, setCid] = useState(null); const [pick, setPick] = useState(true);
  const [q, setQ] = useState(''); const [qty, setQty] = useState({}); const [note, setNote] = useState('');
  const [review, setReview] = useState(false); const [warn, setWarn] = useState(false);
  const c = cid && cById(db, cid);
  const rows = sellables(db, (p) => matchProduct(p, q)).filter((e) => e.variant === 'new');
  const [shown, sentinel, more] = usePaged('on:' + q, rows.length);
  const all = sellables(db, () => true).filter((e) => e.variant === 'new');
  const chosen = all.filter((e) => (qty[e.key] || 0) > 0).map((e) => ({ e, v: qty[e.key] }));
  const count = chosen.reduce((a, x) => a + x.v, 0);
  const short = chosen.filter((x) => x.v > x.e.avail);
  const save = (ack) => {
    if (!c) { setPick(true); return; }
    if (!count) { say('কোন মাল কয়টি লাগবে দিন'); return; }
    if (short.length && !ack) { setWarn(true); return; }
    const no = db.settings.orderNo; const oid = uid('o');
    if (SERVER) enqueue({ path: '/orders', makes: [oid], uses: [cid, ...chosen.map((x) => x.e.p.id)], label: 'অর্ডার · ' + ((cById(db, cid) || {}).name || ''),
      body: { id: oid, customer_id: cid, lines: chosen.map((x) => ({ product_id: x.e.p.id, variant_id: x.e.v.id, qty: x.v })), ...(note.trim() ? { note: note.trim() } : {}), business_date: today() } });
    update((d) => { d.settings.orderNo += 1; d.orders.push({ id: oid, no, date: today(), customerId: cid, staff: user, status: 'request', note: note.trim(), items: chosen.map((x) => ({ pid: x.e.p.id, vid: x.e.v.id, qty: x.v, price: x.e.p.ws })), log: [{ t: today(), text: 'অর্ডার নিলেন ' + user + (short.length ? ' (স্টক কম দেখে)' : '') }], billNo: null }); });
    say('অর্ডার ' + dn(no) + ' রাখা হলো — দোকানে বিল হবে'); back();
  };
  return (
    <>
      <Header title="অর্ডার নিন" sub={'নিচ্ছেন: ' + user} />
      <div className="pad stack">
        <button className="card li" onClick={() => setPick(true)}>
          <Ava c={c} />
          <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{c ? c.name : 'দোকান বাছুন'}</span><span className="tiny muted">{c ? (c.line ? lineName(db, c.line) : 'লাইন নেই') + (c.phone ? ' · ' + bn(c.phone) : '') : 'নাম, নম্বর বা লাইন দিয়ে খুঁজুন'}</span></span>
          <Ic n="next" s={20} />
        </button>
        <SearchBox value={q} onChange={setQ} placeholder="মাল খুঁজুন (লোকাল নামেও)" />
        <div className="card list">
          {rows.slice(0, shown).map((e) => { const v = qty[e.key] || 0; return (
            <div key={e.key} className="row" style={{ padding: '10px 14px' }}>
              <span className="ph" style={{ width: 40, height: 40 }}><PIc p={e.p} s={22} /></span>
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{e.name}</span>
                <span className="tiny muted">{tk(e.p.ws)}</span>{v > e.avail && <span className="tag" style={{ marginLeft: 6 }}>স্টক কম · আছে {bn(e.avail)}</span>}</span>
              {v === 0 ? <button className="mini soft" onClick={() => setQty({ ...qty, [e.key]: 1 })}><Ic n="plus" s={16} />যোগ</button>
                : <Stepper value={v} onChange={(n) => setQty({ ...qty, [e.key]: n })} />}
            </div>); })}
          {!rows.length && <div className="empty">পাওয়া যায়নি</div>}
        </div>
        <PageFoot shown={shown} total={rows.length} sentinel={sentinel} more={more} />
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="দোকানের জন্য নোট (না দিলেও হবে)" aria-label="নোট" />
        <div style={{ height: 70 }} />
      </div>
      <div className="bar">
        <button className="mini" style={{ flex: 1, height: 54, justifyContent: 'center' }} disabled={!count} onClick={() => setReview(true)}><span className="num in" style={{ fontSize: 20 }}>{bn(count)}</span>টি মাল · দেখুন</button>
        <button className="btn btn-pri" style={{ flex: 1 }} onClick={() => save(false)}>অর্ডার রাখুন</button>
      </div>
      {pick && <BuyerPicker kinds={['b2b']} onClose={() => setPick(false)} onPick={(x) => { setCid(x.id); setPick(false); }} />}
      {review && <Sheet title="বাছাই করা মাল" onClose={() => setReview(false)}>
        <div className="card list">{chosen.map((x) => <div key={x.e.key} className="row" style={{ padding: '10px 14px' }}><span style={{ flex: 1 }}><b>{x.e.name}</b>{x.v > x.e.avail && <><br /><span className="tag">স্টক কম · আছে {bn(x.e.avail)}</span></>}</span><Stepper value={x.v} onChange={(n) => setQty({ ...qty, [x.e.key]: n })} /></div>)}</div>
      </Sheet>}
      {warn && <Sheet title="কিছু মাল স্টকে কম" onClose={() => setWarn(false)}>
        <div className="stack">
          <div className="card list">{short.map((x) => <div key={x.e.key} className="row small" style={{ padding: '10px 14px' }}><span>{x.e.name}</span><span>চাই {bn(x.v)} · আছে <b className="out">{bn(x.e.avail)}</b></span></div>)}</div>
          <div className="small muted">অর্ডার রাখা যাবে। বিলের সময় দোকানে ঠিক করা হবে।</div>
          <button className="btn btn-pri btn-full" onClick={() => { setWarn(false); save(true); }}>বুঝেছি, অর্ডার রাখুন</button>
        </div>
      </Sheet>}
    </>
  );
}
// At the shop: bill exactly as requested, or change quantity/price with a note.
function OrderDetail({ oid }) {
  const { db, go, setCart, update, owner, user, say, can } = useApp();
  const o = db.orders.find((x) => x.id === oid);
  const k = (i) => i.pid + ':' + i.vid;
  const [ed, setEd] = useState(() => (o ? Object.fromEntries(o.items.map((i) => [k(i), { qty: i.qty, price: i.price }])) : {}));
  const [note, setNote] = useState('');
  if (!o) return <><Header title="অর্ডার" /><div className="empty">পাওয়া যায়নি</div></>;
  const c = cById(db, o.customerId);
  const setE = (key, patch) => setEd({ ...ed, [key]: { ...ed[key], ...patch } });
  const changed = o.items.some((i) => ed[k(i)].qty !== i.qty || ed[k(i)].price !== i.price);
  const stockOf = (i) => vOf(pById(db, i.pid), i.vid).stock;
  const short = o.items.filter((i) => ed[k(i)].qty > stockOf(i));
  const total = r2(o.items.reduce((a, i) => a + ed[k(i)].qty * ed[k(i)].price, 0));
  const nm = (i) => vName(pById(db, i.pid), i.vid);
  const tellBuyer = () => openWhatsApp('*' + db.settings.shop + '*\n' + c.name + ', আপনার অর্ডার নং ' + dn(o.no) + ':\n\n' + o.items.map((i) => '• ' + nm(i) + ': চেয়েছেন ' + bn(i.qty) + ', দিচ্ছি ' + bn(ed[k(i)].qty) + ' × ' + tk(ed[k(i)].price)).join('\n') + '\n\nমোট ' + tk(total) + (note ? '\nনোট: ' + note : ''), waOf(c));
  const bill = () => {
    if (short.length) { say('স্টকের বেশি বিল হবে না — সংখ্যা কমান'); return; }
    if (changed && !note.trim()) { say('বদল করলে কারণ লিখুন'); return; }
    if (!total) { say('অন্তত একটি মাল দিন'); return; }
    const changeText = changed ? 'বদলে বিল করলেন ' + user + ': ' + o.items.filter((i) => ed[k(i)].qty !== i.qty || ed[k(i)].price !== i.price).map((i) => nm(i) + ' ' + bn(i.qty) + '›' + bn(ed[k(i)].qty) + (ed[k(i)].price !== i.price ? ', ' + tk(i.price) + '›' + tk(ed[k(i)].price) : '')).join('; ') + ' — নোট: ' + note.trim() : '';
    setCart({ items: o.items.filter((i) => ed[k(i)].qty > 0).map((i) => ({ key: k(i), pid: i.pid, vid: i.vid, variant: 'new', name: nm(i), qty: ed[k(i)].qty, price: ed[k(i)].price, touched: true, quick: false, max: ed[k(i)].qty })), customerId: o.customerId, orderId: o.id, pay: 'credit', cashIn: 0, note: note.trim(), changeText });
    go('checkout');
  };
  const cancel = () => { if (SERVER) enqueue({ path: '/orders/' + oid + '/cancel', uses: [oid], label: 'অর্ডার বাতিল', body: {} }); update((d) => { const x = d.orders.find((y) => y.id === oid); x.status = 'cancelled'; x.log.push({ t: today(), text: 'বাতিল করলেন ' + user }); }); say('বাতিল হলো'); };
  const [cls, st] = ORDER_STATUS[o.status];
  return (
    <>
      <Header title={'অর্ডার ' + dn(o.no)} sub={c.name + ' · ' + o.staff + ' · ' + dm(o.date)} right={<span className={cls}>{st}</span>} />
      <div className="pad stack">
        {o.note && <div className="card cardpad small"><b>স্টাফের নোট:</b> {o.note}</div>}
        <div className="card list">
          {o.items.map((i) => { const p = pById(db, i.pid); const e = ed[k(i)]; const sk = stockOf(i); return (
            <div key={k(i)} style={{ padding: '12px 14px' }}>
              <div className="row"><span className="b">{nm(i)}</span><span className="small">চাইলো <b>{bn(i.qty)}</b> · স্টক <b className={sk < i.qty ? 'out' : ''}>{bn(sk)}</b></span></div>
              {o.status === 'request'
                ? <div className="row" style={{ marginTop: 8 }}><Stepper value={e.qty} onChange={(v) => setE(k(i), { qty: v })} /><span style={{ width: 120 }}><AmountField places={4} compact value={e.price} onChange={(v) => setE(k(i), { price: v })} title={p.name + ' — দাম'} hint={'পাইকারি ' + tk(p.ws)} warn={e.price < p.ws} /></span></div>
                : <div className="small muted" style={{ marginTop: 4 }}>{bn(i.qty)} × {tk(i.price)}</div>}
              {o.status === 'request' && e.qty > sk && <div className="warn" style={{ marginTop: 8 }}><Ic n="warn" s={18} />স্টকে আছে {bn(sk)} — বিলের আগে কমান</div>}
            </div>); })}
        </div>
        {o.status === 'request' && <>
          <div className="row" style={{ padding: '0 2px' }}><span className="muted">মোট</span><span className="num" style={{ fontSize: 22 }}>{tk(total)}</span></div>
          {changed && <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="কেন বদলালেন? (দরকারি)" aria-label="বদলের কারণ" style={{ borderColor: note.trim() ? undefined : 'var(--warn-line)' }} />}
          {can('sell') ? <button className="btn btn-pri btn-full" onClick={bill}><Ic n="receipt" />{changed ? 'বদলে বিল করুন' : 'অর্ডার মতো বিল করুন'}</button> : <div className="tiny muted">দোকানে বিল হবে — বিল করার অনুমতি যাদের আছে তারা করবেন।</div>}
          <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} disabled={!waOf(c)} onClick={tellBuyer}><Ic n="wa" />বায়ারকে জানান</button>
        </>}
        {o.billNo && <button className="btn btn-sec btn-full" onClick={() => go('bill', { no: o.billNo })}>মেমো {dn(o.billNo)} দেখুন</button>}
        <div className="sec">কী কী হলো</div>
        <div className="card list">{o.log.map((l, i) => <div key={i} className="small" style={{ padding: '10px 14px' }}><span className="muted">{dm(l.t)}</span> · {l.text}</div>)}</div>
        {owner && o.status === 'request' && <button className="mini danger" onClick={cancel}>অর্ডার বাতিল</button>}
      </div>
    </>
  );
}

/* ================= RETURNS ================= */
// How many of a memo line can still be returned: sold (delivered for delivery memos) minus earlier returns.
function returnLeft(db, s, k) {
  const it = s.items[k]; if (!it || !it.pid) return { sold: 0, back: 0, left: 0 };
  const sold = isDel(s) ? ((s.delivery.got || [])[k] ?? it.qty) : it.qty;
  const back = db.returns.filter((r) => r.type === 'commercial' && r.saleNo === s.no && !r.tripId && (r.line != null ? r.line === k : r.pid === it.pid && (!r.vid || r.vid === it.vid))).reduce((a, r) => a + r.qty, 0);
  return { sold, back, left: Math.max(0, sold - back) };
}
// ---------- server mode: returns, damaged stock, repairs, quick-line match (step 2e-2) ----------
// A line's server id; a sale not downloaded since it was made uses the queue's "<saleId>#L<n>" (queue.js swaps it).
const lineIdOf = (s, idx) => (s.items[idx] && s.items[idx].lineId) || s.id + '#L' + idx;
function qReturn(id, s, idx, type, extra) {
  if (!SERVER) return;
  enqueue({ path: '/returns', makes: [id], uses: [s.id], label: (type === 'warranty' ? 'ওয়ারেন্টি বদল' : 'মাল ফেরত') + ' · মেমো ' + dn(s.no),
    body: { id, type, sale_id: s.id, sale_line_id: lineIdOf(s, idx), business_date: today(), ...extra } });
}
// damaged stock is per variant on the server; the app counts it per product: keep which variant holds it
const damVar = (p) => (Object.entries(p.damagedVar || {}).find(([, q]) => q > 0) || [p.variants[0].id])[0];
const addDamVar = (x, vid, q) => { x.damagedVar = x.damagedVar || {}; x.damagedVar[vid] = (x.damagedVar[vid] || 0) + q; };

function Returns() {
  const { db, update, say, user, resetTo, me } = useApp();
  const [type, setType] = useState(null); const [no, setNo] = useState(null); const [kp, setKp] = useState(false);
  const [idx, setIdx] = useState(null); const [qty, setQty] = useState(1); const [amt, setAmt] = useState(null);
  const [method, setMethod] = useState('due'); const [why, setWhy] = useState('দোকান নেয়নি');
  const s = no ? saleByNo(db, no) : null;
  const it = s && idx !== null && idx >= 0 ? s.items[idx] : null;
  const p = it && it.pid ? pById(db, it.pid) : null;
  // why a memo can't be used for a return / replacement (null = usable)
  const blockOf = (x) => (notYet(x) ? 'এখনো পৌঁছায়নি' : !x.items.some((i) => i.pid) ? 'ফেরতযোগ্য মাল নেই' : !x.items.some((i, k) => i.pid && returnLeft(db, x, k).left > 0) ? 'সব ফেরত হয়ে গেছে' : null);
  const pool = db.sales.filter((x) => x.kind === 'sale' && !x.cancelled).slice(-30).reverse();
  const recent = [...pool.filter((x) => !blockOf(x)).slice(0, 12), ...pool.filter((x) => blockOf(x))];
  const reset = () => { setNo(null); setIdx(null); setQty(1); setAmt(null); };
  const lim = s && idx !== null && idx >= 0 ? returnLeft(db, s, idx) : null;
  const firstLeft = (x) => x.items.findIndex((i, k) => i.pid && returnLeft(db, x, k).left > 0);
  const saveCommercial = () => {
    if (!lim || qty > lim.left) { say('এই মালের আর ' + bn(lim ? lim.left : 0) + 'টি ফেরত হতে পারে'); return; }
    const amount = amt ?? r2(it.price * qty);
    const rid = uid(); qReturn(rid, s, idx, 'commercial', { qty, amount, method: s.customerId ? method : 'cash', ...(why ? { reason: why } : {}) });
    update((d) => {
      if (it.variant === 'repaired') { pById(d, it.pid).repaired += qty; mv(d, it.pid, 'ret', qty, 'repaired', 'মেমো ' + dn(s.no)); }
      else stockIn(d, it.pid, it.vid, qty, it.cost, 'ret', 'মেমো ' + dn(s.no));
      d.returns.push({ id: rid, date: today(), byId: me.id, type: 'commercial', saleNo: s.no, line: idx, customerId: s.customerId, pid: it.pid, vid: it.vid, name: it.name, qty, amount, cost: it.cost, costFifo: it.costFifo, costOut: 0, method: s.customerId ? method : 'cash', reason: why, outcome: 'stock', staff: user });
    });
    say(bn(qty) + 'টি স্টকে ফিরলো · ' + (s.customerId && method === 'due' ? 'বাকি থেকে ' + tk(amount) + ' কাটা হলো' : tk(amount) + ' নগদ ফেরত'));
    resetTo('home');
  };
  const saveWarranty = () => {
    if (!lim || qty > lim.left) { say('এই মালের আর ' + bn(lim ? lim.left : 0) + 'টি কাস্টমারের কাছে আছে'); return; }
    if (vOf(p, it.vid).stock < qty) { say('বদলে দেওয়ার মতো ভালো মাল স্টকে নেই'); return; }
    const rno = db.settings.memoNo; const own = p.type === 'assembled';
    const rid = uid(); const rids = own ? Array.from({ length: qty }, () => uid()) : []; qReturn(rid, s, idx, 'warranty', { qty, reason: 'নষ্ট', ...(own ? { repair_ids: rids } : {}) });
    update((d) => {
      d.settings.memoNo += 1;
      const x = pById(d, p.id); stockOut(d, p.id, it.vid, qty, 'replace', 'মেমো ' + dn(s.no));
      if (own) { for (let n = 0; n < qty; n += 1) d.repairs.push({ id: rids[n], pid: p.id, date: today(), saleNo: s.no, status: 'queue', cost: 0, note: '' }); mv(d, p.id, 'faulty', qty, 'repair', 'মেমো ' + dn(s.no)); }
      else { x.damaged += qty; addDamVar(x, it.vid || x.variants[0].id, qty); mv(d, p.id, 'faulty', qty, 'damaged', 'মেমো ' + dn(s.no)); }
      d.returns.push({ id: rid, date: today(), type: 'warranty', saleNo: s.no, line: idx, customerId: s.customerId, pid: p.id, name: p.name, qty, amount: 0, costOut: r2(x.cost * qty), method: null, reason: 'নষ্ট', outcome: own ? 'repair' : 'damaged', staff: user });
      d.sales.push({ id: uid(), no: rno, date: today(), time: nowTime(), customerId: s.customerId, staff: user, items: [{ pid: p.id, vid: it.vid, name: it.name + ' (বদল)', variant: 'new', qty, price: 0, cost: x.cost, costFifo: x.cost, min: 0, quick: false, matched: true, reviewed: true, warranty: it.warranty, warrantyUntil: it.warrantyUntil }], total: 0, paid: 0, due: 0, kind: 'replace', refNo: s.no, orderId: null, note: '' });
    });
    say(own ? 'নষ্টটা মেরামতে গেল, ভালোটা দেওয়া হলো' : 'নষ্টটা “নষ্ট মালে” গেল, ভালোটা দেওয়া হলো');
    resetTo('bill', { no: rno });
  };
  if (!type) return (
    <>
      <Header title="মাল ফেরত" />
      <div className="pad stack">
        <button className="card li" style={{ padding: 16 }} onClick={() => setType('commercial')}><Circle n="ret" size={52} tone="red" />
          <span><span className="b" style={{ fontSize: 18, display: 'block' }}>মাল ফেরত</span><span className="small muted">দোকান নেয়নি, টাকার সমস্যা, ভুল মাল। মাল স্টকে ফিরবে, বাকি কমবে বা টাকা ফেরত।</span></span></button>
        <button className="card li" style={{ padding: 16 }} onClick={() => setType('warranty')}><Circle n="wrench" size={52} />
          <span><span className="b" style={{ fontSize: 18, display: 'block' }}>ওয়ারেন্টি বদল</span><span className="small muted">নষ্ট হয়ে ফেরত এসেছে। ভালোটা দেবেন, নষ্টটা মেরামতে বা সাপ্লায়ারের কাছে যাবে। টাকা বদলাবে না।</span></span></button>
      </div>
    </>
  );
  const title = type === 'commercial' ? 'মাল ফেরত' : 'ওয়ারেন্টি বদল';
  if (!s) return (
    <>
      <Header title={title} sub="কোন মেমোর মাল?" />
      <div className="pad stack">
        <button className="btn btn-sec btn-full" onClick={() => setKp(true)}><Ic n="search" />মেমো নম্বর দিন</button>
        <div className="sec">সাম্প্রতিক মেমো</div>
        <div className="card list">{recent.map((x) => { const c = x.customerId ? cById(db, x.customerId) : null; return (
          <button key={x.id} className="li" disabled={!!blockOf(x)} style={{ opacity: blockOf(x) ? 0.55 : 1 }} onClick={() => { setNo(x.no); setIdx(firstLeft(x)); }}>
            <span className="num" style={{ fontSize: 17, minWidth: 52 }}>{dn(x.no)}</span>
            <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c ? c.name : 'সাধারণ কাস্টমার'}</span><span className="tiny muted">{dm(x.date)} · {x.items.map((i) => i.name).join(', ')}</span>
              {blockOf(x) && <span className="tag n" style={{ marginTop: 3 }}>{blockOf(x)}</span>}</span>
            <span className="small">{tk(x.total)}</span></button>); })}</div>
      </div>
      {kp && <Keypad title="মেমো নম্বর" prefix="#" decimal={false} value={0} onClose={() => setKp(false)} onDone={(n) => { const f = saleByNo(db, n); if (!f || f.kind !== 'sale' || f.cancelled) say(f && f.cancelled ? 'এই মেমো বাতিল' : 'এই নম্বরে মেমো নেই'); else if (blockOf(f)) say('মেমো ' + dn(n) + ': ' + blockOf(f)); else { setNo(n); setIdx(firstLeft(f)); } setKp(false); }} />}
    </>
  );
  const c = s.customerId ? cById(db, s.customerId) : null; const b2b = c && c.kind === 'b2b';
  const valid = it && it.warrantyUntil && it.warrantyUntil >= today();
  return (
    <>
      <Header title={title} sub={'মেমো ' + dn(s.no) + ' · ' + dmy(s.date) + ' · ' + (c ? c.name : 'সাধারণ')} />
      <div className="pad stack">
        <div className="sec">কোন মাল?</div>
        <div className="card list">{s.items.map((i, n) => { const L = returnLeft(db, s, n); const off = !i.pid || L.left <= 0; return (
          <button key={n} className="li" disabled={off} onClick={() => { setIdx(n); setQty(1); setAmt(null); }} style={{ opacity: off ? 0.5 : 1 }}>
            <span style={{ width: 22, height: 22, borderRadius: 999, border: '2px solid var(--brand)', background: idx === n ? 'var(--brand)' : 'transparent', flex: 'none' }} />
            <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{i.name}</span><span className="tiny muted">{bn(i.qty)}টি × {tk(i.price)}{i.warranty && i.warranty.n ? ' · ওয়ারেন্টি ' + wText(i.warranty) : ''}</span>
              {i.pid && <span className="tiny" style={{ display: 'block', color: L.left ? 'var(--ink2)' : 'var(--out)' }}>{L.left ? (isDel(s) ? 'পৌঁছেছে ' : 'বিক্রি ') + bn(L.sold) + (L.back ? ' · আগে ফেরত ' + bn(L.back) : '') + ' · আর ফেরত হতে পারে ' + bn(L.left) : 'সব ফেরত হয়ে গেছে'}</span>}</span></button>); })}</div>
        {it && it.pid && lim && lim.left > 0 && <>
          <div className="row"><span className="b">কয়টি ফেরত?</span><Stepper value={Math.min(qty, lim.left)} onChange={setQty} min={1} max={lim.left} /></div>
          {type === 'commercial' && <>
            <div className="chips" style={{ flexWrap: 'wrap' }}>{['দোকান নেয়নি', 'টাকার সমস্যা', 'ভুল মাল', 'অন্য'].map((w) => <button key={w} className={why === w ? 'on' : ''} onClick={() => setWhy(w)}>{w}</button>)}</div>
            <AmountField label="কত টাকার মাল ফেরত?" value={amt ?? r2(it.price * qty)} onChange={setAmt} />
            {c ? <div className="seg">{[['due', customerDue(db, c.id) >= (amt ?? r2(it.price * qty)) ? 'বাকি থেকে কাটুন' : customerDue(db, c.id) > 0 ? 'বাকি কাটুন, বাকিটা অগ্রিম' : 'অগ্রিম থাকবে'], ['cash', 'নগদ ফেরত']].map(([key, t]) => <button key={key} className={method === key ? 'on' : ''} onClick={() => setMethod(key)}>{t}</button>)}</div> : <div className="small muted">সাধারণ কাস্টমার — টাকা নগদ ফেরত যাবে</div>}
            <div className="card cardpad small">মাল যাবে: <b>ভালো স্টকে</b> (+{bn(qty)})</div>
          </>}
          {type === 'warranty' && p && <>
            {b2b
              ? <div className="card cardpad small">আপনার বিক্রি <b>{dmy(s.date)}</b> · ওয়ারেন্টি <b>{wText(it.warranty)}</b><br /><span className="muted">দোকানের মাধ্যমে বিক্রি — কাস্টমারকে ওয়ারেন্টি দোকান দিয়েছে। বদলাবেন কিনা আপনি ঠিক করুন।</span></div>
              : valid ? <div className="card cardpad"><span className="tag g">ওয়ারেন্টি আছে</span> <span className="small">{dmy(it.warrantyUntil)} পর্যন্ত</span></div>
                : <div className="warn"><Ic n="warn" s={18} />{it.warrantyUntil ? 'ওয়ারেন্টি শেষ (' + dmy(it.warrantyUntil) + ')' : 'এই মালে ওয়ারেন্টি নেই'} — বদলাবেন কিনা আপনি ঠিক করুন</div>}
            <div className="card cardpad small stack" style={{ gap: 4 }}>
              <div>ভালো মাল যাবে কাস্টমারের কাছে: স্টক {bn(vOf(p, it.vid).stock)} › <b>{bn(vOf(p, it.vid).stock - qty)}</b></div>
              <div>নষ্টটা যাবে: <b>{p.type === 'assembled' ? 'মেরামতের লাইনে' : 'নষ্ট মালে (সাপ্লায়ারকে দেবেন)'}</b></div>
              <div>টাকা: <b>কোনো বদল নেই</b> · ৳০ মেমো হবে</div>
            </div>
          </>}
        </>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="mini" onClick={reset}>অন্য মেমো</button><button className="btn btn-pri" style={{ flex: 1 }} disabled={!it || !it.pid} onClick={type === 'commercial' ? saveCommercial : saveWarranty}>{type === 'commercial' ? 'ফেরত নিন' : 'বদলে দিন'}</button></div>
    </>
  );
}

/* ================= REPAIRS ================= */
function Repairs() {
  const { db, update, say, user, online } = useApp();
  const [fix, setFix] = useState(null); const [cost, setCost] = useState(0);
  const queue = db.repairs.filter((r) => r.status === 'queue');
  const done = db.repairs.filter((r) => r.status !== 'queue').slice().reverse();
  const own = db.products.filter((p) => p.type === 'assembled');
  const finish = (r, how) => online(() => api('/repairs/' + r.id + '/finish', { method: 'POST',
    body: { outcome: { new: 'fixed_new', rep: 'fixed_repaired', scrap: 'scrap' }[how], ...(cost ? { repair_cost_amount: cost } : {}), business_date: today() } }), () => {
    update((d) => {
      const x = d.repairs.find((y) => y.id === r.id); const p = pById(d, r.pid); x.cost = cost; x.by = user; x.at = stamp();
      const ref = r.saleNo ? 'মেমো ' + r.saleNo : 'মেরামত';
      if (how === 'new') { x.status = 'fixed-new'; mv(d, r.pid, 'fixnew', -1, 'repair', ref); stockIn(d, r.pid, null, 1, p.cost, 'fixnew', ref); }
      if (how === 'rep') { x.status = 'fixed-repaired'; p.repaired += 1; mv(d, r.pid, 'fixrep', -1, 'repair', ref); mv(d, r.pid, 'fixrep', 1, 'repaired', ref); }
      if (how === 'scrap') { x.status = 'scrap'; mv(d, r.pid, 'scrap', -1, 'repair', ref, p.cost); d.losses.push({ id: uid(), date: today(), pid: r.pid, qty: 1, amount: p.cost, reason: 'মেরামত হয়নি' }); }
    });
    say(how === 'scrap' ? 'লস হিসেবে লেখা হলো' : how === 'new' ? 'ভালো স্টকে ফিরলো' : 'মেরামতি স্টকে গেল — আলাদা দামে বেচতে পারবেন');
    setFix(null); setCost(0);
  });
  const label = { 'fixed-new': ['tag g', 'নতুন হিসেবে'], 'fixed-repaired': ['tag n', 'মেরামতি স্টকে'], scrap: ['tag r', 'ঠিক হয়নি'] };
  return (
    <>
      <Header title="মেরামতের লাইন" sub="ওয়ারেন্টিতে ফেরত আসা নিজস্ব মাল" right={<span className="own">মালিক</span>} />
      <div className="pad stack">
        {own.map((p) => { const rs = db.repairs.filter((r) => r.pid === p.id); return (
          <div key={p.id} className="card cardpad"><div className="b">{p.name}</div>
            <div className="grid4" style={{ marginTop: 8, textAlign: 'center' }}>
              {[['বদল', replacedQty(db, p.id)], ['অপেক্ষায়', rs.filter((r) => r.status === 'queue').length], ['ঠিক', rs.filter((r) => r.status.startsWith('fixed')).length], ['লস', rs.filter((r) => r.status === 'scrap').length]].map(([t, v]) => <div key={t}><div className="num" style={{ fontSize: 20 }}>{bn(v)}</div><div className="tiny muted">{t}</div></div>)}
            </div></div>); })}
        <div className="sec">অপেক্ষায় ({bn(queue.length)})</div>
        <div className="card list">
          {!queue.length && <div className="empty">সব মেরামত শেষ</div>}
          {queue.map((r) => { const p = pById(db, r.pid); const sl = r.saleNo && saleByNo(db, r.saleNo); const cu = sl && sl.customerId ? cById(db, sl.customerId) : null; return (
            <div key={r.id} style={{ padding: '12px 14px' }}>
              <div><b>{p.name}</b><br /><span className="tiny muted">{r.saleNo ? 'মেমো ' + dn(r.saleNo) + (cu ? ' · ' + cu.name : '') : r.note} · এসেছে {dm(r.date)}</span></div>
              <div className="grid2" style={{ marginTop: 8 }}><button className="mini pri" onClick={() => { setFix(r); setCost(0); }}>ঠিক হয়েছে</button><button className="mini danger" onClick={() => finish(r, 'scrap')}>ঠিক হবে না</button></div>
            </div>); })}
        </div>
        {done.length > 0 && <><div className="sec">আগের মেরামত</div><div className="card list">{done.map((r) => { const [cls, t] = label[r.status]; return <div key={r.id} className="row small" style={{ padding: '10px 14px' }}><span>{pById(db, r.pid).name} · {dm(r.date)}{r.by ? ' · ' + r.by : ''}</span><span className={cls}>{t}</span></div>; })}</div></>}
      </div>
      {fix && <Sheet title="ঠিক হয়েছে — কোথায় রাখবেন?" onClose={() => setFix(null)}>
        <div className="stack">
          <AmountField label="মেরামতে খরচ (না হলে ০)" value={cost} onChange={setCost} />
          <div className="small muted">মালিক ঠিক করুন: নতুনের মতো হলে নতুন হিসেবে বেচুন, নাহলে “মেরামতি” স্টকে রাখুন — বিক্রির সময় আলাদা দেখাবে।</div>
          <button className="btn btn-pri btn-full" onClick={() => finish(fix, 'new')}>নতুন হিসেবে স্টকে</button>
          <button className="btn btn-sec btn-full" onClick={() => finish(fix, 'rep')}>মেরামতি স্টকে</button>
        </div>
      </Sheet>}
    </>
  );
}

// ---------- server mode: products, customers, suppliers (step 2c) ----------
// Called inside update() with a key made outside it, so one save is one queue item. Edits send changed fields only.
const diff = (a, b) => Object.fromEntries(Object.entries(b).filter(([k, v]) => JSON.stringify(a[k] ?? null) !== JSON.stringify(v ?? null)));
function prodBody(p) {
  return { name: p.name, category_id: p.catId || null, ws_price: p.ws, min_price: p.min, low_at: p.lowAt ?? null,
    warranty_n: p.warranty ? p.warranty.n : null, warranty_unit: p.warranty ? p.warranty.u : null, serial_required: !!p.serial,
    tags: (p.tags || []).filter(Boolean), photo_base64: p.photo || null, recipe: (p.bom || []).map((b) => ({ part_id: b.pid, qty: b.qty })) };
}
// added = new variants [{ id, name, sku, barcode, open }]; opening stock goes with the product's cost
function qProduct(key, before, p, added) {
  if (!SERVER) return;
  const vars = added.map((v) => ({ id: v.id, ...(v.name ? { name: v.name } : {}), ...(v.sku ? { sku: v.sku } : {}), ...(v.barcode ? { barcode: v.barcode } : {}), ...(v.open > 0 ? { opening_qty: v.open } : {}) }));
  const opening = added.some((v) => v.open > 0) ? { opening_cost: p.cost, business_date: today() } : {};
  let body;
  if (!before) body = { id: p.id, type: p.type, ...prodBody(p), variants: vars, ...opening };
  else {
    body = diff(prodBody(before), prodBody(p));
    const renamed = p.variants.filter((v) => { const o = before.variants.find((y) => y.id === v.id); return o && o.name !== v.name; }).map((v) => ({ id: v.id, name: v.name }));
    if (renamed.length || vars.length) body.variants = [...renamed, ...vars];
    if (p.cost !== before.cost) body.cost = p.cost; // cost correction (stock.md rule 16)
    Object.assign(body, opening);
    if (!Object.keys(body).length) return;
  }
  enqueue({ key, method: before ? 'PATCH' : 'POST', path: '/products' + (before ? '/' + p.id : ''), body, makes: before ? [] : [p.id],
    uses: [before && p.id, ...(p.bom || []).map((b) => b.pid)], label: (before ? 'মাল বদল · ' : 'নতুন মাল · ') + p.name });
}
const custBody = (c) => ({ name: c.name, kind: c.kind === 'b2c' ? 'person' : 'shop', phone: c.phone || null, whatsapp: c.sameWa ? null : c.wa || null,
  whatsapp_same: !!c.sameWa, line_id: c.line || null, address: c.address || null, credit_limit_amount: c.limit || 0, pay_day: c.payDay || null });
function qCustomer(key, before, c) {
  if (!SERVER) return;
  let body;
  if (!before) { body = { id: c.id, ...custBody(c), business_date: today() }; if (!body.credit_limit_amount) delete body.credit_limit_amount; if (!body.pay_day) delete body.pay_day; } // owner-only fields
  else { body = diff(custBody(before), custBody(c)); if (!Object.keys(body).length) return; }
  enqueue({ key, method: before ? 'PATCH' : 'POST', path: '/customers' + (before ? '/' + c.id : ''), body, makes: before ? [] : [c.id], uses: [before && c.id],
    label: (before ? 'কাস্টমার বদল · ' : 'নতুন কাস্টমার · ') + c.name });
}
const supBody = (s) => ({ name: s.name, phone: s.phone || null, address: s.address || null });
function qSupplier(key, before, s) {
  if (!SERVER) return;
  let body;
  if (!before) body = { id: s.id, ...supBody(s), ...(s.openingDue > 0 ? { opening_due_amount: s.openingDue } : {}), business_date: today() };
  else { body = diff(supBody(before), supBody(s)); if (!Object.keys(body).length) return; }
  enqueue({ key, method: before ? 'PATCH' : 'POST', path: '/suppliers' + (before ? '/' + s.id : ''), body, makes: before ? [] : [s.id], uses: [before && s.id],
    label: (before ? 'সাপ্লায়ার বদল · ' : 'নতুন সাপ্লায়ার · ') + s.name });
}

// ---------- server mode: queue items for money screens (step 2b) ----------
function qCollection(db, cid, x, id) {
  if (!SERVER) return;
  const c = db.customers.find((y) => y.id === cid);
  enqueue({ path: '/customers/' + cid + '/collections', makes: [id], uses: [cid], label: 'আদায় · ' + (c ? c.name : '') + ' · ' + tk(x.amount),
    body: { id, business_date: today(), amount: x.amount, account_id: isCash(x) ? null : x.acc, ...(x.trx ? { trx_id: x.trx } : {}), ...(x.sent ? { sent_amount: x.sent } : {}), kept_by_me: isCash(x) && x.where === 'me' } });
}
// app category names -> server codes (backend EXPENSE_CATEGORIES; all 8 match EXP_CATS)
const EXP_CODE = { 'চা-নাস্তা': 'tea', 'যাতায়াত': 'transport', 'দোকান ভাড়া': 'rent', 'কারেন্ট বিল': 'electricity', 'স্টাফ বেতন': 'salary', 'ক্যাশ আউট চার্জ': 'cashout_charge', 'মাল তৈরির খরচ': 'production', 'অন্যান্য': 'other' };
function qExpense(id, cat, amount, note) {
  if (!SERVER) return;
  enqueue({ path: '/expenses', makes: [id], label: 'খরচ · ' + cat + ' · ' + tk(amount), body: { id, category: EXP_CODE[cat] || 'other', amount, note: note || null, business_date: today() } });
}

// The server names the closing; a fix queued before it uploads uses the phone id (the queue swaps it, see queue.js).
function qClosing(id, date, counted, out, note, empty, cnt) {
  if (!SERVER) return;
  const notes = Object.fromEntries(Object.entries(cnt || {}).filter(([, n]) => n > 0));
  enqueue({ path: '/closings', localId: id, idAt: 'closing.id', makes: [id], label: 'দোকান বন্ধ · ' + date + ' · গোনা ' + tk(counted),
    body: { business_date: date, counted_amount: counted, taken_out_amount: out || 0, ...(empty ? { confirm_empty: true } : {}), ...(Object.keys(notes).length ? { notes_count: notes } : {}), note: note || null } });
}
function qClosingFix(closing, counted, out, reason) {
  if (!SERVER || !closing || !closing.id) return;
  enqueue({ path: '/closings/' + closing.id + '/fixes', uses: [closing.id], label: 'গোনা ঠিক করা · ' + closing.date + ' · ' + tk(counted),
    body: { counted_amount: counted, taken_out_amount: out || 0, reason } });
}

/* ================= EXPENSE ================= */
function Expense() {
  const { db, update, say, back, user, me } = useApp();
  const [amt, setAmt] = useState(0); const [cat, setCat] = useState('চা-নাস্তা'); const [note, setNote] = useState('');
  const todays = db.expenses.filter((e) => e.date === today());
  const voice = () => listen((t) => { const n = num(t); const f = EXP_CATS.find((c) => c.words.some((w) => t.includes(w))); if (n) setAmt(n); if (f) setCat(f.k); setNote(t); say('শুনলাম: ' + t); }, say);
  const save = () => { if (!amt) { say('কত টাকা লিখুন'); return; } const eid = uid(); update((d) => d.expenses.push({ id: eid, date: today(), cat, amount: amt, note, staff: user, byId: me.id, at: stamp() })); qExpense(eid, cat, amt, note); say(cat + ' ' + tk(amt) + ' লেখা হলো'); back(); };
  return (
    <>
      <Header title="খরচ লিখুন" />
      <div className="pad stack">
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14 }}>
          <button className="btn btn-pri" style={{ width: 68, height: 68, minHeight: 68, borderRadius: 999, padding: 0, boxShadow: '0 0 0 6px var(--brand-soft)' }} aria-label="মুখে বলুন" onClick={voice}><Ic n="mic" s={30} /></button>
          <div><div className="small muted">চাপ দিয়ে বলুন</div><div className="b" style={{ fontSize: 20 }}>“চা ৫০ টাকা”</div><div className="tiny muted">নেট না থাকলে নিচে লিখুন</div></div>
        </div>
        <AmountField label="টাকা" value={amt} onChange={setAmt} />
        <div className="group"><div className="grid3">{EXP_CATS.map((c) => <button key={c.k} className="qa" onClick={() => setCat(c.k)} aria-pressed={cat === c.k}><Circle n={c.ic} size={48} tone={cat === c.k ? 'solid' : 'brand'} /><span style={{ fontWeight: cat === c.k ? 700 : 500 }}>{c.k}</span></button>)}</div></div>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="কিছু লিখবেন? (না লিখলেও হবে)" aria-label="নোট" />
        <div className="row small muted"><span>আজ আগে: {todays.map((e) => e.cat + ' ' + bn(e.amount)).join(', ') || 'কিছু নেই'}</span><span>মোট <b className="out">{tk(todays.reduce((a, e) => a + e.amount, 0))}</b></span></div>
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-pri btn-full" onClick={save}>লিখে রাখুন</button></div>
    </>
  );
}

/* ================= CLOSING ================= */
const NOTES = [1000, 500, 200, 100, 50, 20, 10];
// server ids for a sale's payment / line (a just-uploaded sale has them only on the server)
async function saleIdOf(db, fresh, saleId, part, i) {
  const s = db.sales.find((x) => x.id === saleId); const have = s && s[part][i] && s[part][i][part === 'pays' ? 'id' : 'lineId'];
  if (have) return have;
  const n = await fresh(); const f = n.sales.find((x) => x.id === saleId); const id = f && f[part][i] && f[part][i][part === 'pays' ? 'id' : 'lineId'];
  if (!id) throw new Error('সার্ভারে খুঁজে পাওয়া যায়নি — একটু পরে আবার চেষ্টা করুন');
  return id;
}
const postReview = (entity, id, kind) => api('/reviews', { method: 'POST', body: { entity, entity_id: id, kind } });

function Closing() {
  const { db, update, say, user, me, can, online } = useApp();
  const t = today(); const c = dayCash(db, t);
  const [cnt, setCnt] = useState(Object.fromEntries(NOTES.map((n) => [n, 0])));
  const [coins, setCoins] = useState(0); const [why, setWhy] = useState(''); const [match, setMatch] = useState(null);
  const [out, setOut] = useState(0); const [hand, setHand] = useState(null); const [handCnt, setHandCnt] = useState(0);
  const [how, setHow] = useState(false); const [allNotes, setAllNotes] = useState(false); const [menu, setMenu] = useState(false);
  const [askEmpty, setAskEmpty] = useState(false); const [move, setMove] = useState(null); const [mvAmt, setMvAmt] = useState(0); const [mvNote, setMvNote] = useState('');
  const [fix, setFix] = useState(false); const [fixCnt, setFixCnt] = useState(0); const [fixOut, setFixOut] = useState(0); const [fixWhy, setFixWhy] = useState('');
  const ol = overLimitSales(db); const sx = staffExpenses(db); const held = heldCash(db); const co = staffCashOuts(db);
  const counted = r2(NOTES.reduce((a, n) => a + n * cnt[n], 0) + coins);
  const diff = r2(counted - c.expected);
  const fl = flags(db); const um = unmatched(db);
  const closed = db.closings.find((x) => x.date === t);
  const openTrips = (db.trips || []).filter((x) => x.status === 'open');
  const [miss, setMiss] = useState(null); const [missMode, setMissMode] = useState(''); const [missNote, setMissNote] = useState('');
  const staffSales = {}; db.sales.filter((s) => s.date === t && s.kind === 'sale').forEach((s) => { staffSales[s.staff] = staffSales[s.staff] || { n: 0, v: 0 }; staffSales[s.staff].n += 1; staffSales[s.staff].v += s.total; });
  const summary = () => openWhatsApp('*' + db.settings.shop + '* — ' + dmy(t) + '\nমোট বিক্রি: ' + tk(c.total) + '\nনগদ বিক্রি: ' + tk(c.sales) + '\nবাকি আদায়: ' + tk(c.coll) + '\nনতুন বাকি: ' + tk(c.credit) + '\nখরচ: ' + tk(c.exp) + '\nক্যাশে থাকার কথা: ' + tk(c.expected) + (counted ? '\nগুনে পেলাম: ' + tk(counted) + ' (' + (diff === 0 ? 'মিলেছে' : diff < 0 ? tk(-diff) + ' কম' : tk(diff) + ' বেশি') + ')' : '') + '\nমাল কম: ' + (db.products.filter((p) => p.stock <= p.lowAt).slice(0, 10).map((p) => p.name + ' ' + bn(p.stock)).join(', ') || 'নেই') + '\nদেখতে হবে: ' + bn(fl.length + um.length) + 'টি');
  const close = (empty) => { if (!counted && empty !== true) { setAskEmpty(true); return; } if (out > counted) { say('যা গুনেছেন তার চেয়ে বেশি নেওয়া যায় না'); return; } const clId = uid(); update((d) => d.closings.push({ id: clId, date: t, expected: c.expected, counted, diff, note: why, out, by: user, at: stamp() })); qClosing(clId, t, counted, out, why, empty === true, cnt); say('আজকের দোকান বন্ধ হলো' + (out ? ' — কাল সকালে ড্রয়ারে থাকবে ' + tk(r2(counted - out)) : '')); };
  const handOver = () => { const hd = hand; online(() => api('/handovers', { method: 'POST', body: { id: uuid(), staff_id: hd.byId, payment_ids: hd.list.map((p) => p.id), counted_amount: handCnt, business_date: t } }), () => { update((d) => { d.handovers = d.handovers || []; d.payments.filter((p) => p.held && p.held.byId === hd.byId && !p.handedAt).forEach((p) => { p.handedAt = t; p.handedTo = user; }); d.handovers.push({ date: t, byId: hd.byId, person: hd.by, total: hd.total, counted: handCnt, by: user, at: stamp() }); if (handCnt < hd.total) { d.losses.push({ id: uid(), date: t, pid: null, qty: 0, amount: r2(hd.total - handCnt), reason: 'আদায়ের টাকা কম · ' + hd.by, by: user }); const u = d.staff.find((x) => x.id === hd.byId); if (u) logTo(u, 'আদায়ের টাকা কম জমা দিলেন ' + tk(r2(hd.total - handCnt))); } }); setHand(null); say(hd.by + 'এর ' + tk(handCnt) + ' ড্রয়ারে যোগ হলো'); }); };
  // ---- step 1: what should be in the drawer, line by line (only lines with money) ----
  const tripsToday = (db.trips || []).filter((x) => x.status === 'closed' && (x.closedAt || '').slice(0, 10) === t);
  const counterColl = r2(c.coll - (c.tripCash || 0) - (c.handCash || 0));
  const lines = [
    ['সকালের ক্যাশ', c.open, c.prevClose ? 'গতরাতের গোনা' + (c.prevClose.out ? ' − নেওয়া ' + tk(c.prevClose.out) : '') + (c.late ? (c.late > 0 ? ' + ' : ' − ') + 'বন্ধের পরে ' + tk(Math.abs(c.late)) : '') : c.missed ? 'গতকাল বন্ধ হয়নি — হিসাব থেকে' : 'সেটিংস থেকে', 0],
    ['নগদ বিক্রি', c.sales, '', 1], ['বাকি আদায়', counterColl, '', 1],
    ['ট্রিপ থেকে', c.tripCash || 0, tripsToday.map((x) => x.person).join(', '), 1],
    ['স্টাফের আদায় থেকে', c.handCash || 0, '', 1], ['অনলাইন ক্যাশ করে দিলো', c.cashedOut || 0, '', 1], ['ড্রয়ারে রাখলাম', c.cashIn || 0, '', 1], ['সাপ্লায়ার ফেরতে নগদ', c.supRet || 0, '', 1],
    ['খরচ', c.exp, '', -1], ['সাপ্লায়ারকে দিলাম', c.sup, '', -1], ['নগদ ফেরত', c.refund, '', -1], ['ড্রয়ার থেকে নিলাম', c.cashOut || 0, '', -1],
  ].filter((x, k) => k === 0 || x[1]);
  const fieldNotes = [...openTrips.map((x) => [x.person, r2(db.payments.filter((p) => p.tripId === x.id && !p.handedAt && isCash(p)).reduce((a, p) => a + p.amount, 0)), 'ট্রিপ বন্ধ হলে যোগ হবে', null]), ...held.map((h) => [h.by, h.total, 'বুঝে পেলে যোগ হবে', h])].filter((x) => x[1] > 0);
  const review = [
    ...co.map((x) => ({ key: 'co' + x.id, tag: x.kind === 'sr' ? 'স্টাফের সাপ্লায়ার ফেরত' : 'স্টাফের নগদ', text: x.text + ' · ' + tk(x.amount), sub: x.by, btn: 'ঠিক আছে', act: () => online(() => postReview({ ret: 'return', sp: 'supplier_payment', grn: 'grn', sr: 'supplier_return' }[x.kind], x.id, x.kind === 'sr' ? 'staff_supplier_return' : 'staff_cashout'), () => update((d) => { if (x.kind === 'sr') d.supReturns.find((y) => y.id === x.id).ok = { by: user, t: stamp() }; if (x.kind === 'ret') d.returns.find((y) => y.id === x.id).ok = { by: user, t: stamp() }; if (x.kind === 'sp') d.supplierPayments.find((y) => y.id === x.id).ok = { by: user, t: stamp() }; if (x.kind === 'grn') d.grns.find((y) => y.id === x.id).okPaid = { by: user, t: stamp() }; })) })),
    ...sx.map((e) => ({ key: 'sx' + e.id, tag: 'স্টাফের খরচ', text: e.cat + ' ' + tk(e.amount) + (e.note ? ' · ' + e.note : ''), sub: e.staff, btn: 'ঠিক আছে', act: () => online(() => postReview('expense', e.id, 'staff_expense'), () => update((d) => { d.expenses.find((y) => y.id === e.id).ok = { by: user, t: stamp() }; })) })),
    ...ol.map((x) => ({ key: 'ol' + x.id, tag: 'সীমার বেশি বাকি', text: (cById(db, x.customerId) || {}).name + ' — সীমার চেয়ে ' + tk(x.overLimit.over) + ' বেশি', sub: x.staff + ' · মেমো ' + dn(x.no), btn: 'ঠিক আছে', act: () => online(() => postReview('sale', x.id, 'over_limit'), () => update((d) => { const m = d.sales.find((y) => y.id === x.id); m.overLimit.ok = true; (m.history = m.history || []).push({ t: stamp(), by: user, text: 'সীমার বেশি বাকি — মালিক দেখে ঠিক বললেন' }); })) })),
    ...fl.map((f) => ({ key: f.sale.id + f.idx, tag: f.kind === 'cost' ? 'কেনা দামের নিচে' : 'কম দামে', text: f.it.name + ' ' + tk(f.it.price) + ' বেচলো' + (f.kind === 'cost' ? (can('cost') ? ' (কেনা ' + tk(r2(f.it.cost)) + ')' : '') : ' (কমপক্ষে ' + tk(f.it.min) + ')'), sub: f.sale.staff + ' · মেমো ' + dn(f.sale.no), btn: 'ঠিক আছে', act: () => online(async (fresh) => postReview('sale_line', await saleIdOf(db, fresh, f.sale.id, 'items', f.idx), f.kind === 'cost' ? 'below_cost' : 'below_floor'), () => update((d) => { const sl = d.sales.find((x) => x.id === f.sale.id); sl.items[f.idx].reviewed = true; (sl.history = sl.history || []).push({ t: today(), by: user, text: f.it.name + ' কম দামে বিক্রি — মালিক দেখে ঠিক বললেন' }); })) })),
    ...um.map((f) => ({ key: 'um' + f.sale.id + f.idx, tag: 'মেলাতে হবে', text: '“' + f.it.name + '” লিস্টে নেই, ' + tk(f.it.price), sub: f.sale.staff + ' · কোন মাল বাছুন', btn: 'মেলান', soft: true, act: () => setMatch(f) })),
  ];
  const Step = ({ n, done, children, extra }) => <div className="row" style={{ marginTop: 6 }}><span className="b" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}><span style={{ width: 24, height: 24, borderRadius: 999, background: done ? 'var(--brand-soft)' : 'var(--brand)', color: done ? 'var(--brand-t)' : 'var(--on-brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>{done ? '✓' : bn(n)}</span>{children}</span>{extra}</div>;
  let sn = 0; const N = () => (sn += 1);
  return (
    <>
      <Header title="ক্যাশ মেলানো" sub={'আজ রাত · ' + dmy(t)} right={<button className="iconbtn" style={{ background: 'rgba(255,255,255,.15)', borderRadius: 999, width: 36, height: 36 }} onClick={() => setMenu(true)} aria-label="আরো কাজ"><Ic n="more" s={20} /></button>} />
      <div className="pad stack">
        {c.missed && <div className="warn"><Ic n="warn" s={18} />গতকাল দোকান বন্ধ করা হয়নি — সকালের ক্যাশ হিসাব থেকে ধরা হলো</div>}
        {closed && <div className="card cardpad stack" style={{ gap: 6, background: 'var(--brand-soft)', borderColor: 'transparent' }}>
          <div className="row"><span className="small in"><b>আজ দোকান বন্ধ হয়েছে</b><br />গুনে পেয়েছিলেন {tk(closed.counted)}{closed.out ? ' · নিলেন ' + tk(closed.out) : ''} · {closed.by} {closed.at ? bn(closed.at.slice(11)) : ''}</span>
            <button className="mini" onClick={() => { setFix(true); setFixCnt(closed.counted); setFixOut(closed.out || 0); setFixWhy(''); }}>ঠিক করুন</button></div>
          {(closed.fixes || []).map((f, i) => <div key={i} className="tiny muted">ঠিক করলেন {f.by} · {bn(f.t.slice(11))} · {tk(f.from)} › {tk(f.to)} · {f.why}</div>)}
          {c.expected !== closed.expected && <div className="tiny" style={{ color: 'var(--warn-t)' }}>বন্ধের পরে {tk(Math.abs(r2(c.expected - closed.expected)))} {c.expected > closed.expected ? 'এসেছে' : 'গেছে'} — কাল সকালের হিসাবে নিজে থেকে যোগ হবে</div>}
        </div>}

        <Step n={N()}>আজ ড্রয়ারে থাকার কথা</Step>
        <div className="card cardpad">
          <div className="num" style={{ fontSize: 30 }}>{tk(c.expected)}</div>
          <button className="lg-link" style={{ padding: '4px 0', fontSize: 13 }} onClick={() => setHow(!how)}>কীভাবে হলো? {how ? '▴' : '▾'}</button>
          {how && <div className="card list" style={{ marginTop: 6, boxShadow: 'none' }}>
            {lines.map(([name, v, sub, sign]) => <div key={name} className="row small" style={{ padding: '8px 12px' }}><span>{name}{sub ? <><br /><span className="tiny muted">{sub}</span></> : null}</span><b className={sign > 0 ? 'in' : sign < 0 ? 'out' : ''}>{sign > 0 ? '+ ' : sign < 0 ? '− ' : ''}{tk(v)}</b></div>)}
            {tripsToday.filter((x) => { const got = db.payments.filter((p) => p.tripId === x.id && isCash(p)).reduce((a2, p) => a2 + p.amount, 0); return got !== (x.counted || 0); }).map((x) => { const got = db.payments.filter((p) => p.tripId === x.id && isCash(p)).reduce((a2, p) => a2 + p.amount, 0); return <div key={x.id} className="tiny muted" style={{ padding: '0 12px 6px' }}>{x.person}: আদায় {tk(got)}, পেলেন {tk(x.counted || 0)}{got > (x.counted || 0) ? ' — কম ' + tk(r2(got - (x.counted || 0))) + ' ট্রিপে লেখা হয়েছে' : ''}</div>; })}
            {(db.handovers || []).filter((h) => h.date === t && h.counted < h.total).map((h, i) => <div key={i} className="tiny muted" style={{ padding: '0 12px 6px' }}>{h.person}: আদায় {tk(h.total)}, পেলেন {tk(h.counted)} — কম {tk(r2(h.total - h.counted))} একবার লেখা হয়েছে</div>)}
            {(db.cashMoves || []).filter((x) => x.date === t).map((x) => <div key={x.id} className="tiny muted" style={{ padding: '0 12px 6px' }}>{x.kind === 'in' ? 'রাখলেন' : 'নিলেন'} {tk(x.amount)}{x.note ? ' · ' + x.note : ''} · {x.by} {bn(x.at.slice(11))}</div>)}
            <div className="row small b" style={{ padding: '8px 12px' }}><span>থাকার কথা</span><span>{tk(c.expected)}</span></div>
          </div>}
        </div>
        {fieldNotes.map(([who, amt, note, h]) => <div key={who + note} className="card cardpad row small" style={{ background: 'var(--warn-soft)', borderColor: 'transparent' }}><span style={{ color: 'var(--warn-t)' }}>{who}এর হাতে আছে {tk(amt)}<br /><span className="tiny">{note}</span></span>{h && <button className="mini soft" onClick={() => { setHand(h); setHandCnt(h.total); }}>বুঝে পেলাম</button>}</div>)}

        {c.online.length > 0 && <>
          <Step n={N()} done={c.online.every((g) => g.items.every((x) => x.verified || x.rejected || x.field))}>অনলাইনের টাকা মিলিয়ে নিন</Step>
          <div className="card list">
            {c.online.map((g) => (
              <div key={g.acc}>
                <div className="row" style={{ padding: '10px 14px' }}><PayIcon acc={g.acc} /><span className="b" style={{ flex: 1 }}>{accName(db, g.acc)}</span><b>{tk(g.total)}</b></div>
                {g.items.map((x, i) => (
                  <div key={i} className="row small" style={{ padding: '6px 14px 8px 56px' }}>
                    <span style={{ flex: 1 }}>{tk(x.sent)} · {x.trx || 'TrxID নেই'}<br /><span className="tiny muted">{x.kind === 'sale' ? 'মেমো ' + dn(x.no) : (cById(db, x.customerId) || {}).name}</span></span>
                    {x.field ? <span className="tag">মাঠে আছে</span> : x.rejected ? <span className="tag r">পাইনি · {x.rejected.mode === 'revert' ? 'বাকিতে ফেরত' : 'আমাদের ভুল'}</span> : x.verified ? <span className="tag g">পেয়েছি</span> : <span style={{ display: 'flex', gap: 4 }}>
                      <button className="mini soft" onClick={() => online(async (fresh) => api('/payments/' + (x.kind === 'sale' ? await saleIdOf(db, fresh, (db.sales.find((y) => y.no === x.no) || {}).id, 'pays', x.i) : x.id) + '/verify', { method: 'POST' }), () => update((d) => { if (x.kind === 'sale') { const m = d.sales.find((y) => y.no === x.no); m.pays[x.i].verified = true; (m.history = m.history || []).push({ t: stamp(), by: user, text: accName(d, m.pays[x.i].acc) + ' ' + tk(x.sent) + ' পেয়েছি বলে মিলালেন' }); } else { d.payments.find((y) => y.id === x.id).verified = true; } }))}>পেয়েছি</button>
                      <button className="mini" style={{ color: 'var(--out)' }} onClick={() => { setMiss(x); setMissMode(''); setMissNote(''); }}>পাইনি</button></span>}
                  </div>))}
              </div>))}
          </div>
          <div className="tiny muted">নিজের বিকাশ/ব্যাংক অ্যাপে দেখে মিলান। এই টাকা ড্রয়ারের হিসাবে নেই।</div>
        </>}

        <Step n={N()} done={counted > 0}>ক্যাশ গুনুন</Step>
        <div className="card list">
          {(allNotes ? NOTES : NOTES.filter((n) => n >= 100)).map((n) => <div key={n} className="row" style={{ padding: '8px 14px' }}><span className="tag g" style={{ minWidth: 60, textAlign: 'center', fontSize: 14 }}>৳{bn(n)}</span><Stepper value={cnt[n]} onChange={(v) => setCnt({ ...cnt, [n]: v })} /><span className="b" style={{ minWidth: 64, textAlign: 'right' }}>{bn(n * cnt[n])}</span></div>)}
          {allNotes ? <div className="row" style={{ padding: '8px 14px' }}><span className="tag n" style={{ minWidth: 60, textAlign: 'center', fontSize: 14 }}>খুচরা</span><span style={{ width: 140 }}><AmountField compact value={coins} onChange={setCoins} title="খুচরা ও কয়েন" /></span></div>
            : <button className="li" style={{ justifyContent: 'center', color: 'var(--brand-t)', fontWeight: 600, fontSize: 14 }} onClick={() => setAllNotes(true)}>আরো নোট ও খুচরা ▾</button>}
        </div>
        {counted > 0 ? <div className="card cardpad row" style={{ background: diff < 0 ? 'var(--out-soft)' : diff > 0 ? 'var(--warn-soft)' : 'var(--brand-soft)', borderColor: 'transparent' }}>
            <span className="small">গুনে পেলাম {tk(counted)}</span>
            <b style={{ fontSize: 17, color: diff < 0 ? 'var(--out)' : diff > 0 ? 'var(--warn-t)' : 'var(--brand-t)' }}>{diff === 0 ? 'মিলে গেছে ✓' : tk(Math.abs(diff)) + (diff < 0 ? ' কম' : ' বেশি')}</b>
          </div> : <div className="tiny muted" style={{ padding: '0 2px' }}>নোট গুনলে এখানে দেখাবে মিলেছে কি না</div>}
        {counted > 0 && diff !== 0 && <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="কম/বেশির কারণ লিখুন" aria-label="কারণ" />}

        {review.length > 0 && <>
          <Step n={N()}>দেখে নিন <span className="tiny muted" style={{ fontWeight: 400 }}>({bn(review.length)}টি)</span></Step>
          <div className="card list">
            {review.map((r) => <div key={r.key} className="row" style={{ padding: '10px 14px', alignItems: 'flex-start', gap: 8 }}>
              <span className="tag" style={{ marginTop: 2 }}>{r.tag}</span>
              <span className="small" style={{ flex: 1, minWidth: 0 }}>{r.text}<br /><span className="tiny muted">{r.sub}</span></span>
              <button className={'mini' + (r.soft ? ' soft' : '')} onClick={r.act}>{r.btn}</button>
            </div>)}
          </div>
        </>}

        {!closed && <>
          <Step n={N()}>দিন শেষ</Step>
          <div className="card list">
            <div className="row" style={{ padding: '10px 14px' }}><span className="small">বাড়িতে নিলাম / ব্যাংকে দিলাম<br /><span className="tiny muted">ঐচ্ছিক</span></span><span style={{ width: 130 }}><AmountField compact value={out} onChange={setOut} title="ড্রয়ার থেকে কত নিলেন?" /></span></div>
            {counted > 0 && <div className="row small" style={{ padding: '10px 14px' }}><span className="muted">কাল সকালে ড্রয়ারে থাকবে</span><b>{tk(r2(Math.max(0, counted - out)))}</b></div>}
          </div>
        </>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar">{closed ? <div className="small in b" style={{ flex: 1, textAlign: 'center' }}>আজ দোকান বন্ধ হয়েছে ✓</div> : <button className="btn btn-pri btn-full" onClick={() => close()}>দোকান বন্ধ</button>}</div>
      {menu && <Sheet title="আরো কাজ" onClose={() => setMenu(false)}>
        <div className="card list">
          <button className="li" onClick={() => { setMenu(false); setMove('in'); setMvAmt(0); setMvNote(''); }}><Circle n="plus" size={36} /><span className="b">ড্রয়ারে টাকা রাখলাম</span></button>
          <button className="li" onClick={() => { setMenu(false); setMove('out'); setMvAmt(0); setMvNote(''); }}><Circle n="minus" size={36} /><span className="b">ড্রয়ার থেকে টাকা নিলাম</span></button>
          <button className="li" onClick={() => { setMenu(false); summary(); }}><Circle n="wa" size={36} /><span className="b">সারাংশ হোয়াটসঅ্যাপে পাঠান</span></button>
        </div>
      </Sheet>}
      {match && <ProductPicker title={'“' + match.it.name + '” কোন মাল?'} filter={(p) => p.type !== 'part'} onClose={() => setMatch(null)} onPick={(p) => {
        if (SERVER) enqueue({ path: '/sales/' + match.sale.id + '/lines/' + lineIdOf(match.sale, match.idx) + '/match', uses: [match.sale.id, p.id], label: 'দ্রুত বিক্রি মেলানো · ' + p.name,
          body: { product_id: p.id, variant_id: p.variants[0].id, business_date: today() } });
        update((d) => { const sl = d.sales.find((s) => s.id === match.sale.id); const it = sl.items[match.idx]; const x = pById(d, p.id); (sl.history = sl.history || []).push({ t: today(), by: user, text: 'দ্রুত বিক্রি “' + it.name + '” মেলানো হলো: ' + p.name }); it.pid = p.id; it.vid = x.variants[0].id; it.cost = x.cost; it.min = x.min; it.matched = true; it.reviewed = true; it.costFifo = stockOut(d, p.id, null, it.qty, 'match', 'মেমো ' + dn(match.sale.no), undefined, { no: match.sale.no, idx: match.idx }); });
        say('মিলে গেছে — ' + p.name + ' স্টক থেকে কমলো'); setMatch(null);
      }} />}
      {askEmpty && <Sheet title="ড্রয়ার কি একদম খালি?" onClose={() => setAskEmpty(false)}>
        <div className="stack">
          <div className="small muted">কোনো নোট গোনা হয়নি। এভাবে বন্ধ করলে কাল সকালের ক্যাশ ৳০ থেকে শুরু হবে।</div>
          <div className="grid2"><button className="btn btn-pri" onClick={() => setAskEmpty(false)}>গুনে দিচ্ছি</button><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => { setAskEmpty(false); close(true); }}>হ্যাঁ, খালি (৳০)</button></div>
        </div>
      </Sheet>}
      {move && <Sheet title={move === 'in' ? 'ড্রয়ারে টাকা রাখলাম' : 'ড্রয়ার থেকে টাকা নিলাম'} onClose={() => setMove(null)}>
        <div className="stack">
          <AmountField label="কত টাকা?" value={mvAmt} onChange={setMvAmt} />
          <input className="input" value={mvNote} onChange={(e) => setMvNote(e.target.value)} placeholder={move === 'in' ? 'কেন? যেমন: ভাংতির জন্য, ব্যাংক থেকে তুললাম' : 'কেন? যেমন: বাড়ির খরচ, ব্যাংকে জমা'} aria-label="কারণ" />
          <div className="tiny muted">খরচ নয় — শুধু ড্রয়ারের টাকা রাখা বা নেওয়া। লাভের হিসাবে আসবে না।</div>
          <button className="btn btn-pri btn-full" disabled={!mvAmt} onClick={() => { const k = move; const mid = uid(); online(() => api('/cash-moves', { method: 'POST', body: { id: mid, kind: k, amount: mvAmt, note: mvNote.trim() || null, business_date: t } }), () => { update((d) => { d.cashMoves = d.cashMoves || []; d.cashMoves.push({ id: mid, date: t, kind: k, amount: mvAmt, note: mvNote.trim(), by: user, byId: me.id, at: stamp() }); }); setMove(null); say(k === 'in' ? tk(mvAmt) + ' ড্রয়ারে রাখা হলো' : tk(mvAmt) + ' ড্রয়ার থেকে নেওয়া হলো'); }); }}>রাখুন</button>
        </div>
      </Sheet>}
      {fix && closed && <Sheet title="আজকের গোনা ঠিক করুন" onClose={() => setFix(false)}>
        <div className="stack">
          <AmountField label={'গুনে পেলাম (আগে লিখেছিলেন ' + tk(closed.counted) + ')'} value={fixCnt} onChange={setFixCnt} />
          <AmountField label="বাড়িতে নিলাম / ব্যাংকে দিলাম" value={fixOut} onChange={setFixOut} />
          <input className="input" value={fixWhy} onChange={(e) => setFixWhy(e.target.value)} placeholder="কেন ঠিক করছেন? (দরকারি)" aria-label="কারণ" />
          <div className="tiny muted">কাল সকালের ক্যাশ নিজে থেকে নতুন হিসাবে চলবে। আগের লেখা ইতিহাসে থাকবে।</div>
          <button className="btn btn-pri btn-full" disabled={!fixWhy.trim() || fixOut > fixCnt} onClick={() => { update((d) => { const x = d.closings.find((y) => y.date === t); (x.fixes = x.fixes || []).push({ t: stamp(), by: user, from: x.counted, to: fixCnt, why: fixWhy.trim() }); x.counted = fixCnt; x.out = fixOut; x.diff = r2(fixCnt - x.expected); }); qClosingFix(closed, fixCnt, fixOut, fixWhy.trim()); setFix(false); say('গোনা ঠিক করা হলো'); }}>রাখুন</button>
        </div>
      </Sheet>}
      {hand && <Sheet title={hand.by + 'এর আদায় বুঝে নিন'} onClose={() => setHand(null)}>
        <div className="stack">
          <div className="card list">{hand.list.map((p) => <div key={p.id} className="row small" style={{ padding: '8px 14px' }}><span>{(cById(db, p.customerId) || {}).name}<br /><span className="tiny muted">{dm(p.date)}</span></span><b>{tk(p.amount)}</b></div>)}</div>
          <AmountField label={'গুনে পেলাম (আদায় ' + tk(hand.total) + ')'} value={handCnt} onChange={setHandCnt} />
          {handCnt < hand.total && <div className="small out">কম {tk(r2(hand.total - handCnt))} — {hand.by}এর নামে একবার লেখা হবে</div>}
          <button className="btn btn-pri btn-full" onClick={handOver}>বুঝে পেলাম</button>
        </div>
      </Sheet>}
      {miss && <Sheet title={'পাইনি — ' + tk(miss.sent || miss.amount)} onClose={() => setMiss(null)}>
        <div className="stack">
          <div className="small muted">এই টাকার কী হবে?</div>
          <div className="card list">
            {[['revert', 'কাস্টমারের বাকিতে ফেরত যাক', 'দোকান এখনো টাকা দেবে — তার বাকি আবার বাড়বে'], ['loss', 'আমাদের দিকের ভুল, বাকি কমানোই থাক', 'দোকানের দেওয়া টাকা ঠিক থাকবে — দোকানের লস হিসেবে রিপোর্টে যাবে']].map(([k2, t1, t2]) => (
              <button key={k2} className="li" onClick={() => setMissMode(k2)}>
                <span style={{ width: 22, height: 22, borderRadius: 999, border: '2px solid var(--brand)', background: missMode === k2 ? 'var(--brand)' : 'transparent', flex: 'none' }} />
                <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{t1}</span><span className="tiny muted">{t2}</span></span>
              </button>))}
          </div>
          <input className="input" value={missNote} onChange={(e) => setMissNote(e.target.value)} placeholder="নোট (দরকারি) — যেমন: TrxID ভুল, দোকান পাঠায়নি" aria-label="নোট" />
          <button className="btn btn-danger btn-full" disabled={!missMode || !missNote.trim()} onClick={() => online(async (fresh) => api('/payments/' + (miss.kind === 'sale' ? await saleIdOf(db, fresh, (db.sales.find((y) => y.no === miss.no) || {}).id, 'pays', miss.i) : miss.id) + '/reject', { method: 'POST', body: { mode: missMode, note: missNote.trim() } }), () => { update((d) => { rejectOnline(d, miss, missMode, missNote.trim()); }); setMiss(null); say(missMode === 'revert' ? 'কাস্টমারের বাকিতে ফেরত গেল' : 'লস হিসেবে লেখা হলো'); })}>রাখুন</button>
        </div>
      </Sheet>}
    </>
  );
}

/* ================= REPORTS ================= */
function Reports() {
  const { db, go } = useApp();
  const [days, setDays] = useState(7);
  const r = periodReport(db, days);
  const max = r.top.length ? r.top[0][1] : 1;
  const receivable = db.customers.reduce((a, c) => a + customerDue(db, c.id), 0);
  const payable = db.suppliers.reduce((a, s) => a + supplierDue(db, s.id), 0);
  const rates = db.products.filter((p) => p.type !== 'part').map((p) => ({ p, sold: soldQty(db, p.id), rep: replacedQty(db, p.id) })).filter((x) => x.sold > 0).map((x) => ({ ...x, rate: Math.round((x.rep / x.sold) * 1000) / 10 })).sort((a, b) => b.rate - a.rate);
  const Card = ({ t, v, cls, sub }) => <div className="card cardpad"><div className="tiny muted">{t}</div><div className={'num ' + (cls || '')} style={{ fontSize: 21 }}>{v}</div>{sub && <div className="tiny muted">{sub}</div>}</div>;
  return (
    <>
      <Header title="রিপোর্ট" sub={'লাভ হিসাব: ' + (db.settings.costing === 'fifo' ? 'পুরনো মাল আগে' : 'গড় দাম')} right={<span className="own">মালিক</span>} />
      <div className="pad stack">
        <div className="seg">{[[1, 'আজ'], [7, '৭ দিন'], [30, '৩০ দিন']].map(([key, t]) => <button key={key} className={days === key ? 'on' : ''} onClick={() => setDays(key)}>{t}</button>)}</div>
        <div className="grid2">
          <Card t="বিক্রি" v={tk(r2(r.revenue))} sub={bn(r.count) + 'টি মেমো' + (r.retAmt ? ' · ফেরত বাদ ' + tk(r.retAmt) : '')} />
          <Card t="মালের লাভ" v={tk(r2(r.gross))} cls="in" sub={'কেনা দাম ' + tk(r2(r.cogs))} />
          <Card t="দোকানের খরচ" v={tk(r.exp)} cls="out" />
          <Card t="ওয়ারেন্টি ও নষ্টের খরচ" v={tk(r.warranty)} cls="out" />
        </div>
        <div className="card cardpad row" style={{ background: r.net >= 0 ? 'var(--brand)' : 'var(--out)', color: '#FFFFFF', borderColor: 'transparent' }}><span className="b">আসল লাভ</span><span className="num" style={{ fontSize: 28 }}>{tk(r2(r.net))}</span></div>
        {r.top.length > 0 && <div className="card cardpad stack" style={{ gap: 10 }}><div className="b">বেশি বিক্রি হওয়া মাল</div>
          {r.top.map(([n, v]) => <div key={n}><div className="row small"><span>{n}</span><b>{tk(v)}</b></div><div className="barline" style={{ marginTop: 4 }}><div style={{ width: (v / max) * 100 + '%' }} /></div></div>)}</div>}
        <div className="card cardpad"><div className="b" style={{ marginBottom: 6 }}>কোন মাল বেশি বদলাতে হচ্ছে</div>
          {rates.map((x) => <div key={x.p.id} className="row small" style={{ padding: '4px 0' }}><span>{x.p.name}</span><span>{bn(x.rep)}/{bn(x.sold)} · <b className={x.rate >= 5 ? 'out' : ''}>{bn(x.rate)}%</b></span></div>)}
          <div className="tiny muted" style={{ marginTop: 4 }}>৫% এর বেশি হলে ব্যাচ বা সাপ্লায়ার দেখুন</div></div>
        {Object.keys(r.byStaff).length > 0 && <div className="card cardpad"><div className="b" style={{ marginBottom: 4 }}>কে কত বেচলো</div>{Object.entries(r.byStaff).map(([key, v]) => <div key={key} className="row small"><span>{key}</span><b>{tk(v)}</b></div>)}</div>}
        <div className="grid2">
          <button className="card cardpad" style={{ textAlign: 'left', color: 'var(--ink)' }} onClick={() => go('khata')}><div className="tiny muted">আমি পাবো (বাকি)</div><div className="num in" style={{ fontSize: 20 }}>{tk(receivable)}</div></button>
          <button className="card cardpad" style={{ textAlign: 'left', color: 'var(--ink)' }} onClick={() => go('suppliers', { filter: 'due' })}><div className="tiny muted">আমি দেবো (সাপ্লায়ার)</div><div className="num out" style={{ fontSize: 20 }}>{tk(payable)}</div></button>
        </div>
      </div>
    </>
  );
}

/* ================= MORE & SETTINGS ================= */
function More() {
  const { go, owner, can, user, me, db, logout } = useApp();
  const hasTrip = (db.trips || []).some((t) => t.status === 'open' && t.personId === me.id);
  const ok = (k) => !k || (k === 'OWNER' ? owner : k === 'TRIP' ? hasTrip : k.split('|').some((x) => can(x)));
  const groups = [
    ['তালিকা', [['stock', 'box', 'মাল', ''], ['suppliers', 'supplier', 'সাপ্লায়ার', 'grn'], ['khata', 'buyers', 'কাস্টমার / বায়ার', 'customers']]],
    ['অর্ডার', [['orderNew', 'plus', 'অর্ডার নিন', 'order'], ['orders', 'receipt', 'কাস্টমারের অর্ডার', 'order|sell']]],
    ['লেনদেন', [['deliveries', 'truck', 'ডেলিভারি', 'OWNER'], ['myTrip', 'route', 'আমার ডেলিভারি', 'TRIP'], ['purchase', 'grn', 'মাল কেনা (GRN)', 'grn'], ['returns', 'ret', 'ফেরত', 'returns'], ['repairs', 'wrench', 'মেরামত', 'OWNER'], ['assembly', 'build', 'মাল তৈরি', 'make'], ['expense', 'tea', 'খরচ', 'expense']]],
    ['হিসাব', [['memos', 'receipt', 'মেমো তালিকা', 'memos'], ['grns', 'grn', 'GRN তালিকা', 'grn'], ['returnsList', 'ret', 'ফেরত ও বদল', 'retList'], ['suppliers', 'wallet', 'সাপ্লায়ার খাতা', 'grn', { filter: 'due' }], ['closing', 'cash', 'ক্যাশ মেলানো', 'closing'], ['reports', 'chart', 'রিপোর্ট', 'reports']]],
    ['দোকান চালানো', [['categories', 'tag', 'ক্যাটাগরি', 'cats'], ['lines', 'clip', 'লাইন', 'lines'], ['staffs', 'people', 'স্টাফ ও অনুমতি', 'OWNER'], ['settings', 'gear', 'সেটিংস', ''], ['imports', 'sheet', 'Excel থেকে আনুন', 'import']]],
  ];
  return (
    <>
      <Header title="আরো" noBack right={<SyncBadge />} />
      <div className="pad stack">
        <div className="card li" style={{ cursor: 'default' }}><Circle n="user" size={44} /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{user}</span><span className="tiny muted">{(roleOf(db, me) || {}).name} · {bn(me.phone)}</span></span><button className="mini" onClick={logout}><Ic n="logout" s={16} />বের হন</button></div>
        {(() => {
          const visGroups = groups.map(([title, items]) => [title, items.filter((i) => ok(i[3]) && screenOn(i[0]))]).filter(([, v]) => v.length);
          const total = visGroups.reduce((a, [, v]) => a + v.length, 0);
          // few items spread over many cards looks empty: show one neat grid instead
          return visGroups.length > 1 && (total <= 12 || total < visGroups.length * 3) ? [['আপনার কাজ', visGroups.flatMap(([, v]) => v).filter((x, i, arr) => arr.findIndex((y) => y[0] === x[0] && y[2] === x[2]) === i)]] : visGroups;
        })().map(([title, items]) => {
          const vis = items;
          if (!vis.length) return null;
          return (
            <div key={title} className="group">
              <div className="group-t">{title}</div>
              <div className="grid4">{vis.map(([sc, ic, t, , params], n) => <button key={sc + n} className="qa" onClick={() => go(sc, params || {})}><Circle n={ic} size={48} />{t}</button>)}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
// ---------- record history (read-only): latest 5 on the record, the rest on its own page ----------
function histOf(db, src) {
  const k = src.k;
  if (k === 'product') {
    const p = pById(db, src.id); if (!p) return { title: 'মাল', items: [] };
    const old = db.priceLog.filter((l) => l.pid === p.id && !l.logged).map((l) => ({ t: l.date + ' 00:00', by: l.by || '', text: (l.field === 'ws' ? 'পাইকারি দাম ' : 'কমপক্ষে দাম ') + tk(l.from) + ' › ' + tk(l.to) }));
    return { title: p.name, items: [...(p.log || []), ...old] };
  }
  if (k === 'customer') { const c = cById(db, src.id); return { title: c ? c.name : '', items: (c && c.log) || [] }; }
  if (k === 'supplier') { const x = sById(db, src.id); return { title: x ? x.name : '', items: (x && x.log) || [] }; }
  if (k === 'staff') { const u = db.staff.find((x) => x.id === src.id); return { title: u ? u.name : '', items: (u && u.log) || [] }; }
  if (k === 'role') { const r = db.roles.find((x) => x.id === src.id); return { title: r ? r.name : '', items: (r && r.log) || [] }; }
  if (k === 'line') { const l = db.lines.find((x) => x.id === src.id); return { title: l ? l.name : '', items: (l && l.log) || [] }; }
  if (k === 'settings') return { title: 'সেটিংস', items: db.settingsLog || [] };
  if (k === 'grn') {
    const g = grnByNo(db, src.no); if (!g) return { title: 'GRN', items: [] };
    return { title: 'GRN ' + dn(g.no), items: [
      ...(g.by ? [{ t: g.at || g.date + ' 00:00', by: g.by, text: 'মাল গ্রহণ করলেন · ' + bn(g.items.length) + 'টি মাল' + (g.paid ? ' · দিলেন ' + tk(g.paid) : '') }] : []),
      ...db.supplierPayments.filter((x) => x.grnNo === g.no).map((x) => ({ t: x.at || x.date + ' 00:00', by: x.by || '', text: 'টাকা দিলেন ' + tk(x.amount) })),
    ] };
  }
  return { title: '', items: [] };
}
const newestFirst = (items) => (items || []).slice().sort((a, b) => (a.t < b.t ? 1 : -1));
function HistRow({ h }) {
  return (
    <div className="row" style={{ padding: '9px 14px', alignItems: 'flex-start' }}>
      <span className="small" style={{ flex: 1 }}>{h.text}</span>
      <span className="tiny muted" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{h.by || '—'}<br />{dmy(h.t.slice(0, 10))}{h.t.slice(11) !== '00:00' ? ' ' + bn(h.t.slice(11)) : ''}</span>
    </div>
  );
}
function History({ src, title = 'ইতিহাস', empty = 'শুরুর তথ্য — আগের কাজের নাম রাখা নেই' }) {
  const { db, go } = useApp();
  const list = newestFirst(histOf(db, src).items);
  return (
    <>
      <div className="sec">{title}</div>
      <div className="card list">
        {!list.length && <div className="small muted" style={{ padding: '10px 14px' }}>{empty}</div>}
        {list.slice(0, 5).map((h, i) => <HistRow key={i} h={h} />)}
        {list.length > 5 && <button className="li" style={{ justifyContent: 'center', color: 'var(--brand-t)', fontWeight: 600, fontSize: 14 }} onClick={() => go('history', { src, title })}>সব দেখুন ({bn(list.length)})<Ic n="next" s={16} /></button>}
      </div>
    </>
  );
}
function HistoryPage({ src, title }) {
  const { db } = useApp();
  const h = histOf(db, src);
  const [month, setMonth] = useState('');
  const all = newestFirst(h.items).map((x) => ({ ...x, date: x.t.slice(0, 10) }));
  const list = all.filter((x) => !month || x.date.startsWith(month));
  const [shown, sentinel, more] = usePaged('hist:' + JSON.stringify(src) + month, list.length);
  return (
    <>
      <Header title={title || 'ইতিহাস'} sub={h.title + ' · ' + bn(all.length) + 'টি কাজ'} />
      <div className="pad stack">
        <MonthFilter rows={all} value={month} onChange={setMonth} />
        <div className="card" style={{ overflow: 'visible' }}>
          {!list.length && <div className="empty">কিছু নেই</div>}
          {groupByMonth(list.slice(0, shown)).map((g) => (
            <div key={g.ym}>
              <div className="mhead">{g.label}</div>
              {g.rows.map((x, i) => <div key={i} style={{ borderTop: '1px solid var(--line)' }}><HistRow h={x} /></div>)}
            </div>
          ))}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
    </>
  );
}
function Section({ t, children }) { return <div className="card cardpad stack" style={{ gap: 10 }}><div className="b">{t}</div>{children}</div>; }
function Check({ label, value, onChange }) { return <label className="row small" style={{ justifyContent: 'flex-start', gap: 10 }}><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--brand)' }} />{label}</label>; }
// ---------- server mode: shop settings + payment accounts bodies (step 2g-2) ----------
const setBody = (x) => ({ name: x.shop, address: x.address || null, phone: x.phone || null, costing: x.costing, rounding: x.rounding, opening_cash_amount: x.openingCash || 0,
  digits: x.digits || 'bn', trx_required: !!x.trxRequired, printer_width: Number(x.printer) || 58,
  barcode_label: { on: !!x.barcode.on, size: x.barcode.size, show_price: !!x.barcode.showPrice, show_shop: !!x.barcode.showShop, after_grn: !!x.barcode.afterGrn } });
const catCall = (db, k) => (db.categories.some((x) => x.id === k.id)
  ? api('/categories/' + k.id, { method: 'PATCH', body: { name: k.name, parent_id: k.parentId || null } })
  : api('/categories', { method: 'POST', body: { id: k.id, name: k.name, parent_id: k.parentId || null } }));
const accBody = (db, a) => ({ name: a.name, number: a.number, holder_staff_id: a.holder === 'owner' ? (db.staff.find((u) => u.role === 'owner') || {}).id : a.holder, charge_percent: a.charge || null });

function Settings() {
  const { db, update: rawUpdate, say, setDb, owner, me, logout, theme, setTheme, online } = useApp();
  // every settings change is written to the settings history. Server mode (decision 18): online only;
  // `call` = the server request (payment accounts); without it the changed shop settings are sent.
  const update = (fn, quiet, what, call) => {
    const apply = () => rawUpdate((d) => { fn(d); if (what) { d.settingsLog = d.settingsLog || []; logTo({ log: d.settingsLog }, what); } }, quiet);
    if (!SERVER) return apply();
    if (!call) { const n = clone(db); fn(n); const body = diff(setBody(db.settings), setBody(n.settings)); call = Object.keys(body).length ? () => api('/shop-settings', { method: 'PATCH', body }) : null; }
    return call ? online(call, apply) : apply();
  };
  const [confirm, setConfirm] = useState(null); const [shop, setShop] = useState(false);
  const [f, setF] = useState({ shop: db.settings.shop, address: db.settings.address, phone: db.settings.phone });
  const bc = db.settings.barcode;
  const setBc = (patch) => update((d) => { Object.assign(d.settings.barcode, patch); if (patch.on) ensureBarcodes(d); }, true, 'বারকোড: ' + Object.entries(patch).map(([k, v]) => ({ on: v ? 'চালু' : 'বন্ধ', size: 'মাপ ' + v, showPrice: 'দাম ' + (v ? 'দেখাবে' : 'দেখাবে না'), showShop: 'দোকানের নাম ' + (v ? 'দেখাবে' : 'দেখাবে না'), afterGrn: 'মাল কেনার পর ' + (v ? 'জিজ্ঞেস করবে' : 'জিজ্ঞেস করবে না') }[k])).join(', '));
  return (
    <>
      <Header title="সেটিংস" />
      <div className="pad stack">
        {owner && <Section t="দোকানের তথ্য">
          <div className="row"><span><b>{db.settings.shop}</b><br /><span className="tiny muted">{db.settings.address} · {bn(db.settings.phone)}</span></span><button className="mini" onClick={() => setShop(true)}><Ic n="edit" s={16} />বদলান</button></div>
        </Section>}
        <Section t="থিম">
          <div className="seg">{['system', 'light', 'dark'].map((k) => <button key={k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)}><Ic n={THEME_ICON[k]} s={16} /> {THEME_NAMES[k]}</button>)}</div>
          <div className="tiny muted">এই ফোনেই রাখা হয় — প্রত্যেকে নিজের ফোনে পছন্দমতো রাখতে পারেন। “ফোনের মতো” মানে ফোন রাতে ডার্ক হলে অ্যাপও ডার্ক।</div>
        </Section>
        <Section t="আপনার অ্যাকাউন্ট">
          <div className="row"><span><b>{me.name}</b><br /><span className="tiny muted">{(roleOf(db, me) || {}).name} · {bn(me.phone)}</span></span><button className="mini" onClick={logout}><Ic n="logout" s={16} />বের হন</button></div>
          <div className="tiny muted">একই ফোনে অন্য কেউ চালাতে চাইলে “বের হন” চেপে নিজের নম্বর আর পিন দিয়ে ঢুকবেন। পিন বদলাতে মালিককে বলুন।</div>
        </Section>
        {owner && <>
          <Section t="লাভ কীভাবে হিসাব হবে?">
            <div className="seg">{[['avg', 'গড় দাম'], ['fifo', 'পুরনো মাল আগে']].map(([k, t]) => <button key={k} className={db.settings.costing === k ? 'on' : ''} onClick={() => update((d) => { d.settings.costing = k; }, true, 'লাভের হিসাব › ' + t)}>{t}</button>)}</div>
            <div className="tiny muted">উদাহরণ: ৫০টি ১৫০ টাকায়, পরে ৩০টি ১৪০ টাকায় কিনলেন। গড় দামে প্রতিটি প্রায় ১৪৬ ধরা হয়। “পুরনো মাল আগে” তে প্রথম ৫০টি বিক্রি ১৫০ ধরে, পরের ৩০টি ১৪০ ধরে। বেচার দাম কখনো নিজে বদলায় না।</div>
          </Section>
          <Section t="টাকা নেওয়ার মাধ্যম"><PayAccounts update={update} /></Section>
          <Section t="সংখ্যা কীভাবে দেখাবে">
            <div className="seg" data-keep>{[['bn', 'বাংলা (১২৩)'], ['en', 'English (123)']].map(([k, t]) => <button key={k} className={(db.settings.digits || 'bn') === k ? 'on' : ''} onClick={() => update((d) => { d.settings.digits = k; }, true, 'সংখ্যা › ' + t)}>{t}</button>)}</div>
            <div className="tiny muted">দাম, স্টক, তারিখ, মেমো আর হোয়াটসঅ্যাপ লেখায় এই সংখ্যা দেখাবে। লেখা বাংলাই থাকবে।</div>
          </Section>
          <Section t="মেমোর মোট রাউন্ড">
            <div className="seg">{[['off', 'বন্ধ'], ['near', 'কাছের টাকায়'], ['down', 'নিচের টাকায়']].map(([k, t]) => <button key={k} className={db.settings.rounding === k ? 'on' : ''} onClick={() => update((d) => { d.settings.rounding = k; }, true, 'মেমোর রাউন্ড › ' + t)}>{t}</button>)}</div>
            <div className="tiny muted">{db.settings.rounding === 'near' ? '৳১২৪.৫০ › ৳১২৫, ৳১২৪.৪০ › ৳১২৪' : db.settings.rounding === 'down' ? 'সবসময় কাস্টমারের পক্ষে: ৳১২৪.৯০ › ৳১২৪' : 'যত টাকা হয় ঠিক ততই: ৳১২৪.৫০'}। মেমোতে “রাউন্ড” লাইন দেখাবে, হিসাব মিলে থাকবে। শুধু বিক্রির মেমোতে — মাল কেনায় না।</div>
          </Section>
          <Section t="বারকোড (ঐচ্ছিক)">
            <Check label="বারকোড চালু করুন" value={bc.on} onChange={(v) => setBc({ on: v })} />
            {!bc.on && <div className="tiny muted">চালু করলে প্রতিটি মালের জন্য বারকোড নম্বর তৈরি হবে, লেবেল প্রিন্ট করা যাবে, বিক্রি আর মাল কেনায় স্ক্যান করা যাবে।</div>}
            {bc.on && <>
              <div className="lbl">লেবেলের মাপ<div className="seg">{[['38x25', '৩৮×২৫ মিমি'], ['50x25', '৫০×২৫ মিমি']].map(([k, t]) => <button key={k} className={bc.size === k ? 'on' : ''} onClick={() => setBc({ size: k })}>{t}</button>)}</div></div>
              <Check label="লেবেলে দাম দেখাবে" value={bc.showPrice} onChange={(v) => setBc({ showPrice: v })} />
              <Check label="লেবেলে দোকানের নাম দেখাবে" value={bc.showShop} onChange={(v) => setBc({ showShop: v })} />
              <Check label="মাল কেনার পর লেবেল প্রিন্টের কথা বলবে" value={bc.afterGrn} onChange={(v) => setBc({ afterGrn: v })} />
              <div className="tiny muted">নম্বর “২” দিয়ে শুরু — কোম্পানির বারকোডের সাথে মিলবে না। USB/ব্লুটুথ স্ক্যানার খোঁজার ঘরে টাইপ করার মতো কাজ করে।</div>
            </>}
          </Section>
          <Section t="প্রথম দিনের সকালের ক্যাশ"><div className="tiny muted">এরপর প্রতিদিন গতরাতের গোনা টাকা থেকে নিজে থেকেই শুরু হবে।</div><AmountField value={db.settings.openingCash} onChange={(v) => update((d) => { d.settings.openingCash = v; }, false, 'সকালের ক্যাশ › ' + tk(v))} title="সকালে ক্যাশে কত ছিল?" /></Section>
          <Section t="মেমো প্রিন্টার">
            <div className="seg">{[['58', '৫৮ মিমি'], ['80', '৮০ মিমি']].map(([k, t]) => <button key={k} className={db.settings.printer === k ? 'on' : ''} onClick={() => update((d) => { d.settings.printer = k; }, true, 'মেমো প্রিন্টার › ' + t)}>{t}</button>)}</div>
            <div className="tiny muted">ব্লুটুথ প্রিন্টার জোড়া লাগানো পরের ধাপে। এখন ফোনের প্রিন্ট দিয়ে মেমো ছাপা যায়।</div>
          </Section>
          <History src={{ k: 'settings' }} title="সেটিংসে কে কী বদলালো" empty="এখনো কিছু বদলানো হয়নি" />
          <Section t="ডেমো তথ্য"><div className="tiny muted" style={{ marginBottom: 6 }}>ডেটা রাখা হচ্ছে: {repo.driver() === 'indexeddb' ? 'IndexedDB' : 'localStorage'} (ফোনের ব্রাউজারে)</div>
            <div className="grid2">
              <button className="btn btn-sec" style={{ fontSize: 14, minHeight: 48 }} onClick={() => setConfirm('small')}>ছোট ডেমো</button>
              <button className="btn btn-sec" style={{ fontSize: 14, minHeight: 48 }} onClick={() => setConfirm('big')}>বড় ডেমো</button>
            </div>
            <div className="tiny muted">বড় ডেমো: ৩০০ দোকান, প্রায় ২,০০০ মাল, ২০০+ ক্যাটাগরি — অনেক তথ্যে অ্যাপ কেমন চলে দেখানোর জন্য। এখন: {db.settings.demo === 'big' ? 'বড়' : 'ছোট'}।</div>
          </Section>
        </>}
      </div>
      {shop && <Sheet title="দোকানের তথ্য" onClose={() => setShop(false)}>
        <div className="stack">
          <label className="lbl">দোকানের নাম<input className="input" value={f.shop} onChange={(e) => setF({ ...f, shop: e.target.value })} /></label>
          <label className="lbl">ঠিকানা<input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label className="lbl">মোবাইল<input className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <button className="btn btn-pri btn-full" onClick={() => { update((d) => { Object.assign(d.settings, f); }, false, 'দোকানের তথ্য বদলালো'); setShop(false); say('দোকানের তথ্য রাখা হলো'); }}>রাখুন</button>
        </div>
      </Sheet>}
      {confirm && <Sheet title="ডেমো নতুন করে শুরু?" onClose={() => setConfirm(null)}>
        <div className="stack"><div className="muted">আপনার যোগ করা সব বিক্রি ও মাল মুছে {confirm === 'big' ? 'বড়' : 'ছোট'} ডেমো তথ্য আসবে।</div>
          <button className="btn btn-danger btn-full" onClick={() => { const n = repo.reset(confirm); repo.save(n); setDb(n); setConfirm(null); say('ডেমো নতুন করে শুরু হলো'); }}>হ্যাঁ, শুরু থেকে</button></div>
      </Sheet>}
    </>
  );
}

/* ================= LISTS: memos, GRNs, returns ================= */
const DATE_OPTS = [['all', 'সব'], ['today', 'আজ'], ['yday', 'গতকাল'], ['7', '৭ দিন'], ['month', 'এই মাস'], ['custom', 'তারিখ বাছুন']];
function dateRange(f) {
  const t = today();
  if (f.k === 'today') return [t, t];
  if (f.k === 'yday') { const y = dayISO(-1); return [y, y]; }
  if (f.k === '7') return [dayISO(-6), t];
  if (f.k === 'month') return [t.slice(0, 8) + '01', t];
  if (f.k === 'custom') return [f.from || '0000', f.to || '9999'];
  return ['0000', '9999'];
}
function DateFilter({ value, onChange }) {
  return (
    <>
      <div className="chips">{DATE_OPTS.map(([k, t]) => <button key={k} className={value.k === k ? 'on' : ''} onClick={() => onChange({ ...value, k })}>{t}</button>)}</div>
      {value.k === 'custom' && <div className="grid2">
        <label className="lbl">থেকে<input className="input" type="date" value={value.from || ''} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
        <label className="lbl">পর্যন্ত<input className="input" type="date" value={value.to || ''} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
      </div>}
    </>
  );
}
const dayLabel = (iso) => (iso === today() ? 'আজ · ' + dmy(iso) : iso === dayISO(-1) ? 'গতকাল · ' + dmy(iso) : dmy(iso));
function groupByDay(rows) {
  const out = []; let cur = null;
  rows.forEach((r) => { if (!cur || cur.d !== r.date) { cur = { d: r.date, rows: [] }; out.push(cur); } cur.rows.push(r); });
  return out;
}
function FilterButton({ n, onClick }) {
  return <button className="mini" style={{ height: 52, gap: 6 }} onClick={onClick}><Ic n="dots" s={18} />ফিল্টার{n ? <span className="tag g">{bn(n)}</span> : null}</button>;
}
function Totals({ items }) {
  return <div className="grid4" style={{ gap: 6 }}>{items.map(([t, v, cls]) => <div key={t} className="card" style={{ padding: '8px 6px', textAlign: 'center' }}><div className={'num ' + (cls || '')} style={{ fontSize: 15 }}>{v}</div><div className="tiny muted">{t}</div></div>)}</div>;
}
function Opt({ label, opts, value, onChange }) {
  return <div className="lbl">{label}<div className="chips" style={{ flexWrap: 'wrap' }}>{opts.map(([k, t]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{t}</button>)}</div></div>;
}

function Memos() {
  const { db, go } = useApp();
  const [q, setQ] = useState(''); const [dt, setDt] = useState({ k: 'all' }); const [open, setOpen] = useState(false); const [bp, setBp] = useState(false);
  const [f, setF] = useState({ buyer: null, pay: '', type: '', staff: '', line: '', flag: false, status: '', del: '' });
  const [from, to] = dateRange(dt);
  const qd = en(q).replace(/\D/g, '');
  const list = db.sales.filter((s) => {
    if (s.date < from || s.date > to) return false;
    const c = s.customerId ? cById(db, s.customerId) : null;
    if (q.trim() && !(String(s.no) === qd || (c && (c.name.includes(q.trim()) || (qd && (c.phone || '').replace(/\D/g, '').includes(qd)))))) return false;
    if (f.buyer && s.customerId !== f.buyer) return false;
    if (f.pay === 'cash' && s.due !== 0) return false;
    if (f.pay === 'credit' && !(s.paid === 0 && s.due > 0)) return false;
    if (f.pay === 'part' && !(s.paid > 0 && s.due > 0)) return false;
    if (f.type && s.kind !== f.type) return false;
    if (f.staff && s.staff !== f.staff) return false;
    if (f.line && !(c && c.line === f.line)) return false;
    if (f.flag && !s.items.some((i) => !i.quick && i.price < i.min)) return false;
    if (f.status === 'ret' && !db.returns.some((r) => r.saleNo === s.no && r.type === 'commercial')) return false;
    if (f.status === 'rep' && !db.returns.some((r) => r.saleNo === s.no && r.type === 'warranty')) return false;
    if (f.status === 'void' && !s.cancelled) return false;
    if (f.del === 'hand' && isDel(s)) return false;
    if (f.del && f.del !== 'hand' && !(isDel(s) && s.delivery.status === f.del)) return false;
    return true;
  }).slice().reverse();
  const [shown, sentinel, more] = usePaged('memos:' + q + JSON.stringify(dt) + JSON.stringify(f), list.length);
  const counted = list.filter((s) => !s.cancelled && s.kind === 'sale' && !notYet(s));
  const billed = r2(counted.reduce((a, s) => a + s.total, 0));
  const nos = new Set(counted.map((s) => s.no));
  const actual = r2(counted.reduce((a, s) => a + effTotal(s), 0) - db.returns.filter((r) => r.type === 'commercial' && !r.tripId && nos.has(r.saleNo)).reduce((a, r) => a + r.amount, 0));
  const waiting = list.filter((s) => !s.cancelled && notYet(s));
  const nf = ['buyer', 'pay', 'type', 'staff', 'line', 'flag', 'status', 'del'].filter((k) => f[k]).length;
  const staffs = [...new Set([...db.staff.map((u) => u.name), ...db.sales.map((x) => x.staff)])];
  return (
    <>
      <Header title="মেমো তালিকা" sub={bn(db.sales.length) + 'টি মেমো'} />
      <div className="pad stack">
        <div style={{ display: 'flex', gap: 8 }}><div style={{ flex: 1 }}><SearchBox value={q} onChange={setQ} placeholder="মেমো নং, নাম বা মোবাইল" /></div><FilterButton n={nf} onClick={() => setOpen(true)} /></div>
        <DateFilter value={dt} onChange={setDt} />
        {f.buyer && <div className="row small"><span>কাস্টমার: <b>{cById(db, f.buyer).name}</b></span><button className="mini" onClick={() => setF({ ...f, buyer: null })}>সরান</button></div>}
        {waiting.length > 0 && <div className="tiny muted" style={{ padding: '0 2px' }}>ডেলিভারি বাকি {bn(waiting.length)}টি মেমো · {tk(waiting.reduce((a, s) => a + s.total, 0))} — বিক্রিতে ধরা হয়নি</div>}
        <div className="card cardpad row small"><span>বিল হয়েছে <b>{tk(billed)}</b></span><span>আসল বিক্রি <b className="in">{tk(actual)}</b></span></div>
        {billed !== actual && <div className="tiny muted" style={{ padding: '0 2px' }}>আসল বিক্রি = ফেরত আর না-পৌঁছানো মাল বাদে — রিপোর্টের সাথে মেলে</div>}
        <Totals items={[['মেমো', bn(counted.length)], ['বিল', tk(billed)], ['নগদ', tk(counted.reduce((a, s) => a + s.paid, 0)), 'in'], ['বাকি', tk(counted.reduce((a, s) => a + s.due, 0)), 'out']]} />
        <div className="card" style={{ overflow: 'visible' }}>
          {!list.length && <div className="empty">কোনো মেমো নেই</div>}
          {groupByDay(list.slice(0, shown)).map((g) => (
            <div key={g.d}>
              <div className="mhead">{dayLabel(g.d)}</div>
              {g.rows.map((s) => { const c = s.customerId ? cById(db, s.customerId) : null; const bd = memoBadges(db, s); return (
                <button key={s.id} className="li" style={{ borderTop: '1px solid var(--line)', opacity: s.cancelled ? 0.6 : 1 }} onClick={() => go('bill', { no: s.no })}>
                  <span className="num" style={{ fontSize: 16, minWidth: 48 }}>{dn(s.no)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="b" style={{ display: 'block', textDecoration: s.cancelled ? 'line-through' : 'none' }}>{c ? c.name : 'সাধারণ কাস্টমার'}</span>
                    <span className="tiny muted">{s.time || ''} · {s.staff} · {bn(s.items.length)}টি মাল</span>
                    {bd.length > 0 && <span style={{ display: 'flex', gap: 4, marginTop: 3, flexWrap: 'wrap' }}>{bd.map(([cl, t]) => <span key={t} className={cl}>{t}</span>)}</span>}
                  </span>
                  <span style={{ textAlign: 'right' }}><span className="b" style={{ display: 'block' }}>{tk(s.total)}</span>{s.due > 0 && <span className="tiny out">বাকি {tk(s.due)}</span>}</span>
                </button>); })}
            </div>
          ))}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
      {open && <Sheet title="ফিল্টার" onClose={() => setOpen(false)}>
        <div className="stack">
          <button className="card li" onClick={() => setBp(true)}><Ava c={f.buyer ? cById(db, f.buyer) : null} /><span style={{ flex: 1 }} className="b">{f.buyer ? cById(db, f.buyer).name : 'সব কাস্টমার'}</span><Ic n="next" s={18} /></button>
          <Opt label="টাকা" value={f.pay} onChange={(v) => setF({ ...f, pay: v })} opts={[['', 'সব'], ['cash', 'নগদ'], ['credit', 'বাকি'], ['part', 'কিছু বাকি']]} />
          {featureOn('returns') && <Opt label="ধরন" value={f.type} onChange={(v) => setF({ ...f, type: v })} opts={[['', 'সব'], ['sale', 'বিক্রি'], ['replace', 'ওয়ারেন্টি বদল']]} />}
          <Opt label="অবস্থা" value={f.status} onChange={(v) => setF({ ...f, status: v })} opts={[['', 'সব'], ...(featureOn('returns') ? [['ret', 'ফেরত আছে'], ['rep', 'বদল হয়েছে']] : []), ['void', 'বাতিল']]} />
          {featureOn('delivery') && <Opt label="ডেলিভারি" value={f.del} onChange={(v) => setF({ ...f, del: v })} opts={[['', 'সব'], ['hand', 'হাতে হাতে'], ['pending', 'পাঠানো বাকি'], ['onway', 'পথে'], ['partial', 'আংশিক'], ['delivered', 'পৌঁছেছে'], ['returned', 'ফেরত এসেছে']]} />}
          <Opt label="কে বেচলো" value={f.staff} onChange={(v) => setF({ ...f, staff: v })} opts={[['', 'সবাই'], ...staffs.map((x) => [x, x])]} />
          <div className="lbl">লাইন<LineChips value={f.line} onChange={(v) => setF({ ...f, line: v })} /></div>
          <Check label="শুধু কম দামে বিক্রি হওয়া মেমো" value={f.flag} onChange={(v) => setF({ ...f, flag: v })} />
          <div className="grid2"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setF({ buyer: null, pay: '', type: '', staff: '', line: '', flag: false, status: '', del: '' })}>সব মুছুন</button><button className="btn btn-pri" onClick={() => setOpen(false)}>দেখান</button></div>
        </div>
      </Sheet>}
      {bp && <BuyerPicker onClose={() => setBp(false)} onPick={(c) => { setF({ ...f, buyer: c ? c.id : null }); setBp(false); }} />}
    </>
  );
}

function Grns() {
  const { db, go } = useApp();
  const [q, setQ] = useState(''); const [dt, setDt] = useState({ k: 'all' }); const [open, setOpen] = useState(false);
  const [sp, setSp] = useState(false); const [pp, setPp] = useState(false);
  const [f, setF] = useState({ sup: null, pay: '', pid: null });
  const [from, to] = dateRange(dt);
  const qd = en(q).replace(/\D/g, '');
  const list = db.grns.filter((g) => {
    if (g.date < from || g.date > to) return false;
    const s = sById(db, g.supplierId);
    if (q.trim() && !(String(g.no) === qd || (g.challan && g.challan.includes(q.trim())) || (s && s.name.includes(q.trim())))) return false;
    if (f.sup && g.supplierId !== f.sup) return false;
    if (f.pay === 'paid' && g.paid < grnTotal(g)) return false;
    if (f.pay === 'due' && g.paid >= grnTotal(g)) return false;
    if (f.pid && !g.items.some((i) => i.pid === f.pid)) return false;
    return true;
  }).slice().reverse();
  const [shown, sentinel, more] = usePaged('grns:' + q + JSON.stringify(dt) + JSON.stringify(f), list.length);
  const tot = list.reduce((a, g) => a + grnTotal(g), 0); const pd = list.reduce((a, g) => a + g.paid, 0);
  const nf = ['sup', 'pay', 'pid'].filter((k) => f[k]).length;
  return (
    <>
      <Header title="GRN তালিকা" sub="সাপ্লায়ার থেকে যা যা মাল এসেছে" />
      <div className="pad stack">
        <div style={{ display: 'flex', gap: 8 }}><div style={{ flex: 1 }}><SearchBox value={q} onChange={setQ} placeholder="GRN নং, চালান বা সাপ্লায়ার" /></div><FilterButton n={nf} onClick={() => setOpen(true)} /></div>
        <DateFilter value={dt} onChange={setDt} />
        {f.pid && <div className="row small"><span>মাল: <b>{pById(db, f.pid).name}</b></span><button className="mini" onClick={() => setF({ ...f, pid: null })}>সরান</button></div>}
        <Totals items={[['GRN', bn(list.length)], ['মোট কেনা', tk(r2(tot))], ['দিলাম', tk(r2(pd)), 'in'], ['পাওনা', tk(r2(tot - pd)), 'out']]} />
        <div className="card" style={{ overflow: 'visible' }}>
          {!list.length && <div className="empty">কোনো GRN নেই</div>}
          {groupByDay(list.slice(0, shown)).map((gr) => (
            <div key={gr.d}>
              <div className="mhead">{dayLabel(gr.d)}</div>
              {gr.rows.map((g) => { const s = sById(db, g.supplierId); const t = grnTotal(g); return (
                <button key={g.id} className="li" style={{ borderTop: '1px solid var(--line)' }} onClick={() => go('grn', { no: g.no })}>
                  <span className="num" style={{ fontSize: 16, minWidth: 40 }}>{dn(g.no)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{s ? s.name : ''}</span><span className="tiny muted">{bn(g.items.length)}টি মাল{g.challan ? ' · চালান ' + g.challan : ''}</span></span>
                  <span style={{ textAlign: 'right' }}><span className="b" style={{ display: 'block' }}>{tk(t)}</span>{g.paid < t ? <span className="tiny out">পাওনা {tk(r2(t - g.paid))}</span> : <span className="tiny in">পুরো দেওয়া</span>}</span>
                </button>); })}
            </div>
          ))}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
      {open && <Sheet title="ফিল্টার" onClose={() => setOpen(false)}>
        <div className="stack">
          <button className="card li" onClick={() => setSp(true)}><Circle n="supplier" size={40} /><span style={{ flex: 1 }} className="b">{f.sup ? sById(db, f.sup).name : 'সব সাপ্লায়ার'}</span><Ic n="next" s={18} /></button>
          <button className="card li" onClick={() => setPp(true)}><Circle n="box" size={40} /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{f.pid ? pById(db, f.pid).name : 'সব মাল'}</span><span className="tiny muted">কোন GRN-এ এই মাল এসেছিল</span></span><Ic n="next" s={18} /></button>
          <Opt label="টাকা" value={f.pay} onChange={(v) => setF({ ...f, pay: v })} opts={[['', 'সব'], ['paid', 'পুরো দেওয়া'], ['due', 'পাওনা আছে']]} />
          <div className="grid2"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setF({ sup: null, pay: '', pid: null })}>সব মুছুন</button><button className="btn btn-pri" onClick={() => setOpen(false)}>দেখান</button></div>
        </div>
      </Sheet>}
      {sp && <SupplierPicker onClose={() => setSp(false)} onPick={(s) => { setF({ ...f, sup: s.id }); setSp(false); }} />}
      {pp && <ProductPicker title="কোন মাল?" filter={() => true} onClose={() => setPp(false)} onPick={(p) => { setF({ ...f, pid: p.id }); setPp(false); }} />}
    </>
  );
}
function GrnDetail({ no }) {
  const { db, update, go, say, user, me } = useApp();
  const g = grnByNo(db, no);
  const [pay, setPay] = useState(false); const [labels, setLabels] = useState(false);
  if (!g) return <><Header title="GRN" /><div className="empty">পাওয়া যায়নি</div></>;
  const s = sById(db, g.supplierId); const t = grnTotal(g);
  return (
    <>
      <Header title={'GRN ' + dn(g.no)} sub={dmy(g.date) + (g.challan ? ' · চালান ' + g.challan : '')} />
      <div className="pad stack">
        <button className="card li" onClick={() => go('supplier', { sid: s.id })}><span className="ava">{s.name.slice(0, 2)}</span><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{s.name}</span><span className="tiny out">মোট পাওনা {tk(supplierDue(db, s.id))}</span></span><Ic n="next" s={18} /></button>
        <div className="card list">{g.items.map((i, k) => { const p = pById(db, i.pid); return (
          <button key={k} className="li" onClick={() => go('product', { pid: i.pid })}><span className="ph" style={{ width: 38, height: 38 }}><PIc p={p} s={20} /></span><span style={{ flex: 1 }}>{vName(p, i.vid)}<br /><span className="tiny muted">{bn(i.qty)}টি × {tk(i.cost)}</span></span><b>{tk(r2(i.qty * i.cost))}</b></button>); })}</div>
        <div className="card cardpad stack" style={{ gap: 4 }}>
          <div className="row"><span>মোট</span><b>{tk(t)}</b></div>
          <div className="row"><span className="in">এই GRN-এ দিলাম</span><b className="in">{tk(g.paid)}</b></div>
          <div className="row"><span className="out">এই GRN-এর বাকি</span><b className="out">{tk(r2(t - g.paid))}</b></div>
        </div>
        <History src={{ k: 'grn', no: g.no }} title="এই GRN এ কে কী করলো" />
        <div className={db.settings.barcode.on ? 'grid2' : ''}>
          <button className="btn btn-pri btn-full" style={{ fontSize: 16 }} onClick={() => setPay(true)}><Ic n="wallet" />টাকা দিলাম</button>
          {db.settings.barcode.on && <button className="btn btn-sec btn-full" style={{ fontSize: 16 }} onClick={() => setLabels(true)}><Ic n="print" />লেবেল</button>}
        </div>
      </div>
      {pay && <Keypad title={s.name + ' কে দিলাম'} hint={'মোট পাওনা ' + tk(supplierDue(db, s.id))} value={0} onClose={() => setPay(false)} onDone={(n) => { if (n > 0) { const spId = uid(); qSupplierPay(spId, s.id, n, g.id, s.name); update((d) => d.supplierPayments.push({ id: spId, date: today(), supplierId: s.id, amount: n, grnNo: g.no, by: user, byId: me.id, at: stamp() })); say(tk(n) + ' দেওয়া লেখা হলো'); } setPay(false); }} />}
      {labels && <LabelSheet items={g.items.map((i) => { const p = pById(db, i.pid); return { p, v: vOf(p, i.vid), qty: i.qty }; })} onClose={() => setLabels(false)} />}
    </>
  );
}

function ReturnsList() {
  const { db, go } = useApp();
  const [dt, setDt] = useState({ k: 'all' }); const [type, setType] = useState(''); const [open, setOpen] = useState(false);
  const [bp, setBp] = useState(false); const [pp, setPp] = useState(false);
  const [f, setF] = useState({ buyer: null, pid: null, reason: '' });
  const [from, to] = dateRange(dt);
  const reasons = [...new Set(db.returns.filter((r) => r.type === 'commercial').map((r) => r.reason))];
  const list = db.returns.filter((r) => r.date >= from && r.date <= to && (!type || r.type === type) && (!f.buyer || r.customerId === f.buyer) && (!f.pid || r.pid === f.pid) && (!f.reason || r.reason === f.reason)).slice().reverse();
  const [shown, sentinel, more] = usePaged('rl:' + type + JSON.stringify(dt) + JSON.stringify(f), list.length);
  const nf = ['buyer', 'pid', 'reason'].filter((k) => f[k]).length;
  const replMemo = (r) => db.sales.find((x) => x.kind === 'replace' && x.refNo === r.saleNo && x.date === r.date && x.items.some((i) => i.pid === r.pid));
  return (
    <>
      <Header title="ফেরত ও বদল" sub="প্রতিটি লাইন মূল মেমোর সাথে জোড়া" />
      <div className="pad stack">
        <div style={{ display: 'flex', gap: 8 }}><div className="seg" style={{ flex: 1 }}>{[['', 'সব'], ['commercial', 'ফেরত'], ['warranty', 'বদল']].map(([k, t]) => <button key={k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>{t}</button>)}</div><FilterButton n={nf} onClick={() => setOpen(true)} /></div>
        <DateFilter value={dt} onChange={setDt} />
        <Totals items={[['মোট', bn(list.length)], ['ফেরত', bn(list.filter((r) => r.type === 'commercial').length)], ['বদল', bn(list.filter((r) => r.type === 'warranty').length)], ['ফেরতের টাকা', tk(list.reduce((a, r) => a + (r.amount || 0), 0)), 'out']]} />
        <div className="card" style={{ overflow: 'visible' }}>
          {!list.length && <div className="empty">কিছু নেই</div>}
          {groupByDay(list.slice(0, shown)).map((g) => (
            <div key={g.d}>
              <div className="mhead">{dayLabel(g.d)}</div>
              {g.rows.map((r) => { const c = r.customerId ? cById(db, r.customerId) : null; const rm = r.type === 'warranty' && replMemo(r); return (
                <div key={r.id} style={{ padding: '10px 14px', borderTop: '1px solid var(--line)' }}>
                  <div className="row"><span className="b">{r.name} × {bn(r.qty)}</span><span className={r.type === 'commercial' ? 'tag' : 'tag g'}>{r.type === 'commercial' ? 'ফেরত' : 'বদল'}</span></div>
                  <div className="tiny muted">{c ? c.name : 'সাধারণ'} · {r.type === 'commercial' ? r.reason + ' · ' + tk(r.amount) + (r.method === 'due' ? ' বাকি থেকে' : ' নগদ') : (r.outcome === 'repair' ? 'নষ্টটা মেরামতে' : 'নষ্টটা নষ্ট মালে')} · {r.staff}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button className="mini soft" onClick={() => go('bill', { no: r.saleNo })}>মূল মেমো {dn(r.saleNo)} ›</button>
                    {rm && <button className="mini" onClick={() => go('bill', { no: rm.no })}>বদলের মেমো {dn(rm.no)} ›</button>}
                  </div>
                </div>); })}
            </div>
          ))}
        </div>
        <PageFoot shown={shown} total={list.length} sentinel={sentinel} more={more} />
      </div>
      {open && <Sheet title="ফিল্টার" onClose={() => setOpen(false)}>
        <div className="stack">
          <button className="card li" onClick={() => setBp(true)}><Ava c={f.buyer ? cById(db, f.buyer) : null} /><span style={{ flex: 1 }} className="b">{f.buyer ? cById(db, f.buyer).name : 'সব কাস্টমার'}</span><Ic n="next" s={18} /></button>
          <button className="card li" onClick={() => setPp(true)}><Circle n="box" size={40} /><span style={{ flex: 1 }} className="b">{f.pid ? pById(db, f.pid).name : 'সব মাল'}</span><Ic n="next" s={18} /></button>
          {reasons.length > 0 && <Opt label="ফেরতের কারণ" value={f.reason} onChange={(v) => setF({ ...f, reason: v })} opts={[['', 'সব'], ...reasons.map((x) => [x, x])]} />}
          <div className="grid2"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setF({ buyer: null, pid: null, reason: '' })}>সব মুছুন</button><button className="btn btn-pri" onClick={() => setOpen(false)}>দেখান</button></div>
        </div>
      </Sheet>}
      {bp && <BuyerPicker onClose={() => setBp(false)} onPick={(c) => { setF({ ...f, buyer: c ? c.id : null }); setBp(false); }} />}
      {pp && <ProductPicker title="কোন মাল?" filter={(p) => p.type !== 'part'} onClose={() => setPp(false)} onPick={(p) => { setF({ ...f, pid: p.id }); setPp(false); }} />}
    </>
  );
}

/* ================= STAFF & ROLES (owner) ================= */
const PERM_GROUPS = [
  ['বিক্রি', ['sell', 'order', 'belowMin', 'returns', 'cancel']],
  ['টাকা', ['credit', 'collect', 'expense', 'closing']],
  ['মাল', ['grn', 'cost', 'make']],
  ['দেখা ও হিসাব', ['memos', 'retList', 'customers', 'reports']],
  ['তালিকা', ['cats', 'lines', 'import']],
];
function PermSwitches({ value, onChange, base }) {
  // value: Set of enabled keys. base (optional): role defaults, to mark exceptions.
  const meta = Object.fromEntries(PERMS.map((x) => [x[0], x]));
  return (
    <div className="stack" style={{ gap: 10 }}>
      {PERM_GROUPS.map(([g, all]) => [g, all.filter((k) => !PERM_FEATURE[k] || featureOn(PERM_FEATURE[k]))]).filter(([, keys]) => keys.length).map(([g, keys]) => (
        <div key={g} className="card">
          <div className="small b" style={{ padding: '10px 14px 2px' }}>{g}</div>
          <div className="list">
            {keys.map((k) => {
              const [, t, hint] = meta[k]; const on = value.has(k); const diff = base && base.has(k) !== on;
              return (
                <label key={k} className="row" style={{ padding: '10px 14px', gap: 12 }}>
                  <span style={{ flex: 1 }}><span className="small" style={{ display: 'block', fontWeight: 500 }}>{t}{diff && <span className="tag" style={{ marginLeft: 6 }}>আলাদা</span>}</span>{hint && <span className="tiny muted">{hint}</span>}</span>
                  <input type="checkbox" role="switch" className="tg" checked={on} aria-checked={on} onChange={(e) => { const n = new Set(value); if (e.target.checked) n.add(k); else n.delete(k); onChange(n); }} />
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
// ---------- server mode: staff + roles (step 2g-3, online only) ----------
const roleIdOf = (db, r) => (r === 'owner' ? db.settings.ownerRoleId : r);
async function staffCall(db, v) {
  const old = v.id && db.staff.find((u) => u.id === v.id);
  if (!old) return api('/staff', { method: 'POST', body: { name: v.name, phone: v.phone, pin: v.pin, role_id: roleIdOf(db, v.role), overrides: v.overrides || {} } });
  const body = diff({ name: old.name, phone: old.phone, role_id: roleIdOf(db, old.role), overrides: old.overrides || {} }, { name: v.name, phone: v.phone, role_id: roleIdOf(db, v.role), overrides: v.overrides || {} });
  if (Object.keys(body).length) await api('/staff/' + v.id, { method: 'PATCH', body });
  if (v.pin && v.pin !== old.pin) await api('/staff/' + v.id + '/reset-pin', { method: 'POST', body: { pin: v.pin } });
  return old;
}
async function roleCall(db, init, name, perms) {
  if (!init) { const r = await api('/roles', { method: 'POST', body: { name } }); await api('/roles/' + r.id, { method: 'PATCH', body: { permissions: perms } }); return r; }
  const body = diff({ name: init.name, permissions: init.perms }, { name, permissions: perms });
  return Object.keys(body).length ? api('/roles/' + init.id, { method: 'PATCH', body }) : init;
}

function Staffs() {
  const { db, update, say, me, online } = useApp();
  const [tab, setTab] = useState('staff'); const [edit, setEdit] = useState(null); const [role, setRole] = useState(null);
  const roleName = (id) => (db.roles.find((r) => r.id === id) || {}).name || '—';
  return (
    <>
      <Header title="স্টাফ ও অনুমতি" right={<button className="mini" onClick={() => (tab === 'staff' ? setEdit({}) : setRole({}))}><Ic n="plus" s={18} />নতুন</button>} />
      <div className="pad stack">
        <div className="seg">{[['staff', 'স্টাফ (' + bn(db.staff.length) + ')'], ['roles', 'রোল (' + bn(db.roles.length) + ')']].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        {tab === 'staff' && <>
          <div className="card list">
            {db.staff.map((u) => (
              <button key={u.id} className="li" onClick={() => setEdit(u)} style={{ opacity: u.active ? 1 : 0.55 }}>
                <span className="ava">{u.name.slice(0, 2)}</span>
                <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{u.name}{u.id === me.id && <span className="muted small"> (আপনি)</span>}</span><span className="tiny muted">{roleName(u.role)} · {bn(u.phone)}</span>
                  {Object.keys(u.overrides || {}).length > 0 && <span className="tag" style={{ marginTop: 3 }}>{bn(Object.keys(u.overrides).length)}টি আলাদা অনুমতি</span>}</span>
                {u.active ? <Ic n="next" s={18} /> : <span className="tag r">বন্ধ</span>}
              </button>
            ))}
          </div>
          <div className="tiny muted">স্টাফ নিজের মোবাইল নম্বর আর আপনার দেওয়া পিন দিয়ে ঢুকবে। কী দেখবে তা রোল ঠিক করে।</div>
        </>}
        {tab === 'roles' && <>
          <div className="card list">
            {db.roles.map((r) => (
              <button key={r.id} className="li" onClick={() => setRole(r)}>
                <Circle n={r.locked ? 'lock' : 'people'} size={40} />
                <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{r.name}</span><span className="tiny muted">{r.locked ? 'সব অনুমতি · বদলানো যাবে না' : bn(r.perms.length) + 'টি অনুমতি'} · {bn(db.staff.filter((u) => u.role === r.id).length)} জন</span></span>
                {!r.locked && <Ic n="next" s={18} />}
              </button>
            ))}
          </div>
          <div className="tiny muted">নিজের মতো রোল বানান — যেমন ম্যানেজার, কাউন্টার। প্রতিটি রোলে কী কী করা যাবে তা নিচের সুইচ দিয়ে ঠিক করবেন।</div>
        </>}
      </div>
      {edit && <StaffForm init={edit.id ? edit : null} onClose={() => setEdit(null)} onSave={(v) => {
        const clash = db.staff.find((u) => u.id !== v.id && u.phone.replace(/\D/g, '') === v.phone.replace(/\D/g, ''));
        if (clash) { say('এই নম্বরে আগেই ' + clash.name + ' আছে'); return; }
        online(() => staffCall(db, v), (res) => { update((d) => {
          if (v.id) {
            const x = d.staff.find((u) => u.id === v.id); const ch = [];
            if (x.name !== v.name) ch.push('নাম'); if (x.phone !== v.phone) ch.push('মোবাইল');
            if (x.pin !== v.pin) ch.push('নতুন পিন দেওয়া হলো');
            if (x.role !== v.role) ch.push('রোল › ' + (d.roles.find((r) => r.id === v.role) || {}).name);
            if (JSON.stringify(x.overrides || {}) !== JSON.stringify(v.overrides || {})) ch.push('আলাদা অনুমতি বদলালো');
            Object.assign(x, SERVER && !v.pin ? { ...v, pin: x.pin } : v); if (ch.length) logTo(x, ch.join(', '));
          } else { const x = { ...v, id: (res && res.id) || uid('u'), active: true, log: [] }; logTo(x, 'নতুন স্টাফ যোগ হলো · ' + (d.roles.find((r) => r.id === v.role) || {}).name); d.staff.push(x); }
        });
        say(v.id ? 'রাখা হলো' : v.name + ' যোগ হলো — নম্বর আর পিন জানিয়ে দিন'); setEdit(null); });
      }} />}
      {role && <RoleForm init={role.id ? role : null} onClose={() => setRole(null)} />}
    </>
  );
}
function StaffForm({ init, onClose, onSave }) {
  const { db, say, me, update, online } = useApp();
  const keepPin = SERVER && init; // the server never sends PINs: empty = keep the old one
  const [f, setF] = useState(() => (init ? { ...init, overrides: { ...(init.overrides || {}) } } : { name: '', phone: '', pin: '', role: db.roles.find((r) => !r.locked).id, overrides: {} }));
  const [ex, setEx] = useState(Object.keys(f.overrides).length > 0);
  const self = init && init.id === me.id;
  const isOwnerAcc = init && init.role === 'owner' && db.staff.filter((u) => u.role === 'owner' && u.active).length <= 1;
  const r = db.roles.find((x) => x.id === f.role) || { perms: [] };
  const base = new Set(r.locked ? ALL_PERMS : r.perms);
  const eff = new Set(ALL_PERMS.filter((k) => (k in f.overrides ? f.overrides[k] : base.has(k))));
  const setEff = (n) => { const o = {}; ALL_PERMS.forEach((k) => { if (n.has(k) !== base.has(k)) o[k] = n.has(k); }); setF({ ...f, overrides: o }); };
  const save = () => {
    if (!f.name.trim()) { say('নাম দিন'); return; }
    if ((f.phone || '').replace(/\D/g, '').length < 11) { say('১১ সংখ্যার মোবাইল নম্বর দিন'); return; }
    if (!(keepPin && !f.pin) && !/^\d{4}$/.test(en(f.pin))) { say('৪ সংখ্যার পিন দিন'); return; }
    onSave({ ...f, name: f.name.trim(), pin: en(f.pin), overrides: r.locked ? {} : f.overrides });
  };
  const setActive = (on) => online(() => api('/staff/' + init.id, { method: 'PATCH', body: { active: on } }), () => { update((d) => { const x = d.staff.find((u) => u.id === init.id); x.active = on; logTo(x, on ? 'আবার চালু করা হলো' : 'বন্ধ করা হলো'); }); say(on ? init.name + ' আবার চালু' : init.name + ' বন্ধ — আগের সব হিসাব থাকবে'); onClose(); });
  return (
    <Sheet title={init ? init.name : 'নতুন স্টাফ'} onClose={onClose}>
      <div className="stack">
        <label className="lbl">নাম<input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="রাশেদ" /></label>
        <label className="lbl">মোবাইল নম্বর (লগইনের জন্য)<input className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXX-XXXXXX" /></label>
        <label className="lbl">৪ সংখ্যার পিন<input className="input" inputMode="numeric" maxLength={4} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/[^0-9০-৯]/g, '') })} placeholder={keepPin ? 'খালি রাখলে আগের পিন' : 'যেমন ৪৮২৯'} style={{ letterSpacing: 6, fontSize: 20 }} /></label>
        <div className="tiny muted">পিন আপনি ঠিক করবেন, স্টাফ বদলাতে পারবে না। ভুলে গেলে এখান থেকে নতুন পিন দিন।</div>
        {!isOwnerAcc && !self && <div className="lbl">রোল<div className="chips" style={{ flexWrap: 'wrap' }}>{db.roles.map((x) => <button key={x.id} className={f.role === x.id ? 'on' : ''} onClick={() => setF({ ...f, role: x.id, overrides: {} })}>{x.name}</button>)}</div></div>}
        {(isOwnerAcc || self) && <div className="small muted">রোল: <b>{(db.roles.find((x) => x.id === f.role) || {}).name}</b></div>}
        {!r.locked && <>
          {!ex ? <button className="mini" onClick={() => setEx(true)}><Ic n="edit" s={16} />এই জনের জন্য বদলান (ঐচ্ছিক)</button>
            : <><div className="row"><span className="b small">এই জনের অনুমতি</span>{Object.keys(f.overrides).length > 0 && <button className="mini" onClick={() => setF({ ...f, overrides: {} })}>রোলের মতো করুন</button>}</div>
              <PermSwitches value={eff} onChange={setEff} base={base} /></>}
        </>}
        <button className="btn btn-pri btn-full" onClick={save}>রাখুন</button>
        {init && <History src={{ k: 'staff', id: init.id }} title="এই স্টাফের ইতিহাস" />}
        {init && !self && !isOwnerAcc && (init.active
          ? <button className="btn btn-sec btn-full" style={{ color: 'var(--out)', borderColor: 'var(--out)', fontSize: 15 }} onClick={() => setActive(false)}>বন্ধ করুন</button>
          : <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => setActive(true)}>আবার চালু করুন</button>)}
      </div>
    </Sheet>
  );
}
function RoleForm({ init, onClose }) {
  const { db, update, say, online } = useApp();
  const [name, setName] = useState(init ? init.name : ''); const [perms, setPerms] = useState(new Set(init ? init.perms : ['sell']));
  if (init && init.locked) return <Sheet title={init.name} onClose={onClose}><div className="stack"><div className="muted">মালিকের সব অনুমতি থাকে — এটা বদলানো বা মোছা যায় না।</div><button className="btn btn-pri btn-full" onClick={onClose}>ঠিক আছে</button></div></Sheet>;
  const used = init ? db.staff.filter((u) => u.role === init.id).length : 0;
  const save = () => {
    if (!name.trim()) { say('রোলের নাম দিন'); return; }
    online(() => roleCall(db, init, name.trim(), [...perms]), (res) => { update((d) => {
      if (init) {
        const r = d.roles.find((x) => x.id === init.id); const on = [...perms].filter((k) => !r.perms.includes(k)).length; const off = r.perms.filter((k) => !perms.has(k)).length;
        if (r.name !== name.trim()) logTo(r, 'নাম ' + r.name + ' › ' + name.trim());
        if (on || off) logTo(r, 'অনুমতি বদলালো: ' + (on ? bn(on) + 'টি চালু' : '') + (on && off ? ', ' : '') + (off ? bn(off) + 'টি বন্ধ' : ''));
        r.name = name.trim(); r.perms = [...perms];
      } else { const r = { id: (res && res.id) || uid('r'), name: name.trim(), perms: [...perms], log: [] }; logTo(r, 'নতুন রোল তৈরি হলো · ' + bn(perms.size) + 'টি অনুমতি'); d.roles.push(r); }
    });
    say(init ? 'রোল রাখা হলো' : name.trim() + ' রোল তৈরি হলো'); onClose(); });
  };
  const del = () => { if (used) { say('এই রোলে ' + bn(used) + ' জন আছে — আগে তাদের রোল বদলান'); return; } online(() => api('/roles/' + init.id, { method: 'DELETE' }), () => { update((d) => { d.roles = d.roles.filter((x) => x.id !== init.id); }); say('রোল মুছে গেল'); onClose(); }); };
  return (
    <Sheet title={init ? 'রোল বদলান' : 'নতুন রোল'} onClose={onClose}>
      <div className="stack">
        <label className="lbl">রোলের নাম<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ম্যানেজার, কাউন্টার…" /></label>
        <div className="b small">এই রোলে কী কী করা যাবে</div>
        <PermSwitches value={perms} onChange={setPerms} />
        {init && used > 0 && <div className="tiny muted">বদলালে এই রোলের {bn(used)} জনের অনুমতি একসাথে বদলাবে।</div>}
        {init && <History src={{ k: 'role', id: init.id }} title="এই রোলের ইতিহাস" />}
        <button className="btn btn-pri btn-full" onClick={save}>রাখুন</button>
        {init && <button className="btn btn-sec btn-full" style={{ color: 'var(--out)', borderColor: 'var(--out)', fontSize: 15 }} onClick={del}>রোল মুছুন</button>}
      </div>
    </Sheet>
  );
}

/* ================= DELIVERY ================= */
const REASONS = ['নেয়নি', 'ভাঙা', 'ভুল মাল', 'কম গেছে'];
const tripCash = (db, t) => db.payments.filter((p) => p.tripId === t.id).reduce((a, p) => a + p.amount, 0);
const daysOpen = (t) => Math.round((new Date(today()) - new Date(t.date)) / 864e5);
function readSmallPhoto(file, done) {
  const r = new FileReader();
  r.onload = () => { const img = new Image(); img.onload = () => { const m = 360; const k = Math.min(1, m / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); done(cv.toDataURL('image/jpeg', 0.7)); }; img.src = r.result; };
  r.readAsDataURL(file);
}

// Owner: memos waiting to go, trips on the way, closed trips.
function Deliveries({ tab: initTab }) {
  const { db, update, go, say, user, online } = useApp();
  const [tab, setTab] = useState(initTab || 'wait');
  const [sel, setSel] = useState({}); const [who, setWho] = useState(null); const [when, setWhen] = useState(0);
  const waiting = live(db).filter((x) => isDel(x) && x.delivery.status === 'pending');
  const open = (db.trips || []).filter((t) => t.status === 'open');
  const closed = (db.trips || []).filter((t) => t.status === 'closed').slice().reverse();
  const people = db.staff.filter((u) => u.active);
  const byLine = {}; waiting.forEach((x) => { const c = cById(db, x.customerId); const k = (c && c.line) || ''; (byLine[k] = byLine[k] || []).push(x); });
  const chosen = waiting.filter((x) => sel[x.no]);
  const start = () => {
    if (!chosen.length) { say('কোন মেমো যাবে বাছুন'); return; }
    const u = people.find((x) => x.id === who); if (!u) { say('কে নিয়ে যাবে বাছুন'); return; }
    const id = uid('t');
    online(() => api('/trips', { method: 'POST', body: { id, person_staff_id: u.id, sale_ids: chosen.map((x) => x.id), trip_date: dayISO(when) } }), (res) => { update((d) => {
      const no = (res && res.number) || (d.trips || []).length + 1; const date = dayISO(when);
      d.trips = d.trips || []; d.trips.push({ id, no, date, personId: u.id, person: u.name, by: user, at: stamp(), memoNos: chosen.map((x) => x.no), status: 'open', pickups: [], notes: [] });
      chosen.forEach((x) => { const m = d.sales.find((y) => y.no === x.no); m.delivery.status = 'onway'; m.delivery.tripId = id; m.delivery.log.push({ t: stamp(), by: user, text: 'ট্রিপে দিলেন · ' + u.name + (when ? ' · কাল' : '') }); });
    });
    setSel({}); say(u.name + 'কে ' + bn(chosen.length) + 'টি মেমো দেওয়া হলো'); setTab('way'); });
  };
  const items = (x) => x.items.reduce((a, i) => a + i.qty, 0);
  return (
    <>
      <Header title="ডেলিভারি" sub="দূরের দোকানে মাল পাঠানো" />
      <div className="pad stack">
        <div className="seg">{[['wait', 'পাঠানো বাকি ' + bn(waiting.length)], ['way', 'পথে ' + bn(open.length)], ['done', 'শেষ']].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        {tab === 'wait' && <>
          {!waiting.length && <div className="empty">পাঠানোর মতো কোনো মেমো নেই</div>}
          {Object.entries(byLine).map(([lid, list]) => (
            <div key={lid}>
              <div className="sec" style={{ marginBottom: 6 }}>{lid ? lineName(db, lid) : 'লাইন নেই'}</div>
              <div className="card list">{list.map((x) => { const c = cById(db, x.customerId); return (
                <label key={x.no} className="li" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!sel[x.no]} onChange={(e) => setSel({ ...sel, [x.no]: e.target.checked })} style={{ width: 22, height: 22, accentColor: 'var(--brand)', flex: 'none' }} />
                  <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c ? c.name : ''}</span><span className="tiny muted">মেমো {dn(x.no)} · {bn(items(x))}টি মাল · {dm(x.date)}{(x.delivery.log || []).some((h) => h.text.includes('দোকান বন্ধ')) ? ' · আগে দোকান বন্ধ ছিল' : ''}</span></span>
                  <b>{tk(x.total)}</b>
                </label>); })}</div>
            </div>
          ))}
          {waiting.length > 0 && <div className="card cardpad stack" style={{ gap: 8 }}>
            <div className="small muted">কে নিয়ে যাবে</div>
            <div className="chips" style={{ flexWrap: 'wrap' }}>{people.map((u) => <button key={u.id} className={who === u.id ? 'on' : ''} onClick={() => setWho(u.id)}>{u.name}</button>)}</div>
            <div className="small muted">কবে</div>
            <div className="chips">{[[0, 'আজ'], [1, 'কাল']].map(([k, t]) => <button key={k} className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{t} · {dm(dayISO(k))}</button>)}</div>
          </div>}
          <div style={{ height: 70 }} />
        </>}
        {tab === 'way' && <div className="card list">
          {!open.length && <div className="empty">এখন কোনো ট্রিপ চলছে না</div>}
          {open.map((t) => { const ms = t.memoNos.map((n) => saleByNo(db, n)).filter(Boolean); const done = ms.filter((x) => !notYet(x)).length; const d0 = daysOpen(t); return (
            <button key={t.id} className="li" onClick={() => go('tripClose', { id: t.id })}>
              <Circle n="truck" size={42} />
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{t.person} · ট্রিপ {dn(t.no)}</span><span className="tiny muted">{dmy(t.date)} · {bn(done)}/{bn(ms.length)} দোকান · হাতে {tk(tripCash(db, t))}</span></span>
              {d0 > 0 ? <span className="tag">{d0 === 1 ? 'গতকাল থেকে' : bn(d0) + ' দিন'}</span> : <span className="tag g">আজ</span>}
            </button>); })}
        </div>}
        {tab === 'done' && <div className="card list">
          {!closed.length && <div className="empty">এখনো কোনো ট্রিপ বন্ধ হয়নি</div>}
          {closed.map((t) => (
            <button key={t.id} className="li" onClick={() => go('tripClose', { id: t.id })}>
              <Circle n="check" size={42} />
              <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{t.person} · ট্রিপ {dn(t.no)}</span><span className="tiny muted">গেল {dm(t.date)} · বন্ধ {dm((t.closedAt || '').slice(0, 10))} · {t.closedBy}</span></span>
              {(t.shortCash || t.shortGoods) ? <span className="tag r">কম ছিল</span> : <span className="tag g">মিলেছে</span>}
            </button>))}
        </div>}
      </div>
      {tab === 'wait' && waiting.length > 0 && <div className="bar"><div style={{ flex: 1 }}><b>{bn(chosen.length)}টি মেমো</b><br /><span className="tiny muted">{bn(chosen.reduce((a, x) => a + items(x), 0))}টি মাল · {tk(chosen.reduce((a, x) => a + x.total, 0))}</span></div><button className="btn btn-pri" onClick={start}>ট্রিপ শুরু</button></div>}
    </>
  );
}

// Delivery person: today's trip(s).
function MyTrip() {
  const { db, go, me, can } = useApp();
  const [pick, setPick] = useState(null);
  const trips = (db.trips || []).filter((t) => t.status === 'open' && t.personId === me.id);
  if (!trips.length) return <><Header title="আমার ডেলিভারি" /><div className="empty">এখন আপনার কোনো ট্রিপ নেই</div></>;
  return (
    <>
      <Header title="আমার ডেলিভারি" sub={me.name} />
      <div className="pad stack">
        {trips.map((t) => { const ms = t.memoNos.map((n) => saleByNo(db, n)).filter(Boolean); const done = ms.filter((x) => !notYet(x)).length; const goods = ms.reduce((a, x) => a + x.items.reduce((b, i) => b + i.qty, 0), 0); return (
          <div key={t.id} className="stack" style={{ gap: 8 }}>
            <div className="card cardpad">
              <div className="row"><b>ট্রিপ {dn(t.no)} · {dmy(t.date)}</b><span className="tag">চলছে</span></div>
              <div className="grid3" style={{ marginTop: 10, textAlign: 'center' }}>
                <div><div className="num" style={{ fontSize: 20 }}>{bn(done)}/{bn(ms.length)}</div><div className="tiny muted">দোকান</div></div>
                <div><div className="num" style={{ fontSize: 20 }}>{bn(goods)}</div><div className="tiny muted">মাল নিলাম</div></div>
                <div><div className="num in" style={{ fontSize: 20 }}>{tk(tripCash(db, t))}</div><div className="tiny muted">হাতে টাকা</div></div>
              </div>
            </div>
            <div className="card list">{ms.map((x) => { const c = cById(db, x.customerId); const [cl, st] = DSTAT[x.delivery.tripId === t.id ? x.delivery.status : 'pending']; return (
              <button key={x.no} className="li" onClick={() => (x.delivery.status === 'onway' && x.delivery.tripId === t.id ? go('deliver', { no: x.no }) : go('bill', { no: x.no }))}>
                <Ava c={c} />
                <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c ? c.name : ''}</span><span className="tiny muted">মেমো {dn(x.no)}{c && c.line ? ' · ' + lineName(db, c.line) : ''}</span></span>
                {x.delivery.status === 'onway' && x.delivery.tripId === t.id ? <Ic n="next" s={18} /> : <span className={cl}>{x.delivery.tripId === t.id ? st : 'দোকান বন্ধ ছিল'}</span>}
              </button>); })}</div>
            {t.pickups.length > 0 && <div className="card cardpad"><div className="small b">দোকান থেকে নিয়ে এলাম</div>{t.pickups.map((k, i) => <div key={i} className="tiny muted" style={{ marginTop: 4 }}>{(cById(db, k.customerId) || {}).name} · {pById(db, k.pid).name} × {bn(k.qty)} · {k.reason}</div>)}</div>}
            <div className={can('order') ? 'grid2' : ''}>
              <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => setPick(t.id)}><Ic n="ret" />ফেরত মাল নিলাম</button>
              {can('order') && <button className="btn btn-sec btn-full" style={{ fontSize: 15 }} onClick={() => go('orderNew')}><Ic n="clip" />অর্ডার নিন</button>}
            </div>
            <button className="btn btn-pri btn-full" onClick={() => go('handover', { id: t.id })}><Ic n="wallet" />জমা দেওয়ার হিসাব</button>
          </div>); })}
      </div>
      {pick && <PickupSheet tripId={pick} onClose={() => setPick(null)} />}
    </>
  );
}
function PickupSheet({ tripId, onClose }) {
  const { db, update, say, user } = useApp();
  const [c, setC] = useState(null); const [p, setP] = useState(null); const [qty, setQty] = useState(1); const [why, setWhy] = useState('ওয়ারেন্টি'); const [note, setNote] = useState('');
  const [bp, setBp] = useState(false); const [pp, setPp] = useState(false);
  if (bp) return <BuyerPicker kinds={['b2b', 'b2c']} onClose={() => setBp(false)} onPick={(x) => { setC(x); setBp(false); }} />;
  if (pp) return <ProductPicker title="কোন মাল?" filter={(x) => x.type !== 'part'} onClose={() => setPp(false)} onPick={(x) => { setP(x); setPp(false); }} />;
  const save = () => {
    if (!c || !p) { say('দোকান আর মাল বাছুন'); return; }
    if (SERVER) enqueue({ path: '/trips/' + tripId + '/pickups', uses: [tripId, c.id, p.id], label: 'দোকান থেকে আনা · ' + c.name + ' · ' + p.name,
      body: { id: uuid(), customer_id: c.id, product_id: p.id, qty, reason: why, ...(note.trim() ? { note: note.trim() } : {}), business_date: today() } });
    update((d) => { d.trips.find((t) => t.id === tripId).pickups.push({ customerId: c.id, pid: p.id, qty, reason: why, note: note.trim(), by: user, at: stamp(), done: false }); });
    say('লেখা হলো — মালিক ট্রিপ বন্ধের সময় ঠিক করবেন'); onClose();
  };
  return (
    <Sheet title="দোকান থেকে মাল নিলাম" onClose={onClose}>
      <div className="stack">
        <button className="card li" onClick={() => setBp(true)}><Ava c={c} /><span className="b" style={{ flex: 1 }}>{c ? c.name : 'কোন দোকান?'}</span><Ic n="next" s={18} /></button>
        <button className="card li" onClick={() => setPp(true)}><Circle n="box" size={40} /><span className="b" style={{ flex: 1 }}>{p ? p.name : 'কোন মাল?'}</span><Ic n="next" s={18} /></button>
        <div className="row"><span className="b">কয়টি?</span><Stepper value={qty} onChange={setQty} min={1} /></div>
        <div className="chips" style={{ flexWrap: 'wrap' }}>{['ওয়ারেন্টি', 'ফেরত', 'অন্য'].map((w) => <button key={w} className={why === w ? 'on' : ''} onClick={() => setWhy(w)}>{w}</button>)}</div>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="কিছু বলার থাকলে লিখুন (ঐচ্ছিক)" aria-label="নোট" />
        <div className="tiny muted">শুধু লিখে রাখছেন — বদলে দেওয়া বা টাকা ফেরত মালিক ঠিক করবেন।</div>
        <button className="btn btn-pri btn-full" onClick={save}>লিখে রাখুন</button>
      </div>
    </Sheet>
  );
}

// At the shop: one page. Can't edit or cancel the memo — only what really happened.
// ---------- server mode: trips (step 2d-2). Deliveries + pickups are queued; trip make / close are online only. ----------
const SHORT_CODE = { 'নেয়নি': 'not_taken', 'ভাঙা': 'broken', 'ভুল মাল': 'wrong_item', 'কম গেছে': 'short_sent' };
function qDeliver(s, extra) {
  enqueue({ path: '/trips/' + s.delivery.tripId + '/deliveries', uses: [s.id, s.delivery.tripId], label: 'ডেলিভারি · মেমো ' + dn(s.no),
    body: { id: uuid(), sale_id: s.id, business_date: today(), ...extra } });
}
// lost trip goods: the phone's shortfall returns -> the server's (same memo, product, variant, qty)
async function lostIds(db, fresh, tripId, lostKeys) {
  if (!lostKeys.length) return [];
  const n = await fresh(); const out = [];
  lostKeys.forEach((k) => {
    const r = db.returns.find((x) => x.id === k); const s = r && db.sales.find((x) => x.no === r.saleNo); const sn = s && (n.sales.find((x) => x.id === s.id) || {}).no;
    const hit = n.returns.find((x) => x.tripId === tripId && x.saleNo === sn && x.pid === r.pid && (x.vid || null) === (r.vid || null) && x.qty === r.qty && !out.includes(x.id));
    if (!hit) throw new Error('ফেরত মাল সার্ভারে মিলছে না — একটু পরে আবার চেষ্টা করুন');
    out.push(hit.id);
  });
  return out;
}

function Deliver({ no }) {
  const { db, update, say, back, user, me, owner } = useApp();
  const s = saleByNo(db, no);
  const [got, setGot] = useState(() => (s ? s.items.map((i) => i.qty) : []));
  const [why, setWhy] = useState(() => (s ? s.items.map(() => 'নেয়নি') : []));
  const [pays, setPays] = useState([]); const [rcv, setRcv] = useState(''); const [refund, setRefund] = useState(''); const [photo, setPhoto] = useState(null);
  const [dispute, setDispute] = useState(false); const [note, setNote] = useState(''); const [later, setLater] = useState(false);
  const fileRef = useRef(null);
  if (!s || !isDel(s)) return <><Header title="ডেলিভারি" /><div className="empty">মেমো পাওয়া যায়নি</div></>;
  const t = (db.trips || []).find((x) => x.id === s.delivery.tripId);
  if (s.delivery.status !== 'onway' || !t || (t.personId !== me.id && !owner)) return <><Header title={'মেমো ' + dn(no)} /><div className="empty">এই মেমো এখন আপনার ডেলিভারিতে নেই</div></>;
  const c = cById(db, s.customerId);
  const value = r2(s.items.reduce((a, i, k) => a + got[k] * i.price, 0));
  const overPaid = r2(Math.max(0, s.paid - value - (got.every((g) => g === 0) ? 0 : s.roundAdj || 0)));
  const done = () => {
    if (dispute && !note.trim()) { say('আপত্তির কথা লিখুন'); return; }
    if (overPaid > 0 && !refund) { say('বেশি দেওয়া ' + tk(overPaid) + ' — কী হলো বাছুন'); return; }
    const short = s.items.map((i, k) => i.qty - got[k]);
    const all0 = got.every((g) => g === 0);
    if (SERVER) qDeliver(s, { lines: s.items.map((i, k) => ({ sale_line_id: i.lineId || s.id + '#L' + k, got_qty: got[k], ...(short[k] > 0 ? { reason: SHORT_CODE[why[k]] || 'not_taken' } : {}) })),
      ...(rcv.trim() ? { receiver_name: rcv.trim() } : {}), ...(dispute ? { dispute: true, dispute_note: note.trim() } : {}), ...(overPaid > 0 ? { overpaid_choice: refund } : {}),
      payments: pays.map((x) => (isCash(x) ? { account_id: null, amount: x.amount } : { account_id: x.acc, amount: x.amount, ...(x.trx ? { trx_id: x.trx } : {}), ...(x.sent ? { sent_amount: x.sent } : {}) })) });
    update((d) => {
      const m = d.sales.find((x) => x.no === no); const tr = d.trips.find((x) => x.id === m.delivery.tripId);
      m.delivery.got = got.slice(); m.delivery.status = all0 ? 'returned' : short.some((q) => q > 0) ? 'partial' : 'delivered';
      if (all0 && m.roundAdj) { m.due = r2(m.due - m.roundAdj); m.roundReversed = m.roundAdj; }
      m.delivery.doneAt = stamp(); m.delivery.doneBy = user; m.delivery.receiver = rcv.trim(); m.delivery.photo = photo;
      m.items.forEach((i, k) => {
        if (got[k] > 0 && i.pid) transitMove(d, i.pid, i.vid, got[k], 'deliver', 'মেমো ' + no);
        if (short[k] > 0 && i.pid) d.returns.push({ id: uid(), date: today(), type: 'commercial', saleNo: no, customerId: m.customerId, pid: i.pid, vid: i.vid, name: i.name, qty: short[k], amount: r2(short[k] * i.price), costOut: 0, method: 'due', reason: why[k], outcome: 'transit', tripId: tr.id, staff: user, cost: i.cost });
      });
      if (overPaid > 0 && refund === 'cash') { d.payments.push({ id: uid(), date: today(), customerId: m.customerId, amount: -overPaid, staff: user, tripId: tr.id, memoNo: no, at: stamp(), refund: true }); m.delivery.log.push({ t: stamp(), by: user, text: 'বেশি দেওয়া ' + tk(overPaid) + ' নগদ ফেরত দিলেন' }); }
      if (overPaid > 0 && refund === 'advance') m.delivery.log.push({ t: stamp(), by: user, text: 'বেশি দেওয়া ' + tk(overPaid) + ' দোকানের অগ্রিম থাকলো' });
      pays.forEach((x) => d.payments.push({ id: uid(), date: today(), customerId: m.customerId, amount: x.amount, acc: x.acc, trx: x.trx, sent: x.sent, verified: isCash(x), staff: user, tripId: tr.id, memoNo: no, at: stamp() }));
      m.delivery.log.push({ t: stamp(), by: user, text: (all0 ? 'দোকান কিছুই নিলো না' : 'পৌঁছে দিলেন ' + m.items.map((i, k) => bn(got[k]) + '/' + bn(i.qty)).join(', ')) + (short.some((q) => q > 0) ? ' · ' + m.items.map((i, k) => (short[k] ? bn(short[k]) + ' ' + why[k] : '')).filter(Boolean).join(', ') : '') + (rcv.trim() ? ' · নিলেন ' + rcv.trim() : '') });
      pays.forEach((x) => m.delivery.log.push({ t: stamp(), by: user, text: 'টাকা নিলেন ' + tk(x.amount) + ' · ' + accName(d, x.acc) + (x.trx ? ' · ' + x.trx : '') }));
      if (dispute) { tr.notes.push({ no, text: 'দাম নিয়ে আপত্তি: ' + note.trim(), by: user, at: stamp() }); m.delivery.log.push({ t: stamp(), by: user, text: 'দাম নিয়ে আপত্তি: ' + note.trim() }); }
    });
    say(all0 ? 'লেখা হলো — মাল ফেরত আনবেন' : 'পৌঁছে দেওয়া হলো'); back();
  };
  const closedShop = (days) => {
    if (SERVER) qDeliver(s, { shop_closed: days === 1 ? 'tomorrow' : 'later' });
    update((d) => {
      const m = d.sales.find((x) => x.no === no); const tr = d.trips.find((x) => x.id === m.delivery.tripId);
      m.delivery.status = 'pending'; m.delivery.tripId = null; tr.notes.push({ no, text: 'দোকান বন্ধ — মাল ফেরত আনলাম', by: user, at: stamp() });
      m.delivery.log.push({ t: stamp(), by: user, text: 'দোকান বন্ধ ছিল' + (days ? ' · ' + dm(dayISO(days)) + ' আবার যাবে' : '') });
    });
    say('মেমো আবার “পাঠানো বাকি” তে গেল'); back();
  };
  return (
    <>
      <Header title={c ? c.name : 'দোকান'} sub={'মেমো ' + dn(no) + ' · পৌঁছে দিন'} />
      <div className="pad stack">
        <div className="card list">
          {s.items.map((i, k) => (
            <div key={k} style={{ padding: '12px 14px' }}>
              <div className="row"><span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{i.name}</span><span className="tiny muted">বিলে {bn(i.qty)}টি · {tk(i.price)}</span></span>
                <Stepper value={got[k]} onChange={(v) => setGot(got.map((g, j) => (j === k ? v : g)))} min={0} max={i.qty} /></div>
              {got[k] < i.qty && <div className="chips" style={{ marginTop: 8, flexWrap: 'wrap' }}>{REASONS.map((r) => <button key={r} className={why[k] === r ? 'on' : ''} onClick={() => setWhy(why.map((w, j) => (j === k ? r : w)))}>{r} {why[k] === r ? bn(i.qty - got[k]) : ''}</button>)}</div>}
            </div>
          ))}
        </div>
        {overPaid > 0 && <div className="card cardpad stack" style={{ gap: 8, background: 'var(--warn-soft)', borderColor: 'var(--warn-line)' }}>
          <div className="small" style={{ color: 'var(--warn-t)' }}>আগে দিয়েছে {tk(s.paid)} · মাল নিলো {tk(value)}</div>
          <div className="b">বেশি দেওয়া {tk(overPaid)} — কী হলো?</div>
          {[['cash', 'নগদ ফেরত দিলাম', 'আপনার হাতের টাকা থেকে ' + tk(overPaid) + ' কমবে'], ['advance', 'দোকানের অগ্রিম থাকবে', 'পরের বিলে নিজে থেকে কাটা যাবে']].map(([k, t1, t2]) => (
            <button key={k} className="li" style={{ background: 'transparent', padding: '4px 0' }} onClick={() => setRefund(k)}>
              <span style={{ width: 20, height: 20, borderRadius: 999, border: '2px solid var(--brand)', background: refund === k ? 'var(--brand)' : 'transparent', flex: 'none' }} />
              <span style={{ flex: 1, textAlign: 'left' }}><span className="small b" style={{ display: 'block' }}>{t1}</span><span className="tiny muted">{t2}</span></span>
            </button>))}
        </div>}
        <div className="sec">টাকা পেলাম</div>
        <PayLines lines={pays} total={Math.max(value, r2(pays.reduce((a, x) => a + x.amount, 0)))} onChange={setPays} dueLabel="এই মেমোর বাকি" />
        <div className="tiny muted">এই মেমো {tk(value)} · আগের বাকি {tk(customerDue(db, s.customerId))} — আগের বাকিও নিলে একসাথে লিখুন</div>
        <div className="card cardpad" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input className="input" style={{ flex: 1 }} value={rcv} onChange={(e) => setRcv(e.target.value)} placeholder="দোকানে কে নিলেন? (ঐচ্ছিক)" aria-label="কে নিলেন" />
          <button className="ph" style={{ width: 52, height: 52, border: '1.5px dashed var(--brand)', overflow: 'hidden', padding: 0 }} onClick={() => fileRef.current && fileRef.current.click()} aria-label="ছবি (ঐচ্ছিক)">{photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Ic n="cam" s={22} />}</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files[0] && readSmallPhoto(e.target.files[0], setPhoto)} />
        </div>
        <Check label="দাম নিয়ে আপত্তি করলো" value={dispute} onChange={setDispute} />
        {dispute && <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="কী বললো? মালিক পরে ঠিক করবেন" aria-label="আপত্তি" />}
        <div className="tiny muted">মেমো বদলানো বা বাতিল আপনি করতে পারবেন না — যা ঘটলো শুধু তাই লিখুন।</div>
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => setLater(true)}>দোকান বন্ধ</button><button className="btn btn-pri" style={{ flex: 1 }} onClick={done}><Ic n="check" />পৌঁছে দিলাম</button></div>
      {later && <Sheet title="দোকান বন্ধ — পরে যাবেন?" onClose={() => setLater(false)}>
        <div className="stack">
          <div className="small muted">মাল ফেরত আনবেন। মেমো আবার “পাঠানো বাকি” তে যাবে, মাল এই মেমোর জন্য আলাদা থাকবে।</div>
          <div className="grid2"><button className="btn btn-sec" onClick={() => closedShop(1)}>কাল যাবো</button><button className="btn btn-sec" onClick={() => closedShop(0)}>পরে ঠিক হবে</button></div>
        </div>
      </Sheet>}
    </>
  );
}

// What to hand over, built from the trip. Same order the owner checks it.
function tripSummary(db, t) {
  const pays = db.payments.filter((p) => p.tripId === t.id);
  const backs = db.returns.filter((r) => r.tripId === t.id);
  const undelivered = t.notes.filter((n) => n.text.startsWith('দোকান বন্ধ')).map((n) => saleByNo(db, n.no)).filter(Boolean);
  const goods = [...backs.map((r) => ({ key: r.id, name: r.name, qty: r.qty, why: r.reason, shop: (cById(db, r.customerId) || {}).name, kind: 'ret', r })),
    ...undelivered.flatMap((m) => m.items.map((i, k) => ({ key: m.no + ':' + k, name: i.name, qty: i.qty, why: 'দোকান বন্ধ', shop: (cById(db, m.customerId) || {}).name, kind: 'res' })))];
  const cashPays = pays.filter(isCash); const onPays = pays.filter((p) => !isCash(p));
  const own = onPays.filter((p) => (accOf(db, p.acc) || {}).holder === t.personId); const shop = onPays.filter((p) => (accOf(db, p.acc) || {}).holder !== t.personId);
  return { pays: cashPays, cash: cashPays.reduce((a, p) => a + p.amount, 0), own, ownTotal: own.reduce((a, p) => a + (p.sent || p.amount), 0), shop, goods, pickups: t.pickups, notes: t.notes };
}
function Handover({ id }) {
  const { db } = useApp();
  const t = (db.trips || []).find((x) => x.id === id);
  if (!t) return <><Header title="জমা দেওয়ার হিসাব" /><div className="empty">ট্রিপ পাওয়া যায়নি</div></>;
  const h = tripSummary(db, t);
  const text = '*জমা দেওয়ার হিসাব* — ' + t.person + ' · ট্রিপ ' + dn(t.no) + ' · ' + dmy(t.date) + '\n\n১. হাতে ক্যাশ: ' + tk(h.cash) + '\n' + h.pays.map((p) => '• ' + (cById(db, p.customerId) || {}).name + ' ' + tk(p.amount)).join('\n')
    + ([...h.own, ...h.shop].length ? '\n\nঅনলাইনে: \n' + [...h.own, ...h.shop].map((p) => '• ' + accName(db, p.acc) + ' ' + tk(p.sent || p.amount) + (p.trx ? ' (' + p.trx + ')' : '')).join('\n') : '')
    + '\n\n২. ফেরত দেওয়ার মাল: ' + bn(h.goods.reduce((a, g) => a + g.qty, 0)) + 'টি\n' + h.goods.map((g) => '• ' + g.name + ' × ' + bn(g.qty) + ' (' + g.why + ')').join('\n')
    + '\n\n৩. দোকান থেকে আনা: ' + bn(h.pickups.length) + '\n' + h.pickups.map((k) => '• ' + pById(db, k.pid).name + ' × ' + bn(k.qty) + ' · ' + (cById(db, k.customerId) || {}).name + ' · ' + k.reason).join('\n')
    + (h.notes.length ? '\n\n৪. নোট\n' + h.notes.map((n) => '• মেমো ' + dn(n.no) + ': ' + n.text).join('\n') : '');
  let secNo = 0; const N = () => (secNo += 1);
  const Sec = ({ n, t: title, right }) => <div className="sec" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{bn(n)}. {title}</span><span style={{ color: 'var(--ink)' }}>{right}</span></div>;
  return (
    <>
      <Header title="জমা দেওয়ার হিসাব" sub={t.person + ' · ট্রিপ ' + dn(t.no) + ' · ' + dmy(t.date)} />
      <div className="pad stack" style={{ gap: 8 }}>
        <Sec n={N()} t={h.cash < 0 ? 'নিজের পকেট থেকে দিলাম' : 'হাতে ক্যাশ'} right={tk(Math.abs(h.cash))} />
        {h.cash < 0 && <div className="tiny muted">মালিক এই টাকা আপনাকে ফেরত দেবেন</div>}
        <div className="card list">{!h.pays.length && <div className="small muted" style={{ padding: '10px 14px' }}>কোনো টাকা নেওয়া হয়নি</div>}{h.pays.map((p) => <div key={p.id} className="row" style={{ padding: '10px 14px' }}><span>{(cById(db, p.customerId) || {}).name}<br /><span className="tiny muted">মেমো {dn(p.memoNo)} · {bn((p.at || '').slice(11))}{p.refund ? ' · নগদ ফেরত দিলো' : ''}</span></span><b>{tk(Math.abs(p.amount))}</b></div>)}</div>
        {(h.own.length > 0 || h.shop.length > 0) && <>
          <Sec n={N()} t="অনলাইনে এলো" right={tk(h.ownTotal + h.shop.reduce((a, p) => a + p.amount, 0))} />
          <div className="card list">{[...h.own, ...h.shop].map((p) => <div key={p.id} className="row" style={{ padding: '10px 14px' }}><PayIcon acc={p.acc} size={28} /><span style={{ flex: 1 }}>{accName(db, p.acc)}<br /><span className="tiny muted">{(cById(db, p.customerId) || {}).name}{p.trx ? ' · ' + p.trx : ''}</span></span><b>{tk(p.sent || p.amount)}</b></div>)}</div>
        </>}
        <Sec n={N()} t="ফেরত দেওয়ার মাল" right={bn(h.goods.reduce((a, g) => a + g.qty, 0)) + 'টি'} />
        <div className="card list">{!h.goods.length && <div className="small muted" style={{ padding: '10px 14px' }}>সব মাল দেওয়া হয়েছে</div>}{h.goods.map((g) => <div key={g.key} className="row" style={{ padding: '10px 14px' }}><span>{g.name} × {bn(g.qty)}<br /><span className="tiny muted">{g.shop}</span></span><span className={g.why === 'ভাঙা' ? 'tag r' : 'tag'}>{g.why}</span></div>)}</div>
        <Sec n={N()} t="দোকান থেকে আনা" right={bn(h.pickups.length) + 'টি'} />
        <div className="card list">{!h.pickups.length && <div className="small muted" style={{ padding: '10px 14px' }}>কিছু আনা হয়নি</div>}{h.pickups.map((k, i) => <div key={i} className="row" style={{ padding: '10px 14px' }}><span>{pById(db, k.pid).name} × {bn(k.qty)}<br /><span className="tiny muted">{(cById(db, k.customerId) || {}).name}</span></span><span className="tag n">{k.reason}</span></div>)}</div>
        {h.notes.length > 0 && <><Sec n={N()} t="নোট" /><div className="card cardpad small">{h.notes.map((n, i) => <div key={i}>মেমো {dn(n.no)}: {n.text}</div>)}</div></>}
        <div style={{ height: 70 }} />
      </div>
      <div className="bar"><button className="btn btn-sec" style={{ width: 56, padding: 0 }} aria-label="হোয়াটসঅ্যাপে পাঠান" onClick={() => openWhatsApp(text)}><Ic n="wa" /></button><button className="btn btn-pri" style={{ flex: 1 }} onClick={() => shareText(text, () => {})}>মালিককে দেখান / পাঠান</button></div>
    </>
  );
}

// Owner: match cash, goods and pickups, then close. Shortages are written against the person.
function TripClose({ id }) {
  const { db, update, say, go, user, online } = useApp();
  const t = (db.trips || []).find((x) => x.id === id);
  const h = t ? tripSummary(db, t) : null;
  const [ok, setOk] = useState(() => (h ? Object.fromEntries(h.goods.map((g) => [g.key, true])) : {}));
  const [counted, setCounted] = useState(h ? h.cash : 0);
  const [repay, setRepay] = useState(true); // he paid customers from his own pocket: did the owner give it back now?
  const [ownWhat, setOwnWhat] = useState('cash'); const [charge, setCharge] = useState(0); // cash = cashed out and handed in · kept = still in the account / sent to owner · none = not received
  const gotOwn = ownWhat !== 'none';
  if (!t) return <><Header title="ট্রিপ" /><div className="empty">ট্রিপ পাওয়া যায়নি</div></>;
  const ms = t.memoNos.map((n) => saleByNo(db, n)).filter(Boolean);
  const pending = ms.filter((x) => x.delivery.status === 'onway' && x.delivery.tripId === t.id);
  const isOpen = t.status === 'open';
  const ownPocket = h.cash < 0 ? r2(-h.cash) : 0;
  const countedNow = ownPocket ? (repay ? h.cash : 0) : counted;
  const shortCash = ownPocket ? 0 : r2(Math.max(0, h.cash - counted));
  const ownMissing = h.own.length && !gotOwn ? h.ownTotal : 0;
  const lost = h.goods.filter((g) => !ok[g.key]);
  const close = () => {
    if (pending.length) { say(bn(pending.length) + 'টি মেমোর ডেলিভারি এখনো লেখা হয়নি'); return; }
    const own = h.own.length ? { own_account_action: { cash: 'cashed', kept: 'kept', none: 'missing' }[ownWhat], ...(ownWhat === 'cash' ? { cashout_charge_amount: charge } : {}) } : {};
    online(async (fresh) => api('/trips/' + id + '/close', { method: 'POST', body: { id: uuid(), business_date: today(), ...(h.cash > 0 ? { counted_amount: counted } : {}),
      ...(ownPocket ? { repaid_staff: repay } : {}), ...own, goods_missing: await lostIds(db, fresh, id, lost.map((g) => g.key)) } }), () => { update((d) => {
      const tr = d.trips.find((x) => x.id === id);
      d.returns.filter((r) => r.tripId === id && r.outcome === 'transit').forEach((r) => {
        transitMove(d, r.pid, r.vid, r.qty, ok[r.id] ? 'back' : 'lost', 'মেমো ' + r.saleNo + (ok[r.id] ? '' : ' · ' + t.person));
        if (!ok[r.id]) { r.outcome = 'lost'; d.losses.push({ id: uid(), date: today(), pid: r.pid, qty: r.qty, amount: r2((r.cost || 0) * r.qty), reason: 'ডেলিভারিতে কম · ' + t.person, by: user }); }
        else if (r.reason === 'ভাঙা') { r.outcome = 'damaged'; const p = pById(d, r.pid); p.damaged += r.qty; mv(d, r.pid, 'damage', r.qty, 'damaged', 'ডেলিভারিতে ভাঙা'); }
        else { r.outcome = 'stock'; stockIn(d, r.pid, r.vid, r.qty, r.cost, 'back', 'মেমো ' + r.saleNo); }
      });
      d.payments.filter((p) => p.tripId === id && !p.handedAt).forEach((p) => { p.handedAt = today(); p.handedTo = user; if ((accOf(d, p.acc) || {}).holder === tr.personId && gotOwn) { p.verified = true; if (ownWhat === 'cash') p.cashedOut = today(); } });
      if (h.own.length && ownWhat === 'cash') tr.cashedOut = { date: today(), amount: r2(h.ownTotal - charge), charge };
      if (charge > 0 && ownWhat === 'cash') d.expenses.push({ id: uid(), date: today(), cat: 'ক্যাশ আউট চার্জ', amount: charge, note: t.person + ' · ট্রিপ ' + dn(tr.no), staff: user });
      const ownShort = h.own.length && !gotOwn ? h.ownTotal : 0;
      if (ownShort) d.losses.push({ id: uid(), date: today(), pid: null, qty: 0, amount: ownShort, reason: 'অনলাইনের টাকা বুঝে পাওয়া যায়নি · ' + t.person, by: user });
      if (shortCash > 0) d.losses.push({ id: uid(), date: today(), pid: null, qty: 0, amount: shortCash, reason: 'ক্যাশ কম · ' + t.person, by: user });
      tr.status = 'closed'; tr.closedAt = stamp(); tr.closedBy = user; tr.counted = countedNow; if (ownPocket && !repay) tr.owedToStaff = ownPocket; tr.shortCash = shortCash; tr.shortGoods = lost.reduce((a, g) => a + g.qty, 0);
      tr.memoNos.forEach((n) => { const m = d.sales.find((x) => x.no === n); if (m && m.delivery) m.delivery.log.push({ t: stamp(), by: user, text: 'ট্রিপ ' + dn(tr.no) + ' বন্ধ হলো' }); });
      const u = d.staff.find((x) => x.id === tr.personId);
      if (u && ownPocket) logTo(u, repay ? 'ট্রিপ ' + dn(tr.no) + ': নিজের পকেট থেকে দেওয়া ' + tk(ownPocket) + ' — মালিক ফেরত দিলেন' : 'ট্রিপ ' + dn(tr.no) + ': দোকান দেবে ' + tk(ownPocket));
      if (u && (shortCash > 0 || tr.shortGoods)) logTo(u, 'ট্রিপ ' + dn(tr.no) + ' এ কম: ' + (shortCash ? tk(shortCash) + ' টাকা' : '') + (shortCash && tr.shortGoods ? ', ' : '') + (tr.shortGoods ? bn(tr.shortGoods) + 'টি মাল' : ''));
    });
    say('ট্রিপ বন্ধ হলো — টাকা দোকানের ক্যাশে যোগ হলো'); go('deliveries', { tab: 'done' }); });
  };
  let secNo = 0; const N = () => (secNo += 1);
  const Sec = ({ n, t: title, right }) => <div className="sec" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{bn(n)}. {title}</span><span style={{ color: 'var(--ink)' }}>{right}</span></div>;
  const allGood = !shortCash && !lost.length && !ownMissing;
  return (
    <>
      <Header title={isOpen ? 'ট্রিপ বন্ধ' : 'ট্রিপ ' + dn(t.no)} sub={t.person + ' · গেল ' + dmy(t.date) + (isOpen ? '' : ' · বন্ধ ' + dmy((t.closedAt || '').slice(0, 10)) + ' · ' + t.closedBy)} right={<span className="own">মালিক</span>} />
      <div className="pad stack" style={{ gap: 8 }}>
        {pending.length > 0 && <div className="warn"><Ic n="warn" s={18} />{bn(pending.length)}টি মেমোর ডেলিভারি এখনো লেখা হয়নি: {pending.map((x) => dn(x.no)).join(', ')}</div>}
        <div className="card list">{ms.map((x) => { const c = cById(db, x.customerId); const st = x.delivery.tripId === t.id || !notYet(x) ? x.delivery.status : 'pending'; return (
          <button key={x.no} className="li" onClick={() => go('bill', { no: x.no })}><span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{c ? c.name : ''}</span><span className="tiny muted">মেমো {dn(x.no)}</span></span><span className={DSTAT[st][0]}>{x.delivery.tripId === t.id || !notYet(x) ? DSTAT[st][1] : 'দোকান বন্ধ ছিল'}</span></button>); })}</div>
        <Sec n={N()} t={ownPocket ? 'নিজের পকেট থেকে' : 'হাতে ক্যাশ'} right={tk(Math.abs(h.cash))} />
        <div className="card list">
          {h.pays.map((p) => <div key={p.id} className="row small" style={{ padding: '8px 14px' }}><span>{(cById(db, p.customerId) || {}).name}{p.refund ? ' · নগদ ফেরত দিলো' : ''}</span><span>{tk(Math.abs(p.amount))}</span></div>)}
          {isOpen && ownPocket > 0 ? <>
              <div className="row" style={{ padding: '10px 14px', background: 'var(--warn-soft)' }}><span className="small" style={{ color: 'var(--warn-t)' }}>{t.person} নিজের পকেট থেকে দিয়েছে</span><b style={{ color: 'var(--warn-t)' }}>{tk(ownPocket)}</b></div>
              <label className="row" style={{ padding: '10px 14px' }}><span className="small b">{t.person}কে {tk(ownPocket)} দিলাম (ড্রয়ার থেকে)</span><input type="checkbox" role="switch" className="tg" checked={repay} onChange={(e) => setRepay(e.target.checked)} /></label>
              {!repay && <div className="tiny muted" style={{ padding: '0 14px 10px' }}>পরে দেবেন — {t.person}এর হিসাবে “দোকান দেবে {tk(ownPocket)}” লেখা থাকবে</div>}
            </>
            : isOpen ? <div className="row" style={{ padding: '10px 14px' }}><span className="b">গুনে পেলাম</span><span style={{ width: 130 }}><AmountField compact value={counted} onChange={setCounted} title="কত টাকা জমা দিলো?" /></span></div>
            : (t.counted || 0) < 0 ? <div className="row small" style={{ padding: '10px 14px' }}><span>{t.person}কে ড্রয়ার থেকে দিলেন</span><b>{tk(-(t.counted || 0))}</b></div>
            : <div className="row small" style={{ padding: '10px 14px' }}><span>জমা পেলাম</span><b>{tk(t.counted || 0)}</b></div>}
          {(isOpen ? shortCash : t.shortCash) > 0 && <div className="row" style={{ padding: '10px 14px', background: 'var(--out-soft)' }}><span className="out small">কম — {t.person}এর নামে লেখা হবে (একবারই)</span><b className="out">{tk(isOpen ? shortCash : t.shortCash)}</b></div>}
          {(isOpen ? counted - h.cash : (t.counted || 0) - h.cash) > 0 && <div className="row" style={{ padding: '10px 14px', background: 'var(--warn-soft)' }}><span className="small" style={{ color: 'var(--warn-t)' }}>বেশি পেলাম — আয় ধরা হবে না, কেন বেশি দেখে নিন</span><b style={{ color: 'var(--warn-t)' }}>{tk(r2(Math.abs((isOpen ? counted : t.counted || 0) - h.cash)))}</b></div>}
          <div className="tiny muted" style={{ padding: '0 14px 10px' }}>ক্যাশ মেলানোতে শুধু যা গুনে পেলেন সেটাই ড্রয়ারে ধরা হবে</div>
        </div>
        {(h.own.length > 0 || h.shop.length > 0) && <>
          <Sec n={N()} t="অনলাইনে এলো" right={tk(h.ownTotal + h.shop.reduce((a, p) => a + p.amount, 0))} />
          <div className="card list">
            {h.shop.map((p) => <div key={p.id} className="row small" style={{ padding: '9px 14px' }}><PayIcon acc={p.acc} size={26} /><span style={{ flex: 1 }}>{accName(db, p.acc)} · {p.trx || 'TrxID নেই'}<br /><span className="tiny muted">দোকানের অ্যাকাউন্টে — ক্যাশ মেলানোতে যাচাই করুন</span></span><span>{tk(p.sent || p.amount)}</span></div>)}
            {h.own.map((p) => <div key={p.id} className="row small" style={{ padding: '9px 14px' }}><PayIcon acc={p.acc} size={26} /><span style={{ flex: 1 }}>{accName(db, p.acc)} · {p.trx || 'TrxID নেই'}<br /><span className="tiny muted">{t.person}এর নিজের অ্যাকাউন্টে</span></span><span>{tk(p.sent || p.amount)}</span></div>)}
            {h.own.length > 0 && isOpen && <>
              <div style={{ padding: '10px 14px' }}>
                <div className="small b" style={{ marginBottom: 6 }}>{t.person}এর অ্যাকাউন্টের {tk(h.ownTotal)} কী হলো?</div>
                <div className="seg">{[['cash', 'ক্যাশ করে দিলো'], ['kept', 'অ্যাকাউন্টেই আছে'], ['none', 'পাইনি']].map(([k, tt]) => <button key={k} className={ownWhat === k ? 'on' : ''} onClick={() => setOwnWhat(k)}>{tt}</button>)}</div>
                <div className="tiny muted" style={{ marginTop: 4 }}>{ownWhat === 'cash' ? 'ড্রয়ারে যোগ হবে ' + tk(r2(h.ownTotal - charge)) + ' — অনলাইন তালিকা থেকে সরবে' : ownWhat === 'kept' ? 'অনলাইনের তালিকায় থাকবে, ড্রয়ারে যোগ হবে না' : 'পুরো টাকা ' + t.person + 'এর নামে কম লেখা হবে'}</div>
              </div>
              {ownWhat === 'cash' && <div className="row" style={{ padding: '10px 14px' }}><span className="small">ক্যাশ আউটে চার্জ কাটলো<br /><span className="tiny muted">কাস্টমার চার্জ দিয়ে থাকলে ০ রাখুন</span></span><span style={{ width: 120 }}><AmountField compact value={charge} onChange={setCharge} title="ক্যাশ আউট চার্জ" /></span></div>}
            </>}
          </div>
        </>}
        <Sec n={N()} t="ফেরত আসা মাল" right={bn(h.goods.reduce((a, g) => a + g.qty, 0)) + 'টি'} />
        <div className="card list">
          {!h.goods.length && <div className="small muted" style={{ padding: '10px 14px' }}>সব মাল দোকানে দেওয়া হয়েছে</div>}
          {h.goods.map((g) => (
            <label key={g.key} className="row" style={{ padding: '10px 14px', cursor: isOpen && g.kind === 'ret' ? 'pointer' : 'default' }}>
              <span style={{ flex: 1 }}>{g.name} × {bn(g.qty)}<br /><span className="tiny muted">{g.shop} · {g.why}{g.kind === 'res' ? ' · এই মেমোর জন্য আলাদা থাকবে' : g.why === 'ভাঙা' ? ' · নষ্ট মালে যাবে' : ' · স্টকে ফিরবে'}</span></span>
              {isOpen && g.kind === 'ret' ? <input type="checkbox" role="switch" className="tg" checked={!!ok[g.key]} onChange={(e) => setOk({ ...ok, [g.key]: e.target.checked })} aria-label="পেলাম" /> : <Ic n="check" s={18} />}
            </label>
          ))}
          {isOpen && lost.length > 0 && <div className="small out" style={{ padding: '10px 14px', background: 'var(--out-soft)' }}>{bn(lost.reduce((a, g) => a + g.qty, 0))}টি মাল পাওয়া যায়নি — {t.person}এর নামে লস লেখা হবে</div>}
        </div>
        <Sec n={N()} t="দোকান থেকে আনা" right={bn(h.pickups.length) + 'টি'} />
        <div className="card list">
          {!h.pickups.length && <div className="small muted" style={{ padding: '10px 14px' }}>কিছু আনা হয়নি</div>}
          {h.pickups.map((k, i) => <div key={i} className="row" style={{ padding: '10px 14px' }}><span style={{ flex: 1 }}>{pById(db, k.pid).name} × {bn(k.qty)}<br /><span className="tiny muted">{(cById(db, k.customerId) || {}).name} · {k.reason}{k.note ? ' · ' + k.note : ''}</span></span><button className="mini soft" onClick={() => go('returns')}>ঠিক করুন</button></div>)}
        </div>
        {h.notes.length > 0 && <><Sec n={N()} t="নোট" /><div className="card cardpad small">{h.notes.map((n, i) => <div key={i} className="row" style={{ padding: '3px 0' }}><span>মেমো {dn(n.no)}: {n.text}</span><button className="mini" onClick={() => go('bill', { no: n.no })}>মেমো</button></div>)}</div></>}
        {isOpen && <div className="card cardpad" style={{ background: allGood ? 'var(--brand-soft)' : 'var(--out-soft)', borderColor: 'transparent' }}><b className={allGood ? 'in' : 'out'}>{allGood ? 'সব মিলেছে' : 'কম আছে — বন্ধ করলে ' + t.person + 'এর নামে লেখা হবে'}</b></div>}
        <div style={{ height: 70 }} />
      </div>
      {isOpen && <div className="bar"><button className="btn btn-pri btn-full" onClick={close}>ট্রিপ বন্ধ করুন</button></div>}
    </>
  );
}

function PayAccounts({ update }) {
  const { db, say } = useApp();
  const [f, setF] = useState(null);
  const accs = db.settings.payAccounts || [];
  const holderName = (h) => (h === 'owner' ? 'মালিকের' : ((db.staff.find((u) => u.id === h) || {}).name || '') + 'এর');
  const save = () => {
    if (!f.name.trim() || !f.number.trim()) { say('নাম আর নম্বর দিন'); return; }
    const rec = { ...f, name: f.name.trim(), number: f.number.trim(), charge: f.charge ? Number(f.charge) : null };
    const id = rec.id || uid('a'); const old = accs.find((a) => a.id === rec.id);
    const call = () => (old ? api('/payment-accounts/' + id, { method: 'PATCH', body: diff(accBody(db, old), accBody(db, rec)) }) : api('/payment-accounts', { method: 'POST', body: { id, type: rec.type, ...accBody(db, rec) } }));
    update((d) => { d.settings.payAccounts = d.settings.payAccounts || []; const i = d.settings.payAccounts.findIndex((a) => a.id === rec.id); if (i >= 0) d.settings.payAccounts[i] = rec; else d.settings.payAccounts.push({ ...rec, id }); }, false, 'টাকা নেওয়ার মাধ্যম: ' + PAY_TYPES[rec.type][0] + ' · ' + rec.name + (f.id ? ' বদলালো' : ' যোগ হলো'), call);
    setF(null);
  };
  const del = () => { const id = f.id; update((d) => { d.settings.payAccounts = d.settings.payAccounts.filter((a) => a.id !== id); }, false, 'টাকা নেওয়ার মাধ্যম মুছলো: ' + f.name, () => api('/payment-accounts/' + id, { method: 'DELETE' })); setF(null); };
  return (
    <>
      <div className="card list">
        <div className="row" style={{ padding: '10px 14px' }}><PayIcon acc="cash" /><span style={{ flex: 1 }}>ক্যাশ<br /><span className="tiny muted">সবসময় আছে</span></span></div>
        {accs.map((a) => (
          <button key={a.id} className="li" onClick={() => setF({ ...a, charge: a.charge ?? '' })}>
            <PayIcon acc={a.id} />
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block' }}>{PAY_TYPES[a.type][0]} · {a.name}</span><span className="tiny muted">{bn(a.number)} · {holderName(a.holder)} অ্যাকাউন্ট{a.charge ? ' · চার্জ ' + bn(a.charge) + '%' : ''}</span></span>
            <Ic n="next" s={18} />
          </button>
        ))}
      </div>
      <button className="mini soft" onClick={() => setF({ type: 'bkash', holder: 'owner', name: '', number: '', charge: '' })}><Ic n="plus" s={16} />নতুন মাধ্যম</button>
      <label className="row small"><span>TrxID দিতেই হবে</span><input type="checkbox" role="switch" className="tg" checked={!!db.settings.trxRequired} onChange={(e) => update((d) => { d.settings.trxRequired = e.target.checked; }, true, 'TrxID ' + (e.target.checked ? 'দরকারি' : 'ঐচ্ছিক'))} /></label>
      <div className="tiny muted">চার্জ % দিলে বিলের সময় বলে দেবে কাস্টমার কত পাঠাবে। ফাঁকা বা ০ রাখলে কিছু বলবে না।</div>
      {f && <Sheet title={f.id ? 'মাধ্যম বদলান' : 'নতুন মাধ্যম'} onClose={() => setF(null)}>
        <div className="stack">
          <div className="chips" style={{ flexWrap: 'wrap' }}>{Object.entries(PAY_TYPES).map(([k, [t]]) => <button key={k} className={f.type === k ? 'on' : ''} onClick={() => setF({ ...f, type: k })}>{t}</button>)}</div>
          <label className="lbl">নাম (কার/কোন অ্যাকাউন্ট)<input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="মালিক, জয়, DBBL…" /></label>
          <label className="lbl">নম্বর / অ্যাকাউন্ট নং<input className="input" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} placeholder="01XXX-XXXXXX" /></label>
          <div className="lbl">কার অ্যাকাউন্ট<div className="chips" style={{ flexWrap: 'wrap' }}><button className={f.holder === 'owner' ? 'on' : ''} onClick={() => setF({ ...f, holder: 'owner' })}>দোকান/মালিক</button>{db.staff.filter((u) => u.role !== 'owner' && u.active).map((u) => <button key={u.id} className={f.holder === u.id ? 'on' : ''} onClick={() => setF({ ...f, holder: u.id })}>{u.name}</button>)}</div></div>
          <label className="lbl">ক্যাশ আউট চার্জ % (ঐচ্ছিক)<input className="input" inputMode="decimal" value={f.charge} onChange={(e) => setF({ ...f, charge: en(e.target.value).replace(/[^0-9.]/g, '') })} placeholder="যেমন ১.৮৫ — না থাকলে ফাঁকা" /></label>
          <button className="btn btn-pri btn-full" onClick={save}>রাখুন</button>
          {f.id && <button className="btn btn-sec btn-full" style={{ color: 'var(--out)', borderColor: 'var(--out)', fontSize: 15 }} onClick={del}>মুছুন</button>}
        </div>
      </Sheet>}
    </>
  );
}

/* ================= EXCEL IMPORT (owner) ================= */
export function applyImport(d, type, checked, dupMode, user) {
  const res = { added: 0, updated: 0, skipped: 0, stockRows: 0, newCats: 0, newLines: 0 };
  const catFor = (path) => {
    let parent = null; let id = null;
    path.forEach((nm) => { let k = d.categories.find((c) => (c.parentId || null) === parent && c.name.trim() === nm); if (!k) { k = { id: uid('k'), name: nm, parentId: parent, log: [] }; logTo(k, 'Excel থেকে তৈরি'); d.categories.push(k); res.newCats++; } parent = k.id; id = k.id; });
    return id;
  };
  const lineFor = (nm) => { if (!nm) return ''; let l = d.lines.find((x) => x.name.trim() === nm); if (!l) { l = { id: uid('l'), name: nm, log: [] }; logTo(l, 'Excel থেকে তৈরি'); d.lines.push(l); res.newLines++; } return l.id; };
  checked.forEach((row) => {
    if (row.status === 'error' || (row.status === 'dup' && dupMode !== 'update')) { res.skipped++; return; }
    const x = row.data;
    if (type === 'products') {
      if (row.status === 'dup') {
        const p = pById(d, row.dup);
        if (p.ws !== x.ws) { d.priceLog.push({ date: today(), pid: p.id, field: 'ws', from: p.ws, to: x.ws, by: user, logged: true }); logTo(p, 'Excel: পাইকারি দাম ' + tk(p.ws) + ' › ' + tk(x.ws)); p.ws = x.ws; }
        if (p.min !== x.min) { d.priceLog.push({ date: today(), pid: p.id, field: 'min', from: p.min, to: x.min, by: user, logged: true }); logTo(p, 'Excel: কমপক্ষে দাম ' + tk(p.min) + ' › ' + tk(x.min)); p.min = x.min; }
        res.updated++; return;
      }
      const catId = x.cat.length ? catFor(x.cat) : null;
      const top = catId ? kById(d, catTop(d, catId)) : null;
      const id = uid('p');
      const p = { id, name: x.name, catId, type: x.type, cost: x.cost, ws: x.ws, min: x.min, lowAt: x.lowAt, warranty: x.warranty, icon: (top && ICON_FOR_TOP[top.name]) || 'box', serial: false, bom: [], tags: x.tags, hasVar: false, lastCost: x.cost, stock: 0, damaged: 0, repaired: 0, batches: [], variants: [], log: [] };
      d.products.push(p); logTo(p, 'Excel থেকে আনা হলো');
      const v = newVariant(d, ''); p.variants.push(v);
      if (x.stock > 0) { stockIn(d, id, v.id, x.stock, x.cost, 'opening', 'Excel'); res.stockRows++; }
      res.added++;
    } else if (type === 'buyers') {
      if (row.status === 'dup') { const c = cById(d, row.dup); const ch = [];
        if (x.phone && c.phone !== x.phone) { c.phone = x.phone; ch.push('মোবাইল'); }
        if (x.wa && c.wa !== x.wa) { c.wa = x.wa; c.sameWa = false; ch.push('হোয়াটসঅ্যাপ'); }
        if (x.line) { const lid = lineFor(x.line); if (c.line !== lid) { c.line = lid; ch.push('লাইন'); } }
        if (x.address && c.address !== x.address) { c.address = x.address; ch.push('ঠিকানা'); }
        if (x.limit && c.limit !== x.limit) { c.limit = x.limit; ch.push('বাকির সীমা'); }
        if (ch.length) logTo(c, 'Excel থেকে বদলালো: ' + ch.join(', ')); res.updated++; return; }
      const c = { id: uid('c'), name: x.name, kind: x.kind, phone: x.phone, wa: x.wa || x.phone, sameWa: !x.wa, line: lineFor(x.line), address: x.address, photo: null, limit: x.limit, payDay: '', openingDue: x.due, log: [] };
      logTo(c, 'Excel থেকে আনা হলো' + (x.due ? ' · আগের বাকি ' + tk(x.due) : '')); d.customers.push(c); res.added++;
    } else {
      if (row.status === 'dup') { const sp = sById(d, row.dup); if (x.phone && sp.phone !== x.phone) { sp.phone = x.phone; logTo(sp, 'Excel থেকে বদলালো: মোবাইল'); } res.updated++; return; }
      const sp = { id: uid('s'), name: x.name, phone: x.phone, openingDue: x.due, log: [] };
      logTo(sp, 'Excel থেকে আনা হলো' + (x.due ? ' · আগের পাওনা ' + tk(x.due) : '')); d.suppliers.push(sp); res.added++;
    }
  });
  (d.imports = d.imports || []).push({ t: stamp(), by: user, type, ...res });
  return res;
}
// ---------- server mode: Excel import (step 2g-4, online only). The server reads the same text cells and checks them again. ----------
const IMP_COL = { name: 'name', cost: 'cost', ws: 'ws_price', min: 'min_price', stock: 'stock_qty', cat: 'category', tags: 'tags', warranty: 'warranty', type: 'type', lowAt: 'low_at',
  phone: 'phone', wa: 'whatsapp', kind: 'kind', lineName: 'line', address: 'address', limit: 'credit_limit_amount', due: 'opening_due_amount' };
const impRow = (x) => { const o = { row_no: x.line }; Object.entries(x.raw).forEach(([k, v]) => { const c = IMP_COL[k]; if (c && v != null && String(v).trim() !== '') o[c] = String(v).trim(); }); return o; };
async function importCall(type, dupMode, rows) {
  const send = rows.filter((x) => x.status !== 'error'); const sum = { added: 0, updated: 0, skipped: 0, stockRows: 0, newCats: 0, newLines: 0, refused: [] };
  for (let i = 0; i < send.length; i += 1000) { // backend IMPORT_MAX_ROWS
    const r = await api('/imports', { method: 'POST', body: { id: uuid(), type, dup_mode: dupMode, rows: send.slice(i, i + 1000).map(impRow), business_date: today() } });
    sum.added += r.added; sum.updated += r.updated; sum.skipped += r.skipped; sum.stockRows += r.stock_rows || 0; sum.newCats += r.new_categories || 0; sum.newLines += r.new_lines || 0;
    (r.rows || []).filter((y) => y.status === 'skipped').forEach((y) => sum.refused.push(y));
  }
  return sum;
}

function Imports() {
  const { db, update, say, user, go, online } = useApp();
  const [type, setType] = useState(null); const [rows, setRows] = useState(null); const [fileName, setFileName] = useState('');
  const [tab, setTab] = useState('error'); const [dupMode, setDupMode] = useState('skip'); const [result, setResult] = useState(null); const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const def = type && IMPORTS[type];
  const reset = () => { setRows(null); setResult(null); setFileName(''); setDupMode('skip'); };
  const onFile = async (f) => {
    if (!f) return; setBusy(true);
    try {
      const { rows: raw, missingCols } = await readFile(f, type);
      if (missingCols.length) { say('কলাম পাওয়া যায়নি: ' + missingCols.join(', ') + ' — টেমপ্লেট দেখে নিন'); setBusy(false); return; }
      if (!raw.length) { say('ফাইলে কোনো লাইন নেই'); setBusy(false); return; }
      const checked = checkRows(db, type, raw); setRows(checked); setFileName(f.name);
      setTab(checked.some((x) => x.status === 'error') ? 'error' : checked.some((x) => x.status === 'dup') ? 'dup' : 'ok');
    } catch (e) { say('ফাইল পড়া গেল না — .xlsx বা .csv দিন'); }
    setBusy(false);
  };
  const doImport = () => {
    const skippedRows = rows.filter((x) => x.status === 'error' || (x.status === 'dup' && dupMode !== 'update'));
    if (SERVER) {
      setBusy(true);
      online(() => importCall(type, dupMode, rows), (r) => {
        // rows the server skipped too (e.g. already there): add them to the list with the server's reason
        const more = r.refused.map((y) => rows.find((x) => x.line === y.row_no)).filter((x) => x && !skippedRows.includes(x))
          .map((x) => ({ ...x, errors: r.refused.find((y) => y.row_no === x.line).reasons || [] }));
        setResult({ ...r, skipped: skippedRows.length + more.length, skippedRows: [...skippedRows, ...more] });
      }).finally(() => setBusy(false));
      return;
    }
    let res = null;
    update((d) => { res = applyImport(d, type, rows, dupMode, user); });
    setResult({ ...res, skippedRows });
  };
  const back = () => (rows || result ? reset() : setType(null));
  const cnt = (st) => (rows || []).filter((x) => x.status === st).length;
  const goodCount = cnt('ok') + (dupMode === 'update' ? cnt('dup') : 0);

  if (!type) {
    const hist = (db.imports || []).slice().reverse().slice(0, 10);
    return (
      <>
        <Header title="Excel থেকে আনুন" sub="একসাথে অনেক তথ্য" />
        <div className="pad stack">
          <div className="sec">কী আনবেন?</div>
          <div className="card list">{Object.entries(IMPORTS).map(([k, x]) => (
            <button key={k} className="li" onClick={() => { setType(k); reset(); }}>
              <Circle n={x.icon} size={42} />
              <span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{x.title}</span><span className="tiny muted">{x.hint}</span></span>
              <Ic n="next" s={18} />
            </button>))}</div>
          <div className="tiny muted">আরো তালিকা পরে যোগ হবে।</div>
          {hist.length > 0 && <>
            <div className="sec">আগে আনা হয়েছে</div>
            <div className="card list">{hist.map((h, i) => (
              <div key={i} className="row" style={{ padding: '10px 14px' }}><span className="small">{IMPORTS[h.type].title} · নতুন {bn(h.added)}{h.updated ? ' · বদলালো ' + bn(h.updated) : ''}{h.skipped ? ' · বাদ ' + bn(h.skipped) : ''}<br /><span className="tiny muted">{h.by} · {dmy(h.t.slice(0, 10))} {bn(h.t.slice(11))}</span></span><span className="tag g">সফল</span></div>))}</div>
          </>}
        </div>
      </>
    );
  }
  return (
    <>
      <header className="hdr"><div className="hdr-row">
        <button className="iconbtn" onClick={back} aria-label="ফিরে যান"><Ic n="back" s={26} w={2} /></button>
        <div style={{ flex: 1, minWidth: 0 }}><div className="h-title">{def.title} আনুন</div>{fileName && <div className="h-sub">{fileName} · {bn((rows || []).length)} লাইন</div>}</div>
      </div></header>
      <div className="pad stack">
        {result ? <>
          <div className="card cardpad" style={{ textAlign: 'center' }}>
            <Circle n="check" size={56} /><div className="b" style={{ fontSize: 18, marginTop: 8 }}>{bn(result.added)}টি {def.title} আনা হলো</div><div className="tiny muted">{user} · আজ</div>
          </div>
          <div className="card list">
            <div className="row" style={{ padding: '10px 14px' }}><span>নতুন</span><b>{bn(result.added)}</b></div>
            {result.updated > 0 && <div className="row" style={{ padding: '10px 14px' }}><span>বদলানো (আগে থেকে ছিল)</span><b>{bn(result.updated)}</b></div>}
            {type === 'products' && <div className="row" style={{ padding: '10px 14px' }}><span>শুরুর স্টক লেখা হলো</span><b>{bn(result.stockRows)}টিতে</b></div>}
            {result.newCats > 0 && <div className="row" style={{ padding: '10px 14px' }}><span>নতুন ক্যাটাগরি</span><b>{bn(result.newCats)}</b></div>}
            {result.newLines > 0 && <div className="row" style={{ padding: '10px 14px' }}><span>নতুন লাইন</span><b>{bn(result.newLines)}</b></div>}
            <div className="row" style={{ padding: '10px 14px' }}><span>বাদ গেল (ভুল / আগে আছে)</span><b className={result.skipped ? 'out' : ''}>{bn(result.skipped)}</b></div>
          </div>
          {result.skippedRows.length > 0 && <button className="card li" onClick={() => downloadSkipped(type, result.skippedRows)}><Circle n="warn" size={40} tone="red" /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>বাদ যাওয়া {bn(result.skippedRows.length)}টি লাইন</span><span className="tiny muted">কারণসহ Excel ফাইল — ঠিক করে আবার আনুন</span></span><span className="mini soft">নামান</span></button>}
          <div className="grid2">
            <button className="btn btn-sec" style={{ fontSize: 15 }} onClick={() => go(type === 'products' ? 'stock' : type === 'buyers' ? 'khata' : 'suppliers')}>দেখুন</button>
            <button className="btn btn-pri" onClick={() => { setType(null); reset(); }}>আরো আনুন</button>
          </div>
        </> : !rows ? <>
          <div className="sec">১. টেমপ্লেট নামান</div>
          <button className="card li" onClick={() => downloadTemplate(type)}><Circle n="sheet" size={42} /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{def.file}</span><span className="tiny muted">বাংলা কলাম · ১টি উদাহরণ লাইন · নির্দেশনা</span></span><span className="mini soft">নামান</span></button>
          <div className="sec">টেমপ্লেটের কলাম <span className="tag r">* দরকারি</span></div>
          <div className="card list">{def.cols.map((c) => <div key={c.key} className="row small" style={{ padding: '8px 14px' }}><span>{c.label}{c.req ? ' *' : ''}</span><span className="muted">{typeof c.ex === 'number' ? bn(c.ex) : c.ex || '—'}</span></div>)}</div>
          <div className="sec">২. ভরা ফাইল দিন</div>
          <button className="card cardpad" style={{ border: '1.5px dashed var(--brand)', textAlign: 'center', color: 'var(--brand-t)' }} onClick={() => fileRef.current && fileRef.current.click()} disabled={busy}>
            <Ic n="upload" s={28} /><div className="b">{busy ? 'পড়া হচ্ছে…' : 'ফাইল বাছুন'}</div><div className="tiny muted">.xlsx বা .csv</div>
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { onFile(e.target.files[0]); e.target.value = ''; }} />
        </> : <>
          <div className="grid3">
            <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num in" style={{ fontSize: 20 }}>{bn(cnt('ok'))}</div><div className="tiny muted">ঠিক আছে</div></div>
            <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num out" style={{ fontSize: 20 }}>{bn(cnt('error'))}</div><div className="tiny muted">ভুল আছে</div></div>
            <div className="card" style={{ padding: 10, textAlign: 'center' }}><div className="num" style={{ fontSize: 20, color: 'var(--warn-t)' }}>{bn(cnt('dup'))}</div><div className="tiny muted">আগে থেকে আছে</div></div>
          </div>
          <div className="seg">{[['all', 'সব'], ['error', 'ভুল ' + bn(cnt('error'))], ['dup', 'আগে আছে ' + bn(cnt('dup'))], ['ok', 'ঠিক ' + bn(cnt('ok'))]].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
          <div className="card list">
            {rows.filter((x) => tab === 'all' || x.status === tab).slice(0, 100).map((x) => (
              <div key={x.line} className="row" style={{ padding: '9px 14px', alignItems: 'flex-start' }}>
                <span className="tag n" style={{ marginTop: 2 }}>লাইন {bn(x.line)}</span>
                <span style={{ flex: 1, minWidth: 0 }} className="small">{x.data.name || '(নাম নেই)'}
                  {x.errors.length > 0 && <><br /><span className="tiny out">{x.errors.join(' · ')}</span></>}
                  {x.status === 'dup' && <><br /><span className="tiny" style={{ color: 'var(--warn-t)' }}>এই নামে/নম্বরে আগে থেকে আছে</span></>}
                  {x.status === 'ok' && x.data.warn && <><br /><span className="tiny" style={{ color: 'var(--warn-t)' }}>{x.data.warn}</span></>}</span>
                {x.status === 'ok' && <span className="small muted">{type === 'products' ? tk(x.data.ws) + (x.data.stock ? ' · ' + bn(x.data.stock) + 'টি' : '') : x.data.due ? tk(x.data.due) : ''}</span>}
              </div>))}
            {!rows.some((x) => tab === 'all' || x.status === tab) && <div className="empty">কিছু নেই</div>}
          </div>
          {cnt('dup') > 0 && <>
            <div className="sec">আগে থেকে আছে — কী করবেন?</div>
            <div className="seg">{[['skip', 'বাদ দিন'], ['update', type === 'products' ? 'দাম আপডেট করুন' : 'তথ্য আপডেট করুন']].map(([k, t]) => <button key={k} className={dupMode === k ? 'on' : ''} onClick={() => setDupMode(k)}>{t}</button>)}</div>
            {dupMode === 'update' && <div className="tiny muted">{type === 'products' ? 'শুধু পাইকারি আর কমপক্ষে দাম বদলাবে — স্টক বা কেনা দাম নয়।' : 'মোবাইল, লাইন, ঠিকানা, সীমা বদলাবে — আগের বাকি নয়।'}</div>}
          </>}
          {cnt('error') > 0 && <div className="tiny muted">ভুল লাইনগুলো বাদ যাবে — Excel এ ঠিক করে আবার আনতে পারবেন।</div>}
          <div style={{ height: 70 }} />
        </>}
      </div>
      {rows && !result && <div className="bar"><button className="btn btn-sec" style={{ fontSize: 15 }} onClick={reset}>অন্য ফাইল</button><button className="btn btn-pri" style={{ flex: 1 }} disabled={!goodCount} onClick={doImport}>{bn(goodCount)}টি {def.title} আনুন</button></div>}
    </>
  );
}
