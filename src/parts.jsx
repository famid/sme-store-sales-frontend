import React from 'react';
import { api } from './api.js';
import { uid, kById, catPath, W_UNITS, matchProduct, byBarcode, vOf, logTo } from './data.js';
import { useApp, bn, tk, Ic, PIc, Circle, Sheet, Stepper, listen } from './ui.jsx';

const { useState, useEffect, useRef } = React;

/* ---------- large lists: load ~30 rows at a time, remember how far you scrolled ---------- */
const pageMem = {};
export function usePaged(key, total, step = 30) {
  const [n, setN] = useState(pageMem[key] || step);
  const ref = useRef(null);
  useEffect(() => { setN(pageMem[key] || step); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pageMem[key] = n; }, [key, n]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined' || n >= total) return undefined;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setN((x) => Math.min(total, x + step)); }, { rootMargin: '400px' });
    io.observe(el); return () => io.disconnect();
  }, [total, n, step]);
  const more = () => setN((x) => Math.min(total, x + step));
  return [Math.min(n, total), ref, more];
}
export function PageFoot({ shown, total, sentinel, more }) {
  if (total <= 30) return null;
  return (
    <div ref={sentinel} className="pagefoot">
      <span>{bn(total)}টির মধ্যে {bn(shown)}টি দেখানো হচ্ছে</span>
      {shown < total && <button className="mini" onClick={more}>আরো দেখান</button>}
    </div>
  );
}

/* ---------- month groups for ledgers ---------- */
const MONTH = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
export const monthLabel = (ym) => (ym ? MONTH[Number(ym.slice(5, 7)) - 1] + ' ' + bn(ym.slice(0, 4)) : 'আগের হিসাব');
export function groupByMonth(rows, key = 'date') {
  const out = []; let cur = null;
  rows.forEach((r) => { const ym = (r[key] || '').slice(0, 7); if (!cur || cur.ym !== ym) { cur = { ym, label: monthLabel(ym), rows: [] }; out.push(cur); } cur.rows.push(r); });
  return out;
}
export function MonthFilter({ rows, value, onChange, key = 'date' }) {
  const months = [...new Set(rows.map((r) => (r[key] || '').slice(0, 7)).filter(Boolean))].slice(0, 6);
  if (months.length < 2) return null;
  return (
    <div className="chips">
      <button className={!value ? 'on' : ''} onClick={() => onChange('')}>সব মাস</button>
      {months.map((m) => <button key={m} className={value === m ? 'on' : ''} onClick={() => onChange(m)}>{monthLabel(m)}</button>)}
    </div>
  );
}

