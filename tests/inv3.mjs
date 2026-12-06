import fs from 'fs';
import { seed } from '../src/data.js';
function check(db, label) {
  const b = {}; db.moves.forEach((m) => { b[m.bucket] = b[m.bucket] || {}; b[m.bucket][m.pid] = (b[m.bucket][m.pid] || 0) + m.qty; });
  const bad = [];
  db.products.forEach((p) => {
    if ((p.repaired || 0) !== ((b.repaired || {})[p.id] || 0)) bad.push('repaired ' + p.name + ' ' + p.repaired + ' vs ' + ((b.repaired || {})[p.id] || 0));
    const q = db.repairs.filter((r) => r.pid === p.id && r.status === 'queue').length;
    if (q !== ((b.repair || {})[p.id] || 0)) bad.push('repair queue ' + p.name + ' ' + q + ' vs ' + ((b.repair || {})[p.id] || 0));
    Object.entries(b).forEach(([k, m]) => { if ((m[p.id] || 0) < 0) bad.push('negative ' + k + ' ' + p.name + ' ' + m[p.id]); });
  });
  console.log(label, bad.length ? bad : 'repair / repaired / no negative buckets OK', '| buckets:', Object.keys(b).join(','));
}
check(seed('small'), 'seed:'); check(seed('big'), 'big:'); if (fs.existsSync('state.json')) check(JSON.parse(fs.readFileSync('state.json', 'utf8')), 'scenario:');
