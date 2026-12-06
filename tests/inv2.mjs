import fs from 'fs';
import { seed, jobHeld, jobPendingChecks, notYet, isDel } from '../src/data.js';
function check(db, label) {
  const issues = [];
  const bucket = (b) => { const m = {}; db.moves.forEach((x) => { if (x.bucket === b) m[x.pid] = (m[x.pid] || 0) + x.qty; }); return m; };
  // transit = reserved for undelivered memos + shortfalls still with the delivery person
  const tr = bucket('transit'); const want = {};
  db.sales.filter((s) => !s.cancelled && isDel(s)).forEach((s) => s.items.forEach((i, k) => { if (!i.pid) return; if (notYet(s)) want[i.pid] = (want[i.pid] || 0) + i.qty; }));
  db.returns.filter((r) => r.tripId && r.outcome === 'transit').forEach((r) => { want[r.pid] = (want[r.pid] || 0) + r.qty; });
  Object.keys({ ...tr, ...want }).forEach((pid) => { if ((tr[pid] || 0) !== (want[pid] || 0)) issues.push('transit ' + pid + ' moves ' + (tr[pid] || 0) + ' vs memos ' + (want[pid] || 0)); });
  // maker bucket = parts still out with makers (held + waiting for tick)
  const mk = bucket('maker'); const wantM = {};
  (db.jobs || []).filter((j) => j.status !== 'done').forEach((j) => { const p = db.products.find((x) => x.id === j.pid); p.bom.forEach((b) => { wantM[b.pid] = (wantM[b.pid] || 0) + b.qty * (j.made - (j.stocked || 0)); }); Object.entries(jobHeld(db, j)).forEach(([pid, q]) => { wantM[pid] = (wantM[pid] || 0) + q; }); jobPendingChecks(j).forEach((c) => { if (c.kind === 'return') wantM[c.pid] = (wantM[c.pid] || 0) + c.qty; else c.parts.forEach((x) => { wantM[x.pid] = (wantM[x.pid] || 0) + x.qty; }); }); });
  Object.keys({ ...mk, ...wantM }).forEach((pid) => { if ((mk[pid] || 0) !== (wantM[pid] || 0)) issues.push('maker ' + pid + ' moves ' + (mk[pid] || 0) + ' vs jobs ' + (wantM[pid] || 0)); });
  console.log(label, issues.length ? issues : 'transit & maker buckets OK');
}
check(seed('small'), 'seed:'); check(seed('big'), 'big:');
if (fs.existsSync('state.json')) check(JSON.parse(fs.readFileSync('state.json', 'utf8')), 'after money scenario:');