/* ---------- category picker: search, two levels shown, create inline ---------- */
export function CategoryPicker({ onPick, onClose, allowAny, topOnly, title = 'ক্যাটাগরি বাছুন' }) {
  const { db, update, say, online } = useApp();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(null); const [add, setAdd] = useState(false);
  const tops = db.categories.filter((k) => !k.parentId);
  const kids = (id) => db.categories.filter((k) => k.parentId === id);
  const recent = (db.recentCats || []).map((id) => kById(db, id)).filter(Boolean).filter((k) => !topOnly || !k.parentId).slice(0, 4);
  const found = q.trim() ? db.categories.filter((k) => (!topOnly || !k.parentId) && k.name.includes(q.trim())).slice(0, 60) : null;
  const pick = (k) => { if (k) update((d) => { d.recentCats = [k.id, ...(d.recentCats || []).filter((x) => x !== k.id)].slice(0, 6); }, true); onPick(k); };
  if (add) return <CategoryForm topOnly={topOnly} onClose={() => setAdd(false)} onSave={(k) => online(() => api('/categories', { method: 'POST', body: { id: k.id, name: k.name, parent_id: k.parentId || null } }), () => { update((d) => { const n = { ...k, log: [] }; logTo(n, 'নতুন ক্যাটাগরি তৈরি হলো'); d.categories.push(n); }); say(k.name + ' তৈরি হলো'); pick(k); })} />;
  const Row = ({ k, sub }) => {
    const ch = !topOnly && !k.parentId ? kids(k.id) : [];
    return (
      <>
        <button className="li" onClick={() => (ch.length && !q ? setOpen(open === k.id ? null : k.id) : pick(k))}>
          <Circle n={k.parentId ? 'tag' : 'box'} size={36} />
          <span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{sub ? catPath(db, k.id) : k.name}</span>{ch.length > 0 && !q && <span className="tiny muted">{bn(ch.length)}টি ভাগ</span>}</span>
          {ch.length > 0 && !q ? <Ic n="next" s={18} style={{ transform: open === k.id ? 'rotate(90deg)' : 'none' }} /> : null}
        </button>
        {open === k.id && !q && <div style={{ background: 'var(--bg)' }}>
          <button className="li" style={{ paddingLeft: 30 }} onClick={() => pick(k)}><span className="b small" style={{ color: 'var(--brand-t)' }}>শুধু “{k.name}”</span></button>
          {ch.map((c) => <button key={c.id} className="li" style={{ paddingLeft: 30 }} onClick={() => pick(c)}><Ic n="next" s={14} /><span>{c.name}</span></button>)}
        </div>}
      </>
    );
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ক্যাটাগরি খুঁজুন" aria-label="ক্যাটাগরি খুঁজুন" />
          <button className="btn btn-pri" style={{ width: 52, minHeight: 52, padding: 0 }} aria-label="মুখে বলুন" onClick={() => listen(setQ, say)}><Ic n="mic" /></button>
        </div>
        <div className="card list" style={{ maxHeight: '50vh', overflow: 'auto' }}>
          {allowAny && !q && <button className="li" onClick={() => onPick(null)}><Circle n="more" size={36} /><span className="b" style={{ flex: 1 }}>সব ক্যাটাগরি</span></button>}
          {!q && recent.length > 0 && <><div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সম্প্রতি</div>{recent.map((k) => <button key={'r' + k.id} className="li" onClick={() => pick(k)}><Circle n="history" size={36} /><span>{catPath(db, k.id)}</span></button>)}<div className="tiny muted b" style={{ padding: '8px 14px 2px' }}>সব ({bn(db.categories.length)})</div></>}
          {(found || tops).map((k) => <Row key={k.id} k={k} sub={!!found} />)}
          {found && !found.length && <div className="empty">পাওয়া যায়নি — নতুন তৈরি করুন</div>}
        </div>
        <button className="btn btn-sec btn-full" onClick={() => setAdd(true)}><Ic n="plus" />নতুন ক্যাটাগরি</button>
      </div>
    </Sheet>
  );
}
export function CategoryForm({ init, topOnly, onClose, onSave }) {
  const { db, say } = useApp();
  const [name, setName] = useState(init ? init.name : ''); const [parent, setParent] = useState(init ? init.parentId : null); const [pp, setPp] = useState(false);
  if (pp) return <CategoryPicker topOnly title="উপরের ক্যাটাগরি" onClose={() => setPp(false)} onPick={(k) => { setParent(k ? k.id : null); setPp(false); }} />;
  return (
    <Sheet title={init ? 'ক্যাটাগরি বদলান' : 'নতুন ক্যাটাগরি'} onClose={onClose}>
      <div className="stack">
        <label className="lbl">নাম<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="টাইপ-সি চার্জার" /></label>
        {!topOnly && <button className="card li" onClick={() => setPp(true)}><Circle n="box" size={36} /><span style={{ flex: 1 }}><span className="b" style={{ display: 'block' }}>{parent ? kById(db, parent).name : 'উপরের ক্যাটাগরি নেই'}</span><span className="tiny muted">ঐচ্ছিক — যেমন “চার্জার” এর ভেতরে</span></span><Ic n="next" s={18} /></button>}
        {parent && <button className="mini" onClick={() => setParent(null)}>উপরের ক্যাটাগরি সরান</button>}
        <button className="btn btn-pri btn-full" onClick={() => { if (!name.trim()) { say('নাম দিন'); return; } onSave({ id: init ? init.id : uid('k'), name: name.trim(), parentId: parent || null }); }}>রাখুন</button>
      </div>
    </Sheet>
  );
}

/* ---------- tags: many per product, suggestions from existing tags ---------- */
export function TagInput({ value, onChange }) {
  const { db } = useApp();
  const [t, setT] = useState('');
  const all = [...new Set(db.products.flatMap((p) => p.tags))];
  const sugg = t.trim() ? all.filter((x) => x.includes(t.trim()) && !value.includes(x)).slice(0, 6) : [];
  const add = (x) => { const v = (x || t).trim(); if (v && !value.includes(v)) onChange([...value, v]); setT(''); };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {value.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{value.map((x) => <span key={x} className="tag g" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, padding: '4px 6px 4px 10px' }}>{x}<button onClick={() => onChange(value.filter((y) => y !== x))} aria-label={x + ' সরান'} style={{ border: 0, background: 'none', color: 'inherit', padding: 0, display: 'flex' }}><Ic n="x" s={14} /></button></span>)}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="input" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="লোকাল নাম, যেমন: চাপা চার্জার" aria-label="ট্যাগ" />
        <button className="mini soft" style={{ height: 52 }} onClick={() => add()}>যোগ</button>
      </div>
      {sugg.length > 0 && <div className="chips">{sugg.map((x) => <button key={x} onClick={() => add(x)}>+ {x}</button>)}</div>}
    </div>
  );
}

