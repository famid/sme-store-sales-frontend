import { seed, dayCash, dayISO, today } from '../src/data.js';
const D = (n) => dayISO(n);
function blank() { const db = seed('small'); Object.assign(db, { sales: [], payments: [], expenses: [], grns: [], supplierPayments: [], closings: [], returns: [], trips: [], handovers: [], cashMoves: [] }); db.settings.openingCash = 1000; return db; }
const sale = (db, d, amt) => db.sales.push({ id: 's' + Math.random(), no: db.sales.length + 1, date: d, kind: 'sale', items: [], total: amt, paid: amt, due: 0, pays: [{ acc: 'cash', amount: amt }], staff: 'x' });
const exp = (db, d, amt, cat = 'চা-নাস্তা') => db.expenses.push({ id: 'e' + Math.random(), date: d, cat, amount: amt });
const close = (db, d, counted, out = 0) => db.closings.push({ date: d, expected: dayCash(db, d).expected, counted, out, diff: 0 });
let pass = 0, fail = 0; const ok = (name, got, want) => { const g = Math.round(got * 100) / 100; if (g === want) pass++; else { fail++; console.log('✗', name, 'got', g, 'want', want); } };
let db;
// 1 first day
db = blank(); sale(db, D(-3), 500); ok('1 first day morning = settings', dayCash(db, D(-3)).open, 1000);
// 2 normal close → next morning = counted − out
close(db, D(-3), 1500, 200); ok('2 next morning = 1500−200', dayCash(db, D(-2)).open, 1300);
// 3 missed day → yesterday expected
sale(db, D(-2), 400); ok('3 day after a missed day', dayCash(db, D(-1)).open, 1700);
// 4 two missed days chain
exp(db, D(-1), 100); ok('4 two missed days', dayCash(db, D(0)).open, 1600);
// 5 late sale after closing
db = blank(); sale(db, D(-1), 500); close(db, D(-1), 1500); sale(db, D(-1), 300); ok('5 late sale added next morning', dayCash(db, D(0)).open, 1800);
// 6 late expense after closing
db = blank(); sale(db, D(-1), 500); close(db, D(-1), 1500); exp(db, D(-1), 120); ok('6 late expense taken off', dayCash(db, D(0)).open, 1380);
// 7 correction of the count
db = blank(); sale(db, D(-1), 500); close(db, D(-1), 6900); db.closings[0].counted = 9600; ok('7 corrected count', dayCash(db, D(0)).open, 9600);
// 8 owner cash in/out during the day
db = blank(); db.cashMoves.push({ id: 'm1', date: D(0), kind: 'in', amount: 2000 }, { id: 'm2', date: D(0), kind: 'out', amount: 500 }); ok('8 cash in/out in expected', dayCash(db, D(0)).expected, 2500);
// 9 non-drawer expenses ignored
db = blank(); exp(db, D(0), 700, 'মাল তৈরির খরচ'); exp(db, D(0), 30, 'ক্যাশ আউট চার্জ'); ok('9 non-drawer costs', dayCash(db, D(0)).expected, 1000);
// 10 late owner cash-out after closing
db = blank(); close(db, D(-1), 1000); db.cashMoves.push({ id: 'm3', date: D(-1), kind: 'out', amount: 300 }); ok('10 late cash-out', dayCash(db, D(0)).open, 700);
// 11 empty drawer close
db = blank(); close(db, D(-1), 0); ok('11 empty close → 0', dayCash(db, D(0)).open, 0);
// 12 close, then missed, then a late entry on the closed day
db = blank(); close(db, D(-2), 1000); sale(db, D(-2), 100); sale(db, D(-1), 200); ok('12 closed + late + missed', dayCash(db, D(0)).open, 1300);
console.log('cash rules:', pass, 'passed,', fail, 'failed');
