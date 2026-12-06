import fs from 'fs';
import { customerDue, supplierDue, dayCash, today, periodReport, effTotal, live, isDel, notYet, salePays, isCash, unverifiedOnline } from '../src/data.js';
const db = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const issues = [];
// stock = good-bucket moves; variants add up; transit = transit moves
const bal = {}, tr = {}, dmg = {};
db.moves.forEach((m) => { if (m.bucket === 'good') bal[m.pid] = (bal[m.pid] || 0) + m.qty; if (m.bucket === 'transit') tr[m.pid] = (tr[m.pid] || 0) + m.qty; if (m.bucket === 'damaged') dmg[m.pid] = (dmg[m.pid] || 0) + m.qty; });
db.products.forEach((p) => {
  if (p.stock !== (bal[p.id] || 0)) issues.push('stock≠moves ' + p.name + ' ' + p.stock + ' vs ' + (bal[p.id] || 0));
  if (p.stock !== p.variants.reduce((a, v) => a + v.stock, 0)) issues.push('stock≠variants ' + p.name);
  if ((p.transit || 0) !== (tr[p.id] || 0)) issues.push('transit≠moves ' + p.name + ' ' + p.transit + ' vs ' + (tr[p.id] || 0));
  if (p.stock < 0) issues.push('negative stock ' + p.name);
  const bq = p.batches.reduce((a, b) => a + b.qty, 0); if (bq !== Math.max(0, p.stock)) issues.push('batches≠stock ' + p.name + ' ' + bq + ' vs ' + p.stock);
});
// returns never exceed what was sold on a line
db.sales.forEach((s) => s.items.forEach((it, k) => { if (!it.pid) return; const sold = isDel(s) ? ((s.delivery.got || [])[k] ?? it.qty) : it.qty; const back = db.returns.filter((r) => r.type === 'commercial' && r.saleNo === s.no && !r.tripId && (r.line != null ? r.line === k : r.pid === it.pid)).reduce((a, r) => a + r.qty, 0); if (back > sold) issues.push('over-returned memo ' + s.no + ' ' + it.name + ' ' + back + '/' + sold); }));
// sale paid = sum of pays (except reverted online)
db.sales.filter((s) => s.pays).forEach((s) => { const sum = s.pays.filter((x) => !(x.rejected && x.rejected.mode === 'revert')).reduce((a, x) => a + x.amount, 0); if (Math.abs(Math.min(sum, s.total) - s.paid) > 0.01) issues.push('paid≠pays memo ' + s.no + ' ' + s.paid + ' vs ' + sum); if (Math.abs(s.total - s.paid - s.due) > 0.01 && !s.roundReversed) issues.push('total≠paid+due memo ' + s.no); });
const negDue = db.customers.filter((c) => customerDue(db, c.id) < -0.01).map((c) => c.name + ' ' + customerDue(db, c.id));
const c = dayCash(db, today()); const r = periodReport(db, 30);
console.log('issues:', issues.length ? issues : 'none');
console.log('customers with negative due (credit):', negDue.length ? negDue : 'none');
console.log('today drawer expected', c.expected, '= open', c.open, '+ sales', c.sales, '+ coll', c.coll, '(trip', c.tripCash, ') + cashedOut', c.cashedOut, '− exp', c.exp, '− sup', c.sup, '− refund', c.refund);
console.log('report 30d revenue', r.revenue, 'cogs', Math.round(r.cogs), 'gross', Math.round(r.gross), 'returns', r.retAmt, 'losses+warranty', r.warranty, 'net', Math.round(r.net));
console.log('unverified online', unverifiedOnline(db).length);