/* ---------- warranty: chips + custom number with দিন / মাস / বছর ---------- */
const PRESETS = [null, { n: 7, u: 'd' }, { n: 15, u: 'd' }, { n: 1, u: 'm' }, { n: 3, u: 'm' }, { n: 6, u: 'm' }, { n: 1, u: 'y' }];
export const wText = (w) => (w && w.n ? bn(w.n) + ' ' + W_UNITS[w.u] : 'নেই');
export function WarrantyPicker({ value, onChange }) {
  const same = (a, b) => (!a && !b) || (a && b && a.n === b.n && a.u === b.u);
  const preset = PRESETS.some((p) => same(p, value));
  const [custom, setCustom] = useState(!preset);
  const w = value || { n: 0, u: 'm' };
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {PRESETS.map((p, i) => <button key={i} className={!custom && same(p, value) ? 'on' : ''} onClick={() => { setCustom(false); onChange(p); }}>{wText(p)}</button>)}
        <button className={custom ? 'on' : ''} onClick={() => { setCustom(true); if (!value) onChange({ n: 2, u: 'm' }); }}>অন্য</button>
      </div>
      {custom && <div className="row"><Stepper value={w.n} onChange={(n) => onChange({ ...w, n })} min={1} max={999} />
        <div className="seg" style={{ flex: 1 }}>{Object.entries(W_UNITS).map(([k, t]) => <button key={k} className={w.u === k ? 'on' : ''} onClick={() => onChange({ ...w, u: k })}>{t}</button>)}</div></div>}
    </div>
  );
}

