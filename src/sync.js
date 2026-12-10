// ---------- server sync: download (GET /sync/changes) + converter to the app's `db` shape ----------
// Global rules 70: raw rows by table; `next` until `more` is false; keep the marker only at the end.
import { api, loginInfo } from './api.js';
import { kv, ALL_PERMS, isoOf, addPeriod, r2, customerDue, supplierDue, dayCash } from './data.js';

const MKEY = 'dokan-pos-server';
const fresh = (shopId) => ({ shopId, marker: null, next: null, tables: {}, balances: { customers: {}, suppliers: {}, drawer: null } });

// Product photos are not in the download (has_photo only): fetch each new / changed one once and keep it in the mirror.
async function photos(m) {
  m.photos = m.photos || {};
  const rows = Object.values(m.tables.products || {});
  let got = false;
  for (const p of rows) {
    const have = m.photos[p.id];
    if (!p.has_photo || p.deleted_at) { if (have) { delete m.photos[p.id]; got = true; } continue; }
    if (have && have.v === p.updated_at) continue;
    try { const r = await api('/products/' + p.id + '/photo'); m.photos[p.id] = { v: p.updated_at, data: r.photo_base64 || r.photo_url || null }; got = true; } catch (e) { /* next download tries again */ }
  }
  if (got) await kv.set(MKEY, m);
}

/** Download all changes since the last marker into the mirror (kv `dokan-pos-server`). Returns the mirror. */
export async function pull() {
  const info = loginInfo.get();
  const shopId = info && info.shop && info.shop.id;
  let m = await kv.get(MKEY);
  if (!m || m.shopId !== shopId) m = fresh(shopId);
  for (;;) {
    const usedNext = !!m.next;
    const q = m.next ? '?next=' + encodeURIComponent(m.next) : m.marker ? '?since=' + encodeURIComponent(m.marker) : '';
    let page;
    try {
      page = await api('/sync/changes' + q);
    } catch (e) {
      // The server refused `next` / `since` (old or broken): start over with a full download.
      if (e.code === 'VALIDATION_ERROR' && q) { m = fresh(shopId); continue; }
      throw e;
    }
    if (page.full && !usedNext) m = fresh(shopId); // full = replace everything (first page only)
    Object.entries(page.tables || {}).forEach(([t, rows]) => {
      const tb = (m.tables[t] = m.tables[t] || {});
      rows.forEach((r) => { tb[r.id] = r; }); // deleted rows too: toDb leaves them out
    });
    if (page.balances) {
      page.balances.customers.forEach((x) => { m.balances.customers[x.id] = x.due_amount; });
      page.balances.suppliers.forEach((x) => { m.balances.suppliers[x.id] = x.due_amount; });
      m.balances.drawer = page.balances.drawer;
    }
    m.next = page.more ? page.next : null;
    if (!page.more) { m.marker = page.marker; if (page.shop) m.shopName = page.shop.name; } // shop name: last page only
    await kv.set(MKEY, m); // after every page: a failure resumes from `next`
    if (!page.more) { await photos(m); return m; }
  }
}

const num = (x) => Number(x) || 0;
const BN = '০১২৩৪৫৬৭৮৯';
const p2 = (n) => String(n).padStart(2, '0');
const day = (x) => (x ? String(x).slice(0, 10) : ''); // business_date is a date (midnight UTC)
const at = (x) => { if (!x) return ''; const d = new Date(x); return isoOf(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const localDay = (x) => (x ? isoOf(new Date(x)) : '');
// shown like nowTime(): 12-hour, Bangla digits (bn() converts back for the English setting)
const clock = (x) => { const d = new Date(x); return ((d.getHours() % 12 || 12) + ':' + p2(d.getMinutes())).replace(/[0-9]/g, (c) => BN[c]); };
const byCreated = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''));
const FLOOR = { memo: 1000, grn: 200 }; // server numbering starts after these

