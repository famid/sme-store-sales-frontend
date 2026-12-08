// ---------- server API ----------
// VITE_API_URL in .env (e.g. http://localhost:3000/api/v1). Empty = demo mode: no server calls.
// Every server answer is { success, message, data, meta, error: { code, details } }.
const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};
export const API_URL = String(ENV.VITE_API_URL || '').replace(/\/+$/, '');
export const SERVER = !!API_URL;

const TKEY = 'dokan-pos-tokens';
const DKEY = 'dokan-pos-device-keys'; // shop_id -> secret device key (auth.md rule 19)
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };

export const tokens = {
  get: () => read(TKEY, null),
  set: (t) => write(TKEY, t ? { access_token: t.access_token, refresh_token: t.refresh_token } : null),
};
export const deviceKeys = {
  get: (shopId) => read(DKEY, {})[shopId] || null,
  set: (shopId, key) => { const all = read(DKEY, {}); all[shopId] = key; write(DKEY, all); },
};

/** Error with a Bangla message for the screen, plus the server code / details. */
export class ApiError extends Error {
  constructor(message, { status = 0, code = null, details = null, offline = false } = {}) {
    super(message); this.status = status; this.code = code; this.details = details; this.offline = offline;
  }
}

const OFFLINE = 'ইন্টারনেট নেই — নেট এলে আবার চেষ্টা করুন';
const FAILED = 'সার্ভারে সমস্যা — একটু পরে আবার চেষ্টা করুন';

// Called when the session can no longer be refreshed (App logs out to the PIN screen).
let onExpired = null;
export const setOnExpired = (fn) => { onExpired = fn; };

async function raw(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const h = { Accept: 'application/json', ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const t = tokens.get();
  if (auth && t) h.Authorization = 'Bearer ' + t.access_token;
  let res;
  try {
    res = await fetch(API_URL + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(OFFLINE, { offline: true });
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* empty or not JSON */ }
  return { res, json };
}

// One refresh at a time: parallel calls that hit 401 wait for the same refresh.
let refreshing = null;
function refresh() {
  if (!refreshing) {
    refreshing = (async () => {
      const t = tokens.get();
      if (!t) return false;
      const { res, json } = await raw('/auth/staff/refresh', { method: 'POST', body: { refresh_token: t.refresh_token }, auth: false });
      if (res.ok && json && json.data) { tokens.set(json.data); return true; }
      if (res.status === 401 || res.status === 403) { tokens.set(null); if (onExpired) onExpired(); }
      return false;
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

/** Call the server; returns `data` (or { data, meta } with { full: true }). Throws ApiError. */
export async function api(path, opts = {}) {
  let { res, json } = await raw(path, opts);
  if (res.status === 401 && opts.auth !== false && tokens.get()) {
    if (await refresh()) ({ res, json } = await raw(path, opts));
  }
  if (res.ok && json && json.success !== false) return opts.full ? { data: json.data, meta: json.meta } : json.data;
  const err = (json && json.error) || {};
  throw new ApiError((json && json.message) || FAILED, { status: res.status, code: err.code || null, details: err.details || null });
}

// ---------- login session (server mode) ----------
// What the login answered (staff, shop, role, permissions, features, must_change_pin, device) — no tokens.
const LKEY = 'dokan-pos-login';
export const loginInfo = {
  get: () => read(LKEY, null),
  set: (v) => write(LKEY, v),
};

/**
 * POST /auth/staff/login. Returns { choose: [{ shop_id, name }] } when the phone is in several shops
 * (call again with shopId), else the login info (tokens and device key saved here).
 */
export async function serverLogin(phone, pin, shopId) {
  const keys = read(DKEY, {});
  const ids = Object.keys(keys);
  const body = { phone, pin };
  if (shopId) {
    body.shop_id = shopId;
    if (keys[shopId]) body.device_key = keys[shopId];
  } else if (ids.length) {
    body.device_keys = keys; // auth.md rule 19: every key; the server picks the matched shop's
  }
  let r;
  try {
    r = await api('/auth/staff/login', { method: 'POST', body, auth: false });
  } catch (e) {
    // Until the server accepts `device_keys`: send the key only when the phone holds one shop's key.
    if (e.status !== 400 || !body.device_keys) throw e;
    delete body.device_keys;
    if (ids.length === 1) body.device_key = keys[ids[0]];
    r = await api('/auth/staff/login', { method: 'POST', body, auth: false });
  }
  if (r.choose) return r;
  const { access_token, refresh_token, ...info } = r;
  tokens.set({ access_token, refresh_token });
  if (info.device && info.device.key) {
    deviceKeys.set(info.shop.id, info.device.key);
    info.device = { ...info.device }; delete info.device.key; // the secret key is kept only in DKEY
  }
  loginInfo.set(info);
  write(SKEY_LAST, info.shop.name);
  return info;
}
// Shop name shown on the PIN screen after logout (the app name before the first login).
const SKEY_LAST = 'dokan-pos-last-shop';
export const lastShopName = () => read(SKEY_LAST, null);

/** POST /auth/staff/change-pin (only while must_change_pin). Returns the updated login info. */
export async function changePin(newPin) {
  const pair = await api('/auth/staff/change-pin', { method: 'POST', body: { new_pin: newPin } });
  tokens.set(pair);
  const info = { ...loginInfo.get(), must_change_pin: false };
  loginInfo.set(info);
  return info;
}

/** Logout never fails: the server call is best effort (offline is fine), local tokens always go. */
export async function serverLogout() {
  try { if (tokens.get()) await api('/auth/staff/logout', { method: 'POST' }); } catch (e) { /* offline or expired */ }
  tokens.set(null); loginInfo.set(null);
}
