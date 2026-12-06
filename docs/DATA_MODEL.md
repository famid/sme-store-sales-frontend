# Data model

One object `db` (see `seed()` in `src/data.js`). Stored by `repo` (now localStorage key
`dokan-pos-demo-vNN`; IndexedDB planned). IDs are short random strings; dates `YYYY-MM-DD`,
stamps `YYYY-MM-DD HH:MM`.

## Main collections
| Key | Record (main fields) |
|---|---|
| `settings` | shop, address, phone, costing (avg/fifo), rounding, openingCash, digits, payAccounts, trxRequired, counters (memoNo, grnNo, …) |
| `roles`, `staff` | roles {id, name, perms[], locked}; staff {id, name, phone, pin, role, active, overrides{}, log[]} |
| `products` | {id, name, type: trade/assembled/part, catId, cost (WAC), lastCost, ws, min, lowAt, warranty{n,u}, bom[{pid,qty}], tags[], variants[{id,name,stock,barcode}], stock, transit, damaged, repaired, batches[] (FIFO), log[]} |
| `categories`, `lines` | tree {id, name, parentId}; লাইন {id, name} |
| `customers` | {id, name, kind b2b/b2c, phone, wa, line, address, limit, payDay, openingDue, log[]} |
| `suppliers` | {id, name, phone, address, openingDue, log[]} |
| `sales` | memo {no, date, kind sale/replace, customerId, items[{pid,vid,name,qty,price,cost,costFifo,min,ws,warranty,quick,reviewed}], total, roundAdj, paid, due, pays[{acc,amount,trx,sent,verified,rejected}], delivery{status,tripId,got[],log[]}, cancelled{…,newNo}, overLimit, history[]} |
| `payments` | {date, customerId, amount (negative = cash given back), acc, trx, verified, rejected, tripId, handedAt, held{byId}, refund} |
| `returns` | {type commercial/warranty, saleNo, line, pid, vid, qty, amount, method due/cash, tripId, byId, ok} |
| `trips` | {no, date, personId, memoNos[], status, counted, shortCash, cashedOut, owedToStaff, closedAt} |
| `grns`, `supplierPayments` | purchases and payments (byId, ok/okPaid for review) |
| `expenses` | {date, cat, amount, note, staff, byId, ok} |
| `jobs` | production {no, pid, target, byId, status running/review/done, issued{}, returned{}, failedParts{}, made, stocked, checks[], entries[], labour, bomCost, unitCost, lost[], lostValue} |
| `repairs`, `losses`, `orders`, `priceLog`, `moves` | repair queue; losses (trip/staff shortage, online loss); চাহিদা; price history; every stock move |
| `closings`, `handovers`, `cashMoves`, `securityLog` | daily closing {date, expected, counted, out, fixes[]}; staff cash handovers; owner cash in/out; wrong-PIN locks |

## Stock buckets (`moves[].bucket`)
`good` (shelf) · `transit` (reserved for delivery) · `maker` (with a maker, incl. made-not-yet-stocked)
· `damaged` · `repair` · `repaired`. Product counters must equal the sum of their moves.

## Formulas
- **WAC:** new avg = (stock × avg + qty × price) ÷ (stock + qty), kept to 4 decimals. FIFO optional (batches).
- **Numbers:** memo/GRN/job/order/trip shown as `A-1001`; auto barcode = `2` + device number (2 digits) + 9-digit counter + check digit; SKU `A-00012`.
- Each sale line saves `cost` at sale time; reports use saved values. Sales below zero stock get
  estimated cost, corrected on next purchase.
- **Customer due** = openingDue + Σ memo due (delivered/counter) − Σ payments (except reverted) − Σ returns (method due).
- **Revenue (reports)** = Σ actual memo totals (delivered qty, rounding) − commercial returns.
- **Production real cost** = (bomCost × made + broken parts value + lost parts) ÷ made + labour.