/* ---------- EAN-13 barcode drawn as SVG ---------- */
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = L.map((c) => c.split('').map((b) => (b === '1' ? '0' : '1')).join(''));
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export function Barcode({ code, h = 40 }) {
  if (!/^\d{13}$/.test(code || '')) return null;
  const d = code.split('').map(Number); const par = PAR[d[0]];
  let bits = '101'; for (let i = 1; i <= 6; i += 1) bits += (par[i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010'; for (let i = 7; i <= 12; i += 1) bits += R[d[i]]; bits += '101';
  const W = bits.length + 18;
  return (
    <svg viewBox={'0 0 ' + W + ' ' + (h + 10)} width="100%" style={{ display: 'block', maxWidth: 220 }} aria-label={'বারকোড ' + code}>
      <rect width={W} height={h + 10} fill="#FFFFFF" />
      {bits.split('').map((b, i) => (b === '1' ? <rect key={i} x={9 + i} y={0} width={1} height={h} fill="#000000" /> : null))}
      <text x={W / 2} y={h + 9} fontSize="8" textAnchor="middle" fill="#000000" fontFamily="monospace">{code}</text>
    </svg>
  );
}

/* ---------- label printing (independent tool, only when barcode is on) ---------- */
export function LabelSheet({ items: init, onClose, title = 'লেবেল প্রিন্ট' }) {
  const { db } = useApp();
  const cfg = db.settings.barcode;
  const [items, setItems] = useState(init);
  const [w, h] = cfg.size.split('x').map(Number);
  const total = items.reduce((a, x) => a + x.qty, 0);
  const Label = ({ p, v }) => (
    <div className="label" style={{ width: w + 'mm', height: h + 'mm' }}>
      {cfg.showShop && <div className="lb-shop">{db.settings.shop}</div>}
      <div className="lb-name">{p.name}{v.name ? ' · ' + v.name : ''}</div>
      <Barcode code={v.barcode} h={28} />
      {cfg.showPrice && <div className="lb-price">{tk(p.min)}</div>}
    </div>
  );
  return (
    <Sheet title={title} onClose={onClose}>
      <style>{'@media print { @page { size: ' + w + 'mm ' + h + 'mm; margin: 0; } }'}</style>
      <div className="stack">
        <div className="card list">{items.map((x, i) => (
          <div key={x.v.id} className="row" style={{ padding: '10px 14px' }}>
            <span style={{ flex: 1, minWidth: 0 }}><b>{x.p.name}{x.v.name ? ' · ' + x.v.name : ''}</b><br /><span className="tiny muted">{x.v.barcode ? bn(x.v.barcode) : 'বারকোড নেই'}</span></span>
            <Stepper value={x.qty} onChange={(n) => setItems(items.map((y, j) => (j === i ? { ...y, qty: n } : y)))} />
          </div>))}</div>
        <div className="small muted">নমুনা ({bn(w)}×{bn(h)} মিমি)</div>
        <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--surface)', borderRadius: 12, padding: 12 }}>{items[0] && <Label p={items[0].p} v={items[0].v} />}</div>
        <button className="btn btn-pri btn-full" disabled={!total} onClick={() => window.print()}><Ic n="print" />{bn(total)}টি লেবেল প্রিন্ট</button>
      </div>
      <div className="print-area labels">{items.flatMap((x) => Array.from({ length: x.qty }, (_, k) => <Label key={x.v.id + k} p={x.p} v={x.v} />))}</div>
    </Sheet>
  );
}

/* ---------- scanner: phone camera where supported, USB/Bluetooth scanners type into the box ---------- */
export function ScanSheet({ onFound, onClose }) {
  const { db, say } = useApp();
  const vref = useRef(null); const [mode, setMode] = useState('starting'); const [code, setCode] = useState('');
  const found = (c) => { const r = byBarcode(db, c); if (r) onFound(r); else say('এই বারকোডে কোনো মাল নেই: ' + bn(c)); };
  useEffect(() => {
    let stream; let timer; let alive = true;
    const BD = typeof window !== 'undefined' && window.BarcodeDetector;
    if (!BD || !navigator.mediaDevices) { setMode('manual'); return undefined; }
    const det = new BD({ formats: ['ean_13', 'code_128'] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => {
      if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; vref.current.srcObject = s; vref.current.play(); setMode('camera');
      timer = setInterval(async () => { try { const r = await det.detect(vref.current); if (r[0]) { clearInterval(timer); found(r[0].rawValue); } } catch (e) { /* frame not ready */ } }, 350);
    }).catch(() => setMode('manual'));
    return () => { alive = false; clearInterval(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title="বারকোড স্ক্যান" onClose={onClose}>
      <div className="stack">
        <video ref={vref} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', display: mode === 'camera' ? 'block' : 'none' }} />
        {mode === 'manual' && <div className="small muted">এই ফোনে ক্যামেরা স্ক্যান চলছে না। USB/ব্লুটুথ স্ক্যানার দিয়ে স্ক্যান করুন বা নম্বর লিখুন।</div>}
        <input className="input" autoFocus inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && code.trim()) found(code.trim()); }} placeholder="বারকোড নম্বর" aria-label="বারকোড নম্বর" />
        <button className="btn btn-pri btn-full" disabled={!code.trim()} onClick={() => found(code.trim())}>খুঁজুন</button>
      </div>
    </Sheet>
  );
}

/* ---------- product + variant picking ---------- */
export function ProductPicker({ title, filter, onPick, onClose }) {
  const { db } = useApp();
  const [q, setQ] = useState('');
  const list = db.products.filter(filter).filter((p) => matchProduct(p, q));
  const [shown, ref, more] = usePaged('pp:' + title + q, list.length);
  return (
    <Sheet title={title} onClose={onClose}>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="নাম, লোকাল নাম বা SKU" aria-label="খুঁজুন" style={{ marginBottom: 10 }} />
      <div className="card list">
        {list.slice(0, shown).map((p) => <button key={p.id} className="li" onClick={() => onPick(p)}><span className="ph" style={{ width: 40, height: 40 }}><PIc p={p} s={22} /></span><span style={{ flex: 1, minWidth: 0 }}><span className="b" style={{ display: 'block' }}>{p.name}</span>{p.hasVar && <span className="tiny muted">{bn(p.variants.length)}টি ধরন</span>}</span><span className="small muted">স্টক {bn(p.stock)}</span></button>)}
        {!list.length && <div className="empty">পাওয়া যায়নি</div>}
      </div>
      <PageFoot shown={shown} total={list.length} sentinel={ref} more={more} />
    </Sheet>
  );
}
export function VariantPick({ p, onPick, onClose }) {
  return (
    <Sheet title={p.name + ' — কোনটি?'} onClose={onClose}>
      <div className="card list">{p.variants.map((v) => <button key={v.id} className="li" onClick={() => onPick(v)}><Circle n="tag" size={36} /><span className="b" style={{ flex: 1 }}>{v.name || 'সাধারণ'}</span><span className="small muted">স্টক {bn(v.stock)}</span></button>)}</div>
    </Sheet>
  );
}
export const vName = (p, vid) => { const v = vOf(p, vid); return p.name + (p.hasVar && v.name ? ' · ' + v.name : ''); };
