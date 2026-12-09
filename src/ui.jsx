import React from 'react';
import { SERVER } from './api.js';
import { useQueue } from './queue.js';
import {
  IconChevronLeft, IconShoppingCart, IconPackage, IconHome, IconNotebook, IconLayoutGrid, IconMicrophone, IconCamera,
  IconSearch, IconCheck, IconAlertTriangle, IconWifiOff, IconCloudCheck, IconBolt, IconPrinter, IconBrandWhatsapp,
  IconBrandMessenger, IconShare, IconPlus, IconX, IconBackspace, IconLock, IconCoffee, IconBike, IconBuildingStore,
  IconBulb, IconUsers, IconDots, IconTool, IconArrowBackUp, IconClipboardList, IconAssembly, IconCash, IconChartBar,
  IconSettings, IconTruckDelivery, IconTag, IconPencil, IconPlug, IconUsb, IconCar, IconBatteryCharging, IconBattery3,
  IconDeviceMobile, IconCpu, IconBox, IconPackages, IconHeadphones, IconUser, IconFileInvoice, IconBuildingWarehouse,
  IconUsersGroup, IconReceipt, IconArrowDownLeft, IconArrowUpRight, IconHistory, IconPhone, IconChevronRight,
  IconCalculator, IconWallet, IconInfoCircle, IconId, IconMinus, IconTrash, IconLogout, IconRoute, IconFileSpreadsheet, IconUpload, IconWifi, IconSun, IconMoon,
} from '@tabler/icons-react';

const { useState, useEffect } = React;

export const AppCtx = React.createContext(null);
export const useApp = () => React.useContext(AppCtx);

// ---------- Bangla numbers & dates ----------
const BN = '০১২৩৪৫৬৭৮৯';
// Digits setting: বাংলা (default) or English. Everything shown goes through bn().
let DIGITS = 'bn';
export const setDigits = (d) => { DIGITS = d === 'en' ? 'en' : 'bn'; };
export const digitsMode = () => DIGITS;
// Document numbers as shown: device code + counter, e.g. A-১০১৮
let DEV = 'A';
export const setDevice = (c) => { DEV = c || 'A'; };
export const dn = (n) => (n == null || n === '' ? '' : typeof n === 'string' && n.includes('-') ? bn(n) : DEV + '-' + bn(n));
export const bn = (v) => (DIGITS === 'en' ? String(v).replace(/[০-৯]/g, (c) => BN.indexOf(c)) : String(v).replace(/[0-9]/g, (d) => BN[d]));
export const en = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
export const num = (s) => { const n = parseFloat(en(s).replace(/[^0-9.]/g, '')); return isNaN(n) ? 0 : n; };
export const grp = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 4 });
export const tk = (n) => (n < 0 ? '−৳' : '৳') + bn(grp(Math.abs(n)));
export const dm = (iso) => (iso ? bn(iso.slice(8, 10) + '/' + iso.slice(5, 7)) : '');
export const dmy = (iso) => (iso ? bn(iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4)) : '');
const WEEK = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const MONTH = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const BMONTH = ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'];
export function banglaDate(d = new Date()) {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  let y = day.getFullYear(); let start = new Date(y, 3, 14);
  if (day < start) { y -= 1; start = new Date(y, 3, 14); }
  let diff = Math.round((day - start) / 864e5);
  const gy = y + 1; const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const L = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, leap ? 30 : 29, 30];
  let m = 0; while (m < 11 && diff >= L[m]) { diff -= L[m]; m += 1; }
  return bn(diff + 1) + ' ' + BMONTH[m];
}
export const longDate = (d = new Date()) => WEEK[d.getDay()] + ', ' + bn(d.getDate()) + ' ' + MONTH[d.getMonth()];
export const nowTime = () => { const d = new Date(); const h = d.getHours() % 12 || 12; return bn(h + ':' + String(d.getMinutes()).padStart(2, '0')); };

