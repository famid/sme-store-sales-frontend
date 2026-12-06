# Cash rules (drawer)

Code: `dayCash(db, date)` and `morningCash(db, date)` in `src/data.js`.
**Change money logic only after re-checking this whole table.** All rows are tested (`tests/cashmatrix.mjs`).

## Expected drawer for a day
```
expected = morning cash
         + cash sales (cash part of each memo, incl. split payments)
         + dues collected at the counter (cash, not held by staff)
         + trip cash (what the owner COUNTED at trip close)
         + staff collections (what the owner counted at "বুঝে পেলাম")
         + DSR own-account money cashed out (amount − charge)
         + owner cash in ("ড্রয়ারে টাকা রাখলাম")
         − expenses (except "মাল তৈরির খরচ", "ক্যাশ আউট চার্জ")
         − supplier cash (GRN paid + later payments)
         − cash refunds on returns
         − owner cash out ("ড্রয়ার থেকে নিলাম")
```
Never in the drawer: online money (own section, verified separately), losses/write-offs.

## Morning cash
| Situation | Rule |
|---|---|
| First day with any record | Settings › প্রথম দিনের সকালের ক্যাশ |
| Yesterday closed | count − taken home + (yesterday's expected now − expected at closing) |
| Yesterday not closed | yesterday's expected (recursive, so no day is skipped) |
| Closed with nothing counted | Not allowed without confirming "ড্রয়ার খালি (৳০)" |
| Count was wrong | Owner "ঠিক করুন" with reason; history kept; next days follow |
| Entries after closing | carried into next morning automatically; note shown |

## Shortages (written once)
- Trip: collected − counted → loss against the DSR; drawer gets only the counted amount.
- Staff collection: total − counted at "বুঝে পেলাম" → loss against that person.
- Overpaid delivery refunded from DSR's pocket: trip cash negative → owner repays (drawer −) or "দোকান দেবে".

## Owner review (ক্যাশ মেলানো › দেখে নিন)
Below-minimum sales, below-cost sales, over-limit credit, staff expenses, staff cash-outs (refunds,
supplier cash, GRN cash), quick sales to match. Each has "ঠিক আছে" (or "মেলান").

## Tested cases (all must pass)
first day · normal close · taken home · missed day · two missed days · late sale · late expense ·
late owner cash-out · corrected count · owner cash in/out · non-drawer costs · empty drawer ·
closed day + late entry + missed day.
