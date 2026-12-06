import { seed, dayCash, today, supplierDue, supplierLedger, customerDue, ledger, periodReport } from '../src/data.js';
for (const size of ['small', 'big']) {
  const db = seed(size); let t0 = Date.now(); const c = dayCash(db, today()); const ms = Date.now() - t0;
  t0 = Date.now(); periodReport(db, 30); const rms = Date.now() - t0;
  let sbad = 0; db.suppliers.forEach((s) => { const rows = supplierLedger(db, s.id); const last = rows.length ? rows[rows.length - 1].bal : null; if (last != null && Math.abs(last - supplierDue(db, s.id)) > 0.01) sbad++; });
  let cbad = 0; db.customers.forEach((x) => { const rows = ledger(db, x.id); const last = rows.length ? rows[rows.length - 1].bal : null; if (last != null && Math.abs(last - customerDue(db, x.id)) > 0.01) cbad++; });
  console.log(size, '| drawer calc ms', ms, '| report ms', rms, '| supplier ledger≠due', sbad, '| customer ledger≠due', cbad, '| drawer', c.expected);
}