// ---------- icons: one consistent set (Tabler, 1.75 stroke) ----------
const I = {
  back: IconChevronLeft, cart: IconShoppingCart, box: IconPackage, home: IconHome, book: IconNotebook, more: IconLayoutGrid,
  mic: IconMicrophone, cam: IconCamera, search: IconSearch, check: IconCheck, warn: IconAlertTriangle, wifiOff: IconWifiOff,
  cloud: IconCloudCheck, bolt: IconBolt, print: IconPrinter, wa: IconBrandWhatsapp, msg: IconBrandMessenger, share: IconShare,
  plus: IconPlus, minus: IconMinus, x: IconX, del: IconBackspace, lock: IconLock, tea: IconCoffee, ride: IconBike, shop: IconBuildingStore,
  bulb: IconBulb, people: IconUsers, dots: IconDots, wrench: IconTool, ret: IconArrowBackUp, clip: IconClipboardList,
  build: IconAssembly, cash: IconCash, chart: IconChartBar, gear: IconSettings, truck: IconTruckDelivery, tag: IconTag,
  edit: IconPencil, user: IconUser, grn: IconFileInvoice, supplier: IconBuildingWarehouse, buyers: IconUsersGroup,
  receipt: IconReceipt, in: IconArrowDownLeft, out: IconArrowUpRight, history: IconHistory, phone: IconPhone,
  next: IconChevronRight, logout: IconLogout, route: IconRoute, sheet: IconFileSpreadsheet, upload: IconUpload, wifi: IconWifi, wifioff: IconWifiOff, sun: IconSun, moon: IconMoon, device: IconDeviceMobile, calc: IconCalculator, wallet: IconWallet, info: IconInfoCircle, id: IconId, trash: IconTrash,
  p_charger: IconPlug, p_cable: IconUsb, p_car: IconCar, p_power: IconBatteryCharging, p_battery: IconBattery3,
  p_display: IconDeviceMobile, p_chip: IconCpu, p_body: IconBox, p_pack: IconPackages, p_ear: IconHeadphones,
};
export const ICON_FOR_CAT = { 'চার্জার': 'p_charger', 'ক্যাবল': 'p_cable', 'ব্যাটারি': 'p_battery', 'ডিসপ্লে': 'p_display', 'পাওয়ার ব্যাংক': 'p_power', 'নিজস্ব': 'p_charger', 'যন্ত্রাংশ': 'p_chip' };
export const Ic = ({ n, s = 22, w = 1.75, style }) => { const C = I[n] || IconPackage; return <C size={s} stroke={w} style={style} aria-hidden="true" />; };
// a product's photo when it has one, else its icon (fills the .ph box)
export const PIc = ({ p, s = 22, w }) => (p && p.photo ? <img src={p.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : <Ic n={p && p.icon} s={s} w={w} />);
export const Circle = ({ n, size = 44, tone = 'brand' }) => <span className={'circ ' + tone} style={{ width: size, height: size }}><Ic n={n} s={Math.round(size * 0.5)} /></span>;

// ---------- layout pieces ----------
// Server mode: the real queue (global rule 73). Same badge and style as the demo toggle below.
function ServerSyncBadge() {
  const { say } = useApp();
  const { online, waiting, stuck, busy } = useQueue();
  const [open, setOpen] = React.useState(false);
  const ok = !stuck.length && !waiting;
  const text = stuck.length ? 'আটকে আছে ' + bn(stuck.length) : !online ? 'অফলাইন · ' + bn(waiting) + 'টি জমা' : waiting ? bn(waiting) + 'টি উঠছে…' : 'সব উঠে গেছে';
  const tap = () => {
    if (stuck.length) { setOpen(true); return; }
    say(!online ? 'নেট এলে নিজে থেকে উঠে যাবে' : waiting ? (busy ? 'উঠছে…' : 'একটু পরে নিজে থেকে উঠবে') : 'সব উঠে গেছে');
  };
  const main = stuck.filter((x) => !x.dependent); const deps = stuck.filter((x) => x.dependent);
  return (
    <>
      <button className={'sync' + (ok && online ? ' ok' : '')} onClick={tap} aria-label={'সার্ভারে ওঠা: ' + text}>
        <Ic n={stuck.length ? 'warn' : online ? 'cloud' : 'wifiOff'} s={15} />{text}
      </button>
      {open && <Sheet title="আটকে আছে" onClose={() => setOpen(false)}>
        <div className="card list">
          {main.map((x) => (
            <div key={x.id} className="li" style={{ display: 'block' }}>
              <div className="small b">{x.label || x.path}</div>
              <div className="tiny" style={{ color: 'var(--warn-t)', marginTop: 2 }}>{x.reason}</div>
              {deps.some((d) => (d.uses || []).some((u) => (x.makes || []).includes(u))) && <div className="tiny muted" style={{ marginTop: 2 }}>+ {bn(deps.filter((d) => (d.uses || []).some((u) => (x.makes || []).includes(u))).length)}টি এর উপর নির্ভর করে আটকে আছে</div>}
            </div>
          ))}
          {!main.length && deps.map((x) => <div key={x.id} className="li" style={{ display: 'block' }}><div className="small b">{x.label || x.path}</div><div className="tiny" style={{ color: 'var(--warn-t)', marginTop: 2 }}>{x.reason}</div></div>)}
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>মালিককে দেখান। বাকি সব উঠতে থাকবে।</div>
      </Sheet>}
    </>
  );
}

export function SyncBadge() {
  if (SERVER) return <ServerSyncBadge />;
  return <DemoSyncBadge />;
}
function DemoSyncBadge() {
  const { db, update, say } = useApp();
  const { online, pending } = db.settings;
  const toggle = () => {
    update((d) => { d.settings.online = !d.settings.online; if (d.settings.online) d.settings.pending = 0; }, true);
    say(online ? 'নেট বন্ধ — সব কিছু ফোনে জমা থাকবে' : 'নেট পেয়েছি — ' + bn(pending) + 'টি তথ্য উঠে গেল');
  };
  return (
    <button className={'sync' + (online ? ' ok' : '')} onClick={toggle} aria-label="নেট অবস্থা বদলান">
      <Ic n={online ? 'cloud' : 'wifiOff'} s={15} />
      {online ? 'সব উঠে গেছে' : 'অফলাইন · ' + bn(pending) + 'টি জমা'}
    </button>
  );
}

export function Header({ title, sub, right, noBack }) {
  const { back, depth } = useApp();
  const showBack = !noBack || depth > 1;
  return (
    <header className="hdr">
      <div className="hdr-row">
        {showBack && <button className="iconbtn" onClick={back} aria-label="ফিরে যান"><Ic n="back" s={26} w={2} /></button>}
        <div style={{ flex: 1, minWidth: 0, paddingLeft: showBack ? 0 : 6 }}>
          <div className="h-title">{title}</div>
          {sub && <div className="h-sub">{sub}</div>}
        </div>
        {right}
      </div>
    </header>
  );
}

// Open sheets register here so the phone's back button closes the top one first.
export const sheetClosers = [];
export function Sheet({ title, onClose, children }) {
  const closeRef = React.useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const fn = () => closeRef.current();
    sheetClosers.push(fn);
    return () => { const i = sheetClosers.lastIndexOf(fn); if (i >= 0) sheetClosers.splice(i, 1); };
  }, []);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="ov" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sheet-h"><div className="sheet-t">{title}</div><button className="iconbtn" onClick={onClose} aria-label="বন্ধ করুন"><Ic n="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