/** Build the `seed()` shape from the mirror. Part 3 (orders, trips, returns, GRNs, …) still empty. */
export function toDb(m, info, prevDb) {
  const live = (t) => Object.values(m.tables[t] || {}).filter((r) => !r.deleted_at).sort(byCreated);
  const group = (t, key) => live(t).reduce((a, r) => { (a[r[key]] = a[r[key]] || []).push(r); return a; }, {});
  const due = (side, id) => num(m.balances[side][id]);

  // roles: the owner role id becomes 'owner' (decision 6)
  const roleRows = live('roles');
  const ownerIds = new Set(roleRows.filter((r) => r.is_owner).map((r) => r.id));
  if (info.role && info.role.is_owner) ownerIds.add(info.role.id);
  const roleId = (id) => (ownerIds.has(id) ? 'owner' : id);
  const roles = roleRows.map((r) => (r.is_owner
    ? { id: 'owner', name: r.name, locked: true, perms: ALL_PERMS }
    : { id: r.id, name: r.name, perms: r.permissions || [] }));
  if (!roles.some((r) => r.id === 'owner')) roles.unshift({ id: 'owner', name: 'মালিক', locked: true, perms: ALL_PERMS });

  const staff = live('staff_members').map((s) => ({ id: s.id, name: s.name, phone: s.phone || '', pin: '', role: roleId(s.role_id), active: !!s.active, overrides: s.permission_overrides || {} }));
  const ownerStaff = new Set(staff.filter((s) => s.role === 'owner').map((s) => s.id));

  const payAccounts = live('payment_accounts').filter((a) => a.active).map((a) => ({
    id: a.id, type: a.type, holder: ownerStaff.has(a.holder_staff_id) ? 'owner' : a.holder_staff_id, name: a.name, number: a.number, charge: a.charge_percent == null ? null : num(a.charge_percent),
  }));

  // counters: max(last_numbers + 1, local counter) (decision 7); the local one only from this shop's db
  const last = (info.device && info.device.last_numbers) || {};
  const same = !!(prevDb && prevDb.settings && prevDb.settings.shopId === info.shop.id);
  const prev = same ? prevDb.settings : {};
  // also this device's numbers the server already used after login (e.g. SKUs an online Excel import made)
  const dev = (info.device && info.device.code) || 'A';
  const SEEN = { memo: ['sales', 'number'], order: ['orders', 'number'], grn: ['grns', 'number'], supret: ['supplier_returns', 'number'], sku: ['product_variants', 'sku'] };
  const seen = (k) => { const [t, f] = SEEN[k] || []; return Math.max(0, ...Object.values((t && m.tables[t]) || {}).map((r) => String(r[f] || ''))
    .filter((x) => x.startsWith(dev + '-')).map((x) => parseInt(x.slice(dev.length + 1), 10)).filter(Number.isFinite)); };
  const nextNo = (k, local) => Math.max(Math.max(num(last[k]), seen(k), FLOOR[k] || 0) + 1, num(prev[local]));
  const lastNo = (k, local) => Math.max(num(last[k]), seen(k), num(prev[local])); // sku / barcode / job keep the last used

  const s = live('shop_settings')[0] || {};
  const bl = s.barcode_label || {};
  const settings = {
    shop: m.shopName || info.shop.name, shopId: info.shop.id, address: s.address || '', phone: s.phone || '', device: (info.device && info.device.code) || 'A',
    costing: s.costing || 'avg', rounding: s.rounding || 'off', openingCash: num(s.opening_cash_amount), digits: s.digits || 'bn',
    online: false, pending: 0, printer: String(s.printer_width || 58), trxRequired: s.trx_required !== false,
    memoNo: nextNo('memo', 'memoNo'), orderNo: nextNo('order', 'orderNo'), grnNo: nextNo('grn', 'grnNo'), supRetNo: nextNo('supret', 'supRetNo'),
    skuNo: lastNo('sku', 'skuNo'), bcNo: lastNo('barcode', 'bcNo'), jobNo: lastNo('job', 'jobNo'),
    payAccounts, ownerRoleId: [...ownerIds][0] || null,
    barcode: { on: !!bl.on, size: bl.size || '38x25', showPrice: bl.show_price !== false, showShop: bl.show_shop !== false, afterGrn: bl.after_grn !== false },
  };

  // products: stock from buckets, cost from product_costs (0 without `cost`, decision 8)
  const vars = group('product_variants', 'product_id');
  const stock = group('stock_balances', 'product_id');
  const costs = group('product_costs', 'product_id');
  const fifo = group('fifo_batches', 'product_id');
  const owed = group('cost_owed', 'product_id');
  const recipe = group('product_recipe', 'product_id');
  const products = live('products').map((p) => {
    const c = (costs[p.id] || [])[0];
    let variants = (vars[p.id] || []).map((v) => ({ id: v.id, name: v.name || '', sku: v.sku || '', barcode: v.barcode || '', stock: 0 }));
    if (!variants.length) variants = [{ id: p.id, name: '', sku: '', barcode: '', stock: 0 }];
    const x = {
      id: p.id, name: p.name, catId: p.category_id || null, type: p.type,
      cost: c ? num(c.wac) : 0, lastCost: c ? num(c.last_cost) : 0, ws: num(p.ws_price), min: num(p.min_price),
      stock: 0, lowAt: p.low_at ?? 0, warranty: p.warranty_n ? { n: p.warranty_n, u: p.warranty_unit || 'm' } : null,
      icon: 'box', photo: (m.photos && m.photos[p.id] && m.photos[p.id].data) || null, damaged: 0, repaired: 0, serial: !!p.serial_required, tags: p.tags || [],
      bom: (recipe[p.id] || []).map((r) => ({ pid: r.part_id, qty: num(r.qty) })),
      hasVar: variants.length > 1 || variants.some((v) => v.name), variants,
      batches: (fifo[p.id] || []).filter((b) => num(b.qty_left) > 0).map((b) => ({ qty: num(b.qty_left), cost: num(b.unit_cost) })),
      owed: (owed[p.id] || []).filter((o) => num(o.qty_left) > 0).map((o) => ({ qty: num(o.qty_left), est: num(o.est_cost), estFifo: num(o.est_cost_fifo), no: null, idx: null, line: o.sale_line_id })),
    };
    (stock[p.id] || []).forEach((b) => {
      const q = num(b.qty);
      if (b.bucket === 'good') { x.stock += q; const v = variants.find((y) => y.id === b.variant_id) || variants[0]; v.stock += q; }
      else if (b.bucket === 'damaged') { x.damaged += q; if (q > 0) (x.damagedVar = x.damagedVar || {})[b.variant_id] = q; }
      else if (b.bucket === 'repaired') x.repaired += q;
      // transit / maker / repair: the app counts these from moves (part 1e)
    });
    return x;
  });

  // ----- part 2: sales, payments, stock moves, price changes -----
  const allStaff = Object.values(m.tables.staff_members || {});
  const nameOf = (id) => { const x = allStaff.find((y) => y.id === id); return x ? x.name : ''; };
  const custKind = Object.fromEntries(live('customers').map((c) => [c.id, c.kind]));
  const saleRows = live('sales');
  const noOf = Object.fromEntries(saleRows.map((x) => [x.id, x.number])); // memo number kept whole (decision 10)
  const lines = group('sale_lines', 'sale_id');
  const lineAt = {}; // sale_line_id -> { no, idx } for owed costs
  const pay = (x) => {
    const acc = x.account_id || 'cash';
    const o = { id: x.id, acc, amount: num(x.amount), trx: x.trx_id || '', sent: x.sent_amount == null ? null : num(x.sent_amount),
      verified: acc === 'cash' || !!x.verified_at, by: nameOf(x.created_by), at: at(x.created_at) };
    if (x.rejected) o.rejected = { ...x.rejected, by: nameOf(x.rejected.by) || x.rejected.by };
    if (x.held_by_staff_id) o.held = { byId: x.held_by_staff_id, by: nameOf(x.held_by_staff_id) };
    if (x.trip_id) o.tripId = x.trip_id;
    return o;
  };
  // paid while billing stays in the memo; money collected later (trip) and refunds are their own lines with memoNo (decision 12)
  const salePays = {}; const payments = [];
  live('payments').forEach((x) => {
    if (x.sale_id && !x.refund && !x.trip_id && noOf[x.sale_id]) { (salePays[x.sale_id] = salePays[x.sale_id] || []).push(pay(x)); return; }
    const { by, ...o } = pay(x);
    payments.push({ ...o, date: day(x.business_date), customerId: x.customer_id || null, staff: by,
      ...(x.sale_id ? { memoNo: noOf[x.sale_id] || null } : {}), ...(x.refund ? { refund: true } : {}) });
  });
  const sales = saleRows.map((x) => {
    const date = day(x.business_date); const person = custKind[x.customer_id] === 'person' || !x.customer_id;
    const items = (lines[x.id] || []).sort((a, b) => a.line_no - b.line_no).map((l, idx) => {
      lineAt[l.id] = { no: x.number, idx };
      const warranty = l.warranty_n ? { n: l.warranty_n, u: l.warranty_unit || 'm' } : null;
      return { lineId: l.id, pid: l.product_id || null, vid: l.variant_id || null, name: l.name, variant: l.quick ? null : 'new', qty: num(l.qty), price: num(l.price),
        cost: num(l.cost_avg), costFifo: num(l.cost_fifo), min: num(l.floor_price), quick: !!l.quick, matched: !l.quick || !!l.product_id, reviewed: x.kind === 'replace' || !!x.order_id, // as demo: replacement and order memos need no review
        warranty, warrantyUntil: person && warranty ? addPeriod(date, warranty) : null };
    });
    const pays = salePays[x.id] || [];
    const total = num(x.total);
    const paid = r2(pays.filter((y) => !(y.rejected && y.rejected.mode === 'revert')).reduce((a, y) => a + y.amount, 0));
    return {
      id: x.id, no: x.number, date, time: clock(x.created_at), customerId: x.customer_id || null, staff: nameOf(x.staff_id), staffId: x.staff_id,
      items, subtotal: num(x.subtotal), roundAdj: num(x.round_adj), total, paid, due: r2(total - paid), pays,
      kind: x.kind, refNo: null, orderId: x.order_id || null, note: x.note || '', reissueOf: noOf[x.reissue_of_sale_id] || null, history: [],
      overLimit: x.over_limit ? { limit: num(x.over_limit.limit), over: num(x.over_limit.over), ok: false } : null, // ok only after a review (part 3 F)
      delivery: x.delivery ? { status: 'pending', tripId: null, got: [], log: [] } : null, // real status from trips (part 3)
      ...(x.cancelled_at ? { cancelled: { date: localDay(x.cancelled_at), by: nameOf(x.cancelled_by), reason: x.cancelled_reason || '', newNo: noOf[x.replaced_by_sale_id] || null } } : {}),
    };
  });
  // owed costs point at their sale line
  products.forEach((p) => p.owed.forEach((o) => { const l = lineAt[o.line]; if (l) { o.no = l.no; o.idx = l.idx; } }));

  const moves = live('stock_moves').map((x) => ({ id: x.id, date: day(x.business_date), pid: x.product_id, vid: x.variant_id, type: x.type,
    qty: num(x.qty), bucket: x.bucket, ref: x.ref_text || '', cost: num(x.unit_cost), by: nameOf(x.created_by), at: at(x.created_at) }));
  // bucket stock older than 90 days: one "আগের হিসাব" move per bucket (decision 11)
  const sum = {};
  moves.forEach((x) => { const k = x.pid + '|' + x.vid + '|' + x.bucket; sum[k] = (sum[k] || 0) + x.qty; });
  const first = moves.reduce((a, x) => (!a || x.date < a ? x.date : a), '');
  const carryDate = first ? isoOf(new Date(new Date(first + 'T00:00:00').getTime() - 86400000)) : isoOf(new Date());
  const carry = [];
  live('stock_balances').forEach((b) => {
    const k = b.product_id + '|' + b.variant_id + '|' + b.bucket; const q = r2(num(b.qty) - (sum[k] || 0));
    if (q) carry.push({ id: 'carry-' + b.id, date: carryDate, pid: b.product_id, vid: b.variant_id, type: 'carry', qty: q, bucket: b.bucket, ref: '', cost: 0, by: '', at: '' });
  });

  const priceLog = live('price_changes').map((x) => ({ date: localDay(x.created_at), pid: x.product_id, field: x.field, from: num(x.from_price), to: num(x.to_price), by: nameOf(x.created_by), logged: true }));

  // ----- part 3 A: orders, trips, delivery, returns -----
  const saleById = Object.fromEntries(sales.map((x) => [x.id, x]));
  const lineIds = {}; // sale id -> its line ids in line order
  saleRows.forEach((x) => { lineIds[x.id] = (lines[x.id] || []).map((l) => l.id); });
  const pName = Object.fromEntries(Object.values(m.tables.products || {}).map((p) => [p.id, p.name]));

  const orderLines = group('order_lines', 'order_id');
  const orders = live('orders').map((o) => {
    const staffName = nameOf(o.staff_id);
    const log = [{ t: localDay(o.created_at), text: 'অর্ডার নিলেন ' + staffName }];
    if (o.change_note) log.push({ t: day(o.business_date), text: o.change_note });
    return {
      id: o.id, no: o.number, date: day(o.business_date), customerId: o.customer_id || null, staff: staffName, status: o.status, note: o.note || '',
      items: (orderLines[o.id] || []).sort((a, b) => a.line_no - b.line_no).map((l) => ({ pid: l.product_id, vid: l.variant_id, qty: num(l.qty), price: num(l.price) })),
      log, billNo: noOf[o.sale_id] || null, billNote: o.bill_note || '',
    };
  });

  const tripRows = live('trips');
  const trips = tripRows.map((t) => ({
    id: t.id, no: t.number, date: day(t.business_date), personId: t.person_staff_id, person: nameOf(t.person_staff_id), by: nameOf(t.created_by), at: at(t.created_at),
    memoNos: [], status: t.status, pickups: [], notes: [],
    ...(t.status === 'closed' ? { closedAt: at(t.closed_at), closedBy: nameOf(t.closed_by) } : {}),
  }));
  const tripById = Object.fromEntries(trips.map((t) => [t.id, t]));
  const onTrip = {}; // sale id -> open trip id it is on now
  live('trip_memos').forEach((tm) => {
    const t = tripById[tm.trip_id]; const no = noOf[tm.sale_id]; if (!t || !no) return;
    t.memoNos.push(no); // shop-closed memos stay on the list (the trip summary finds them by note)
    if (!tm.left_at && t.status === 'open') onTrip[tm.sale_id] = t.id;
  });
  live('trip_pickups').forEach((k) => {
    const t = tripById[k.trip_id]; if (!t) return;
    t.pickups.push({ customerId: k.customer_id, pid: k.product_id, vid: k.variant_id, qty: num(k.qty), reason: k.reason || '', note: k.note || '', by: nameOf(k.created_by), at: at(k.created_at), done: false });
  });

  // delivery status: the latest result wins (delivery.md rule 5-9)
  const results = group('delivery_results', 'sale_id');
  sales.forEach((sl) => {
    if (!sl.delivery) return;
    const rs = results[sl.id] || [];
    rs.forEach((r) => {
      const t = tripById[r.trip_id]; const by = nameOf(r.created_by); const when = at(r.created_at);
      if (r.result === 'shop_closed') {
        if (t) t.notes.push({ no: sl.no, text: 'দোকান বন্ধ — মাল ফেরত আনলাম', by, at: when });
        sl.delivery.log.push({ t: when, by, text: 'দোকান বন্ধ — মেমো আবার “পাঠানো বাকি” তে গেল' });
        return;
      }
      if (r.dispute_note && t) t.notes.push({ no: sl.no, text: 'দাম নিয়ে আপত্তি: ' + r.dispute_note, by, at: when });
      const got = lineIds[sl.id].map((id) => num((r.got_qty || {})[id]));
      sl.delivery.log.push({ t: when, by, text: r.result === 'returned' ? 'দোকান কিছুই নিলো না' : 'পৌঁছে দিলেন ' + sl.items.map((i, k) => got[k] + '/' + i.qty).join(', ').replace(/[0-9]/g, (c) => BN[c]) });
    });
    const last = rs[rs.length - 1];
    if (last && last.result !== 'shop_closed') {
      const got = lineIds[sl.id].map((id) => num((last.got_qty || {})[id]));
      Object.assign(sl.delivery, { status: last.result, tripId: last.trip_id, got, receiver: last.receiver_name || '', photo: last.photo_url || null, doneAt: at(last.created_at), doneBy: nameOf(last.created_by) });
      if (last.result === 'returned' && sl.roundAdj) { sl.due = r2(sl.due - sl.roundAdj); sl.roundReversed = sl.roundAdj; } // rule 8
    } else if (onTrip[sl.id]) Object.assign(sl.delivery, { status: 'onway', tripId: onTrip[sl.id] });
    else Object.assign(sl.delivery, { status: 'pending', tripId: null });
  });

  // returns; a trip shortfall stays "transit" until the trip close decides (trip_goods_results)
  const goodsOf = Object.fromEntries(live('trip_goods_results').map((g) => [g.return_id, g.outcome]));
  const returns = live('returns').map((r) => {
    const l = lineAt[r.sale_line_id]; const warranty = r.type === 'warranty';
    const ret = {
      id: r.id, date: day(r.business_date), type: r.type, saleNo: noOf[r.sale_id] || null, line: l ? l.idx : null, customerId: r.customer_id || null,
      pid: r.product_id, vid: r.variant_id, name: pName[r.product_id] || '', qty: num(r.qty), amount: num(r.amount), cost: num(r.cost_avg), costFifo: num(r.cost_fifo),
      costOut: warranty ? r2(num(r.cost_avg) * num(r.qty)) : 0, method: r.method || null, reason: r.reason || '',
      outcome: goodsOf[r.id] || r.outcome, staff: nameOf(r.created_by), byId: r.created_by || null,
      ...(r.trip_id ? { tripId: r.trip_id } : {}),
    };
    if (r.replace_sale_id && saleById[r.replace_sale_id]) saleById[r.replace_sale_id].refNo = ret.saleNo; // the replace memo points at the old memo
    return ret;
  });

  // trip cash at close (handovers kind trip) and handed-over payments (decision 15)
  const handRows = live('handovers');
  const handOf = Object.fromEntries(handRows.map((h) => [h.id, h]));
  const payById = Object.fromEntries(payments.map((y) => [y.id, y]));
  live('handover_payments').forEach((hp) => {
    const h = handOf[hp.handover_id]; const y = payById[hp.payment_id];
    if (h && y) { y.handedAt = day(h.business_date); y.handedTo = nameOf(h.created_by); }
  });
  // the server links only cash and own-account payments to a trip's handover; shop-account online money on a closed trip is no longer "in the field"
  const tripClosed = Object.fromEntries(handRows.filter((h) => h.kind === 'trip' && h.trip_id).map((h) => [h.trip_id, h]));
  payments.forEach((y) => { const h = y.tripId && !y.handedAt ? tripClosed[y.tripId] : null; if (h) { y.handedAt = day(h.business_date); y.handedTo = nameOf(h.created_by); } });
  const accHolder = Object.fromEntries(payAccounts.map((a) => [a.id, a.holder]));
  handRows.filter((h) => h.kind === 'trip').forEach((h) => {
    const t = tripById[h.trip_id]; if (!t) return;
    const collected = num(h.collected_amount); const counted = num(h.counted_amount);
    t.counted = counted;
    t.shortCash = r2(Math.max(0, collected - counted));
    if (collected < 0 && !h.repaid_staff) t.owedToStaff = r2(-collected); // DSR paid from own pocket, "দোকান দেবে"
    if (h.own_account_action === 'cashed') {
      const own = payments.filter((y) => y.tripId === t.id && y.acc !== 'cash' && accHolder[y.acc] === t.personId).reduce((a, y) => a + (y.sent || y.amount), 0);
      const charge = num(h.cashout_charge_amount);
      t.cashedOut = { date: day(h.business_date), amount: r2(own - charge), charge };
    }
    t.shortGoods = returns.filter((r) => r.tripId === t.id && r.outcome === 'lost').reduce((a, r) => a + r.qty, 0);
  });

  // ----- part 3 B: purchases + supplier returns -----
  const grnLines = group('grn_lines', 'grn_id');
  const grnRows = live('grns');
  const grnNoOf = Object.fromEntries(grnRows.map((g) => [g.id, g.number]));
  const grns = grnRows.map((g) => ({
    id: g.id, no: g.number, date: day(g.business_date), supplierId: g.supplier_id, challan: g.challan_no || '',
    // the line price comes as `purchase_price` (rule 70 / purchases.md rule 10)
    items: (grnLines[g.id] || []).sort((a, b) => a.line_no - b.line_no).map((l) => ({ pid: l.product_id, vid: l.variant_id, qty: num(l.qty), cost: num(l.purchase_price ?? l.unit_cost) })),
    paid: num(g.paid_amount), by: nameOf(g.staff_id || g.created_by), byId: g.staff_id || g.created_by || null, at: at(g.created_at),
    ...(g.note ? { note: g.note } : {}),
  }));
  const srLines = group('supplier_return_lines', 'supplier_return_id');
  const supReturns = live('supplier_returns').map((r) => ({
    id: r.id, no: r.number, date: day(r.business_date), supplierId: r.supplier_id, total: num(r.total_amount), cash: num(r.cash_amount), note: r.note || '',
    items: (srLines[r.id] || []).sort((a, b) => a.line_no - b.line_no).map((l) => ({ pid: l.product_id, vid: l.variant_id, bucket: l.bucket, qty: num(l.qty), price: num(l.unit_price), cost: num(l.unit_cost) })),
    by: nameOf(r.created_by), byId: r.created_by || null, at: at(r.created_at),
  }));
  const supplierPayments = live('supplier_payments').map((x) => ({
    id: x.id, date: day(x.business_date), supplierId: x.supplier_id, amount: num(x.amount), by: nameOf(x.created_by), byId: x.created_by || null, at: at(x.created_at),
    ...(x.grn_id && grnNoOf[x.grn_id] ? { grnNo: grnNoOf[x.grn_id] } : {}), ...(x.note ? { note: x.note } : {}),
  }));

  // ----- part 3 C: production jobs, rebuilt from their entries (as the server's job-state does) -----
  const checksByEntry = Object.fromEntries(live('job_checks').map((c) => [c.entry_id, c]));
  const ticks = group('job_check_ticks', 'check_id'); // oldest first: the last one is the state
  const removals = Object.fromEntries(live('job_entry_removals').map((x) => [x.entry_id, x]));
  const jobEntries = group('job_entries', 'job_id');
  const pq = (list) => (list || []).filter(Boolean).map((x) => ({ pid: x.part_id, qty: num(x.qty) }));
  const add = (o, k, q) => { o[k] = (o[k] || 0) + q; };
  const assemblies = [];
  const jobs = live('jobs').map((j) => {
    const by = nameOf(j.maker_staff_id);
    const job = {
      id: j.id, no: j.number, pid: j.product_id, target: num(j.target_qty), labour: num(j.labour_per_unit), start: day(j.business_date), byId: j.maker_staff_id, by,
      status: j.status, bomCost: num(j.bom_cost), unitCost: num(j.unit_cost), issued: {}, returned: {}, failedParts: {}, made: 0, failed: 0, submitted: 0, failedSub: 0,
      approved: 0, stocked: num(j.stocked_qty), subs: [], entries: [], checks: [],
    };
    let finish = null; const found = [];
    (jobEntries[j.id] || []).forEach((e) => {
      const who = nameOf(e.created_by); const t = at(e.created_at); const q = num(e.qty); const rm = removals[e.id];
      const row = { id: e.id, t, by: who, kind: e.kind, qty: q };
      if (rm) row.removed = { t: at(rm.created_at), by: nameOf(rm.created_by) };
      const c = checksByEntry[e.id];
      if (e.kind === 'start') { pq(e.parts).forEach((x) => add(job.issued, x.pid, x.qty)); row.text = e.note || 'কাজ শুরু · লক্ষ্য ' + String(q).replace(/[0-9]/g, (d) => BN[d]); }
      else if (e.kind === 'take') { row.pid = e.part_id; if (!rm) add(job.issued, e.part_id, q); }
      else if (e.kind === 'return') { row.pid = e.part_id; if (!rm) add(job.returned, e.part_id, q); }
      else if (e.kind === 'made') { if (!rm) job.made += q; }
      else if (e.kind === 'fail') { row.parts = pq(e.parts); if (!rm) row.parts.forEach((x) => add(job.failedParts, x.pid, x.qty)); }
      else if (e.kind === 'submit') { row.text = e.note || ''; job.review = { at: t, by: who, made: q }; }
      else if (e.kind === 'partial') { row.kind = 'approve'; row.text = e.note || ''; job.partialNote = { t, by: who, note: e.note || '', qty: q }; }
      else if (e.kind === 'finish') { row.kind = 'approve'; row.text = e.note || ''; finish = e; }
      else if (e.kind === 'found') { row.kind = 'return'; row.pid = e.part_id; row.text = e.note || ''; found.push(e); }
      else { row.kind = 'note'; row.text = e.note || ''; } // assign / labour
      if ((e.kind === 'partial' || e.kind === 'finish') && q > 0) assemblies.push({ date: day(e.business_date), pid: j.product_id, qty: q, unitCost: job.unitCost, by: who, at: t, jobNo: j.number });
      if (c && !rm) {
        const last = (ticks[c.id] || []).slice(-1)[0]; const ok = !!last && last.action === 'tick';
        const chk = { id: c.id, kind: c.kind, qty: q, t, by: who, ok };
        if (c.kind === 'return') chk.pid = e.part_id; else chk.parts = pq(e.parts);
        if (ok) { chk.okBy = nameOf(last.created_by); chk.okAt = at(last.created_at); }
        job.checks.push(chk); row.ref = c.id;
      }
      job.entries.push(row);
    });
    if (j.status === 'done') {
      // lost rows at শেষ; "পরে পেলাম" counts as `found` on them (same order as the server)
      job.lost = (finish ? finish.parts || [] : []).filter(Boolean).map((x) => ({ pid: x.part_id, qty: num(x.qty), kind: x.kind === 'fail' ? 'fail' : 'other', value: num(x.lost_value), found: 0 }));
      found.forEach((e) => (e.parts || []).filter(Boolean).forEach((b) => {
        let left = num(b.qty);
        job.lost.forEach((r) => { if (left <= 0 || r.pid !== b.part_id || (r.kind === 'fail') !== (b.kind === 'fail')) return; const take = Math.min(r.qty - r.found, left); r.found += take; left -= take; });
      }));
      job.lostValue = num(j.lost_value);
      job.lostOtherValue = r2(job.lost.filter((r) => r.kind !== 'fail').reduce((a, r) => a + (r.qty ? (r.value * (r.qty - r.found)) / r.qty : 0), 0));
      job.checks.forEach((c) => { if (!c.ok) c.lost = true; });
      job.approved = job.stocked; job.doneAt = at(j.done_at); job.doneBy = nameOf(j.done_by); job.partial = false;
    }
    return job;
  });

  // ----- part 3 D: repairs and losses (damaged_actions are already in moves + losses) -----
  const repairRows = live('repairs');
  const repairs = repairRows.map((x) => ({
    id: x.id, pid: x.product_id, vid: x.variant_id || null, date: day(x.business_date), saleNo: noOf[x.sale_id] || null,
    status: String(x.status || 'queue').replace('_', '-'), // fixed_new -> fixed-new (app spelling)
    cost: num(x.repair_cost_amount), note: x.note || '',
    ...(x.finished_at ? { by: nameOf(x.finished_by), at: at(x.finished_at) } : {}),
  }));
  // goods losses take product + qty from what they point at
  const retById = Object.fromEntries(returns.map((r) => [r.id, r]));
  const dmgById = Object.fromEntries(live('damaged_actions').map((a) => [a.id, a]));
  const repById = Object.fromEntries(repairRows.map((r) => [r.id, r]));
  const losses = live('losses').map((x) => {
    let pid = null; let qty = 0;
    if (x.kind === 'goods') {
      const r = x.ref_type === 'return' && retById[x.ref_id]; const a = x.ref_type === 'damaged_action' && dmgById[x.ref_id]; const rp = x.ref_type === 'repair' && repById[x.ref_id];
      if (r) { pid = r.pid; qty = r.qty; } else if (a) { pid = a.product_id; qty = num(a.qty); } else if (rp) { pid = rp.product_id; qty = 1; }
    }
    return { id: x.id, date: day(x.business_date), pid, qty, amount: num(x.amount), reason: x.note || '', by: nameOf(x.created_by), ...(x.staff_id ? { staffId: x.staff_id } : {}) };
  });

  // ----- part 3 E: cash -----
  // server category codes -> app names (backend cash.constant EXPENSE_CATEGORIES; all 8 match EXP_CATS)
  const EXP_NAME = { tea: 'চা-নাস্তা', transport: 'যাতায়াত', rent: 'দোকান ভাড়া', electricity: 'কারেন্ট বিল', salary: 'স্টাফ বেতন', cashout_charge: 'ক্যাশ আউট চার্জ', production: 'মাল তৈরির খরচ', other: 'অন্যান্য' };
  const jobNoOf = Object.fromEntries(live('jobs').map((j) => [j.id, j.number]));
  // a correction stays its own (negative) row on its own date, as on the server, so each day's drawer matches
  const expenses = live('expenses').map((x) => ({
    id: x.id, date: day(x.business_date), cat: EXP_NAME[x.category] || 'অন্যান্য', amount: num(x.amount), note: x.note || '',
    staff: nameOf(x.staff_id || x.created_by), byId: x.staff_id || x.created_by || null, at: at(x.created_at),
    ...(x.job_id && jobNoOf[x.job_id] ? { jobNo: jobNoOf[x.job_id] } : {}), ...(x.trip_id ? { tripId: x.trip_id } : {}),
    ...(x.correction_of_id ? { correctionOf: x.correction_of_id } : {}),
  }));
  const fixesOf = group('closing_fixes', 'closing_id'); // oldest first: the latest fix wins
  const closings = live('closings').map((x) => {
    const c = { id: x.id, date: day(x.business_date), expected: num(x.expected_amount), counted: num(x.counted_amount), out: num(x.taken_out_amount), note: x.note || '', by: nameOf(x.created_by), at: at(x.created_at) };
    (fixesOf[x.id] || []).forEach((f) => {
      (c.fixes = c.fixes || []).push({ t: at(f.created_at), by: nameOf(f.created_by), from: c.counted, to: num(f.counted_amount), why: f.reason || '' });
      c.counted = num(f.counted_amount); c.out = num(f.taken_out_amount);
    });
    c.diff = r2(c.counted - c.expected);
    return c;
  });
  const cashMoves = live('cash_moves').map((x) => ({ id: x.id, date: day(x.business_date), kind: x.kind, amount: num(x.amount), note: x.note || '', by: nameOf(x.created_by), byId: x.created_by || null, at: at(x.created_at) }));
  const handovers = handRows.filter((h) => h.kind === 'staff').map((h) => ({
    date: day(h.business_date), byId: h.staff_id, person: nameOf(h.staff_id), total: num(h.collected_amount), counted: num(h.counted_amount), by: nameOf(h.created_by), at: at(h.created_at),
  }));

  // ----- part 3 F: "দেখে নিন" reviews -> the app's "ঠিক আছে" marks; import history -----
  const spById = Object.fromEntries(supplierPayments.map((x) => [x.id, x]));
  const grnById = Object.fromEntries(grns.map((x) => [x.id, x]));
  const expById = Object.fromEntries(expenses.map((x) => [x.id, x]));
  live('reviews').forEach((v) => {
    const ok = { by: nameOf(v.created_by), t: at(v.created_at) };
    if (v.entity === 'sale_line') { const l = lineAt[v.entity_id]; const sl = l && sales.find((y) => y.no === l.no); if (sl && sl.items[l.idx]) sl.items[l.idx].reviewed = true; }
    else if (v.entity === 'sale') { const sl = saleById[v.entity_id]; if (sl && sl.overLimit) sl.overLimit.ok = true; }
    else if (v.entity === 'expense') { if (expById[v.entity_id]) expById[v.entity_id].ok = ok; }
    else if (v.entity === 'supplier_payment') { if (spById[v.entity_id]) spById[v.entity_id].ok = ok; }
    else if (v.entity === 'grn') { if (grnById[v.entity_id]) grnById[v.entity_id].okPaid = ok; }
    else if (v.entity === 'return') { if (retById[v.entity_id]) retById[v.entity_id].ok = ok; }
    else if (v.entity === 'supplier_return') { const r = supReturns.find((y) => y.id === v.entity_id); if (r) r.ok = ok; }
  });
  const imports = live('imports').map((x) => ({
    t: at(x.created_at), by: nameOf(x.created_by), type: x.type, added: num(x.added), updated: num(x.updated), skipped: num(x.skipped),
    stockRows: 0, newCats: num(x.new_categories), newLines: num(x.new_lines),
  }));

  const db = {
    v: 4,
    settingsLog: [],
    settings,
    roles,
    staff,
    categories: live('categories').map((c) => ({ id: c.id, name: c.name, parentId: c.parent_id || null })),
    lines: live('lines').map((l) => ({ id: l.id, name: l.name })),
    products,
    customers: live('customers').map((c) => ({
      id: c.id, name: c.name, kind: c.kind === 'person' ? 'b2c' : 'b2b', phone: c.phone || '', wa: c.whatsapp || c.phone || '', sameWa: !!c.whatsapp_same,
      line: c.line_id || '', address: c.address || '', photo: c.photo_url || null, limit: num(c.credit_limit_amount), payDay: c.pay_day || '', openingDue: due('customers', c.id),
    })),
    suppliers: live('suppliers').map((x) => ({ id: x.id, name: x.name, phone: x.phone || '', address: x.address || '', openingDue: due('suppliers', x.id) })),
    sales, payments, returns, repairs, losses, orders, grns,
    supReturns, supplierPayments, expenses, priceLog, assemblies, closings, moves: [...carry, ...moves], trips, jobs, cashMoves, handovers, imports,
    // phone-only conveniences survive a rebuild from the server
    recentSuppliers: (same && prevDb.recentSuppliers) || [], recentBuyers: (same && prevDb.recentBuyers) || [], recentCats: (same && prevDb.recentCats) || [],
  };
  // dues: openingDue = server balance − what local history adds (decision 9; due_entries are inside it, decision 13)
  db.customers.forEach((c) => { c.openingDue = 0; c.openingDue = r2(due('customers', c.id) - customerDue(db, c.id)); });
  db.suppliers.forEach((x) => { x.openingDue = 0; x.openingDue = r2(due('suppliers', x.id) - supplierDue(db, x.id)); });
  // drawer: today's expected must match the server; the gap comes from days before the download (decision 17)
  const dr = m.balances.drawer;
  if (dr && dr.business_date) {
    const gap = r2(num(dr.expected_amount) - dayCash(db, day(dr.business_date)).expected);
    if (gap) db.settings.cashStart = r2(settings.openingCash + gap);
  }
  return db;
}
