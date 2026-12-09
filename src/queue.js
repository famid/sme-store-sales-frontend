// ---------- upload queue (server mode): global rules 62, 71-73 ----------
// Every offline-capable save adds one item; items upload oldest first. A network error waits for the next try;
// a refusal moves the item (and every later item that uses what it made) to "আটকে আছে".
import React from 'react';
import { api, loginInfo, SERVER } from './api.js';
import { kv, uuid } from './data.js';

const QKEY = 'dokan-pos-queue';
// items: waiting, oldest first; stuck: refused (+ dependents); ids: phone id -> server id (records the server names)
let st = { items: [], stuck: [], ids: {} };
let loaded = false; let busy = false;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const save = () => kv.set(QKEY, st).catch(() => {});

export async function loadQueue() {
  if (loaded) return;
  try { const v = await kv.get(QKEY); if (v) st = { items: v.items || [], stuck: v.stuck || [], ids: v.ids || {} }; } catch (e) { /* empty queue */ }
  loaded = true; emit();
}

/**
 * Add one request. `makes` = record ids this item creates; `uses` = record ids it needs (a refused maker blocks it).
 * `label` = what the "আটকে আছে" list shows (e.g. "মেমো B-১০০৫ · ৳১,০০০").
 * `localId` = when the server gives the record its own id (e.g. a closing): the answer's id is kept for this phone id,
 * and later paths that contain the phone id get the server id. `idAt` = where that id is in the answer (default 'id').
 * `key` = called inside update(): a second call with the same key replaces the first (never two items for one save).
 * `lineIds` = a new sale's id: its server line ids are kept as "<saleId>#L<index>" (a delivery queued before the sale uploaded uses those).
 * Phone ids in a later item's path and body are swapped for the server's.
 */
export function enqueue({ method = 'POST', path, body, makes = [], uses = [], label = '', localId = null, idAt = 'id', key = null, lineIds = null }) {
  const info = loginInfo.get() || {};
  const item = { id: uuid(), key, method, path, body, makes, uses: uses.filter(Boolean), label, localId, idAt, lineIds,
    by: info.staff && info.staff.id, shopId: info.shop && info.shop.id, madeAt: new Date().toISOString() };
  const i = key ? st.items.findIndex((x) => x.key === key) : -1;
  if (i >= 0) st.items[i] = { ...item, id: st.items[i].id }; else st.items.push(item);
  save(); emit();
}

export const waitingCount = () => st.items.length;
export const isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

/** Upload what is waiting, oldest first. Returns true when the queue is empty afterwards. */
export async function upload() {
  if (busy || !SERVER) return false;
  if (!isOnline()) return st.items.length === 0;
  busy = true; emit();
  const shopId = (loginInfo.get() || {}).shop && loginInfo.get().shop.id;
  try {
    while (st.items.length) {
      const it = st.items[0];
      if (it.shopId && it.shopId !== shopId) break; // another shop's work waits for that shop's login
      const blocked = new Set(st.stuck.flatMap((x) => x.makes || []));
      if (it.uses.some((u) => blocked.has(u))) { refuse(it, 'আগের একটি কাজ আটকে আছে বলে এটাও আটকে গেল', true); continue; }
      try {
        const swap = (t) => Object.entries(st.ids).reduce((p, [a, b]) => p.split(a).join(b), t);
        const path = swap(it.path); const body = it.body === undefined ? undefined : JSON.parse(swap(JSON.stringify(it.body)));
        const answer = await api(path, { method: it.method, body, headers: { 'x-queue-id': it.id, 'x-queued-by': it.by || '', 'x-made-at': it.madeAt } });
        const sid = it.localId && (it.idAt || 'id').split('.').reduce((o, k) => (o ? o[k] : null), answer);
        if (sid) st.ids[it.localId] = sid;
        if (it.lineIds && answer && answer.lines) [...answer.lines].sort((a, b) => a.line_no - b.line_no).forEach((l, k) => { st.ids[it.lineIds + '#L' + k] = l.id; });
        st.items.shift(); save(); emit();
      } catch (e) {
        // offline / server trouble / session gone: try again later, keep the order
        if (e.offline || !e.status || e.status >= 500 || e.status === 401 || e.status === 429) break;
        refuse(it, e.message || 'সার্ভার নিলো না');
      }
    }
  } finally { busy = false; emit(); }
  return st.items.length === 0;
}
function refuse(it, reason, dependent = false) {
  st.items = st.items.filter((x) => x.id !== it.id);
  st.stuck.push({ ...it, reason, dependent, at: new Date().toISOString() });
  save(); emit();
}

/** React hook: { online, waiting, stuck, busy } for the sync badge. */
export function useQueue() {
  const [, force] = React.useState(0);
  React.useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f); window.addEventListener('online', f); window.addEventListener('offline', f);
    return () => { subs.delete(f); window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  return { online: isOnline(), waiting: st.items.length, stuck: st.stuck, busy };
}

/** Online-only actions (decision 18): true = blocked, the caller shows the message and saves nothing. */
export const NEED_NET = 'এই কাজে ইন্টারনেট লাগবে';
export const needNet = () => SERVER && !isOnline();