// Calculator-style keypad. `decimal` adds a "." key for prices like ৳২.৫০.
export function Keypad({ title, value, onDone, onClose, prefix = '৳', hint, decimal = true, places = 2 }) {
  const [v, setV] = useState(value ? String(value) : '');
  const [typed, setTyped] = useState(false); // first key replaces the old value, like a calculator
  const press = (k) => {
    let x = typed ? v : (k === 'del' ? v : '');
    if (k === 'del') x = x.slice(0, -1);
    else if (k === '.') x = x.includes('.') ? x : (x || '0') + '.';
    else if (!(x.includes('.') && x.split('.')[1].length >= places)) x = (x + k).replace(/^0+(?=\d)/, '').slice(0, 10);
    setTyped(true); setV(x);
  };
  const shown = v ? (v.endsWith('.') ? bn(grp(Number(v.slice(0, -1)))) + '.' : v.includes('.') ? bn(grp(Number(v.split('.')[0]))) + '.' + bn(v.split('.')[1]) : bn(grp(Number(v)))) : '০';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? '.' : '00', '0', 'del'];
  return (
    <Sheet title={title} onClose={onClose}>
      {hint && <div className="small muted" style={{ marginBottom: 4 }}>{hint}</div>}
      <div className="kp-val">{prefix}{shown}</div>
      <div className="keys">
        {keys.map((k) => (
          <button key={k} className={k === 'del' || k === '.' || k === '00' ? 'fn' : ''} onClick={() => press(k)} aria-label={k === 'del' ? 'মুছুন' : k === '.' ? 'দশমিক' : bn(k)}>
            {k === 'del' ? <Ic n="del" s={28} /> : k === '.' ? '.' : bn(k)}
          </button>
        ))}
      </div>
      <button className="btn btn-pri btn-full" style={{ marginTop: 12 }} onClick={() => onDone(Number(v || 0))}>ঠিক আছে</button>
    </Sheet>
  );
}

export function AmountField({ label, value, onChange, title, warn, prefix = '৳', hint, decimal = true, compact, places = 2 }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lbl">
      {label && <span>{label}</span>}
      <button className={'amt' + (warn ? ' warnamt' : '') + (compact ? ' compact' : '')} onClick={() => setOpen(true)}>{prefix}{bn(grp(value || 0))}</button>
      {open && <Keypad title={title || label} hint={hint} value={value} prefix={prefix} decimal={decimal} places={places} onClose={() => setOpen(false)} onDone={(n) => { onChange(n); setOpen(false); }} />}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99999 }) {
  return (
    <span className="step">
      <button onClick={() => onChange(Math.max(min, value - 1))} aria-label="কমান"><Ic n="minus" s={18} w={2.2} /></button>
      <b>{bn(value)}</b>
      <button className="pl" onClick={() => onChange(Math.min(max, value + 1))} aria-label="বাড়ান"><Ic n="plus" s={18} w={2.2} /></button>
    </span>
  );
}

// ---------- voice ----------
export function listen(onText, onFail) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) { onFail('এই ফোনে ভয়েস চলছে না — লিখে দিন'); return; }
  try {
    const r = new SR(); r.lang = 'bn-BD'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => onText(e.results[0][0].transcript);
    r.onerror = () => onFail('শোনা গেল না — নেট লাগবে, অথবা লিখে দিন');
    r.start();
  } catch (e) { onFail('ভয়েস চালু হলো না'); }
}

// ---------- sharing ----------
export function openWhatsApp(text, phone) {
  const p = phone ? '88' + en(phone).replace(/\D/g, '') : '';
  window.open('https://wa.me/' + p + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
export async function shareText(text, say) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text); say('কপি হয়েছে — মেসেঞ্জারে পেস্ট করুন');
  } catch (e) { /* user cancelled */ }
}
