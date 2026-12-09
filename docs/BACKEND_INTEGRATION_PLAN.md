# Backend integration plan

Status date: 08/12/2026. Offline from day one is the app's USP: the phone keeps the data.js logic and works offline; the server is the final truth.

Backend: `http://localhost:5500/api/v1` · docs `http://localhost:5500/api-docs` · code `../../backend`.
Sync rules: backend `docs/rules/01-GLOBAL-RULES.md` section P (rules 66-73). Login rules: backend `docs/specs/auth.md`.

## Decisions
| # | Decision |
|---|---|
| 1 | Empty `VITE_API_URL` = demo mode, unchanged. Set = server mode. |
| 2 | One shop: straight to home after PIN. Several shops: "কোন দোকান?" list. |
| 3 | No offline login (auth.md rule 36). A logged-in user keeps working offline with no time limit. |
| 4 | Device keys: login sends `device_keys` `{ shop_id: key }` (auth.md rule 19). Until the backend accepts it, the app falls back to one key when the phone holds only one. |
| 5 | First download fails: stay on the loading screen with retry; never open home with half data. Later failures: keep working on local data, retry later. |
| 6 | Owner role id becomes `'owner'` in the app. |
| 7 | Counters: max(`last_numbers` + 1, local counter). |
| 8 | Staff without `cost` get no cost data: use 0, never crash. |
| 9 | Dues: `openingDue` = server balance − what local history (90 days) adds, so `customerDue` / `supplierDue` match the server. The খাতা's first line then means "due from before the last 90 days". |
| 10 | Memo numbers: keep the server's full number (e.g. `B-1001`) for display. |
| 11 | Bucket stock older than 90 days: one "আগের হিসাব" move per bucket (server balance − what the downloaded moves add), dated before the oldest move. |
| 12 | Money paid while billing stays inside the memo (`pays`). Money collected later on a trip, and refunds, are their own payment lines with `memoNo` + `tripId` (as the app does; the trip cash summary reads them). Changed 08/12/2026. |
| 13 | `due_entries` (opening / corrections) are not shown as their own খাতা lines; they are inside `openingDue` (decision 9). |
| 14 | Trip pickups are notes only ("দোকান থেকে নিয়ে এলাম"); copied as they are. |
| 15 | A closed trip's cash summary comes from `handovers` (kind `trip`) in the same part as trips. |
| 16 | Supplier returns: built (2026-12-09, step 2i). Before that they were skipped. |
| 17 | Drawer: the phone keeps `settings.cashStart` (morning cash of the first downloaded day) = opening cash + (server's expected today − phone's), so today's drawer matches the server. The setting "প্রথম দিনের সকালের ক্যাশ" is not changed; demo has no `cashStart`. |
| 18 | Offline = only the backend's `@OfflineAllowed` actions (26). Everything else (settings, staff, roles, devices, payment accounts, লাইন, categories, trip make/close, owner production steps, repair finish, online money verify, বুঝে পেলাম, cash in/out, "ঠিক আছে", Excel import, due adjustments) needs internet: the phone says "এই কাজে ইন্টারনেট লাগবে" and saves nothing. If categories / লাইন are needed offline later: change the backend first, then the frontend. |

## Step 1 — login + first download
| Part | Work | Status |
|---|---|---|
| 1a | `.env` / `.env.example`: `VITE_API_URL` | Done |
| 1b | `src/api.js`: `api()`, token refresh, Bangla errors, tokens, device keys, `serverLogin`, `changePin`, `serverLogout`, `loginInfo`, `lastShopName` | Done |
| 1c | `App.jsx`: server login, shop picker, `NewPin`, `ServerLoading` placeholder, suspended banner | Done |
| 1d | Converter part 1 (below) | Done |
| 1e | Converter part 2: sales, sale lines, payments, due entries, stock moves, price changes; memo number fix; link `owed` to sales | Done |
| 1f | Converter part 3 (below) | Done (supplier returns skipped, decision 16) |

### Converter part 1
1. `data.js`: a small `kv` get/set helper (same IndexedDB / localStorage as `repo`).
2. New `src/sync.js`:
   - `pull()`: page through `GET /sync/changes?since=|next=` → `{ full, more, next, marker, tables, balances }`. Keep raw rows by table / id in kv `dokan-pos-server`. `full = true` replaces everything. Resume from `next` after a failure; start over if the server refuses it.
   - `toDb(mirror, loginInfo, prevDb)`: build the `seed()` shape for:
     - settings (from `shop_settings` + login info)
     - roles, staff, payment accounts
     - lines, categories
     - products: variants, stock from `stock_balances` buckets, cost / lastCost from `product_costs`, batches from `fifo_batches`, owed from `cost_owed`, bom from `product_recipe`
     - customers (`shop` → `b2b`, `person` → `b2c`), suppliers
     - history arrays empty (parts 2-3)
3. `ServerLoading`: run `pull` + `toDb`, save the db, set the session to the staff id, open home. On failure: "ডেটা আনা যায়নি — আবার চেষ্টা করুন" + retry.

### Converter part 3
Check the backend first for every group; ask the owner only about real mismatches.
- A. **Orders, trips, returns**
  - `orders` + `order_lines` → `db.orders`: number kept whole, status, lines, `billNo` (memo number), `billNote`, change note.
  - `trips` + `trip_memos` → `db.trips`: number, date, person, status, closed by/at, `memoNos` (shop-closed memos stay; trip note "দোকান বন্ধ — মাল ফেরত আনলাম"; a price dispute → note "দাম নিয়ে আপত্তি: …"), pickups from `trip_pickups` (decision 14).
  - Trip cash (decision 15) from `handovers` kind `trip`: `counted` = counted_amount, `shortCash` = collected − counted, `cashedOut` from own_account_action `cashed` + cashout_charge_amount, `owedToStaff` from repaid_staff, `shortGoods` = `trip_goods_results` `lost`; `handover_payments` → `handedAt` on payments.
  - Memo delivery status from the latest `delivery_results`: delivered / partial / returned (got qty, receiver, photo); shop_closed → pending; no result on an open trip → onway; else pending.
  - `returns` → `db.returns`: linked to memo + line; trip returns `transit` until `trip_goods_results`; a replace memo gets `refNo` from `replace_sale_id`.
- B. **Purchases:** `grns` + `grn_lines` → `db.grns` (number kept whole); `supplier_payments` → `db.supplierPayments`. Supplier returns skipped (decision 16).
- C. **Production:** `jobs` → `db.jobs`; issued / returned / failed / made / checks rebuilt by replaying `job_entries`, `job_checks`, `job_check_ticks`, `job_entry_removals` in time order.
- D. **Repairs and losses:** `repairs` → `db.repairs`; `losses` → `db.losses` (reason text from kind). `damaged_actions` are already in moves + losses.
- E. **Cash:** `expenses` → `db.expenses` (server category codes = app names, all 8 match); `closings` + `closing_fixes` → `db.closings`; `cash_moves` → `db.cashMoves`; `handovers` kind `staff` → `db.handovers`.
- F. **Other:** `reviews` → "reviewed" marks; `imports` → `db.imports`.
- G. **Final checks:** dues match the server (decision 9); today's expected drawer matches `balances.drawer`.

## Step 2 — upload queue
| Part | Work | Status |
|---|---|---|
| 2a | Queue engine (kv `dokan-pos-queue`), upload loop, sync icon, "আটকে আছে" list, logout warning, online-only guard; then sales (checkout) | Done |
| 2b | Khata collections, expenses, cash closing + fixes | Done |
| 2c | Products, customers, suppliers (new + edits, changed fields only) | Done |
| 2g-1 | Online-only cash screen: বুঝে পেলাম, ঠিক আছে, পেয়েছি / পাইনি, cash in/out (`online()` helper in App) | Done |
| 2g-2 | Online-only: shop settings, payment accounts, লাইন, categories | Done |
| 2g-3 | Online-only: staff (new, edit, PIN reset, on/off), roles (new = name then permissions, edit, delete) | Done |
| 2g-4 | Online-only: Excel import, removing a variant; fix: new supplier's "আগের পাওনা" goes with the new supplier | Done |
| 2d-1 | Orders: new (queued; the server numbers it), cancel (queued) | Done |
| 2d-2 | Trips: make + close (online only); deliveries + pickups (queued) | Done |
| 2e-1 | GRN (queued, with paid amount), new prices after GRN (queued), supplier payments (queued) | Done |
| 2e-2 | Returns (queued; a warranty return's replace memo is made by the server, the phone does not upload its own), damaged stock + resolve (queued), repair finish (online only), quick-line match (queued) | Done |
| 2f | Production: maker entries + entry removal (queued); job start and owner steps (online only) | Done |
| 2h | Use the backend's FRONTEND-NEEDS #1–4, #6: shop name in `PATCH /shop-settings` (download reads `shop.name`); product cost in `PATCH /products/:id`; a sale sends its own line + payment ids; pickups without `variant_id`; `repair_ids` on warranty returns and damaged → repair (repair finish uses the phone id); login retry without `device_keys` removed | Done |
| 2i | Supplier returns (সাপ্লায়ারকে ফেরত): supplier page "মাল ফেরত দিলাম" + damaged stock "সাপ্লায়ারকে ফেরত"; lines good / damaged, price from last purchase, নগদ পেলাম → drawer, rest cuts the due (below ৳০ = অগ্রিম); ledger row with details; staff returns in "দেখে নিন"; loss / gain in the report from the lines; permission `grn`; hidden when the shop's `supplier_returns` feature is off. Queued (POST /supplier-returns), numbered like GRNs (`supret` counter) | Done |

Found on the way: every download also counts this device's numbers already on the server (an online Excel import uses SKUs). Since 2h the phone names a sale's lines and payments itself; the queue's `<saleId>#L<n>` line ids stay only for sales queued before 2h.

Backend needs found on the way go to backend `docs/planning/FRONTEND-NEEDS.md` (the owner checks and builds them). Each part: build, tests, backend check, update this table, commit.

- Every `update()` save path (77 calls) also adds a server request to the queue: headers `x-queue-id`, `x-queued-by`, `x-made-at`; device date as `business_date`.
- Upload oldest first, retry automatically (rule 71). A refused item and its dependents go to "আটকে আছে" with the reason; the rest continue (rule 72).
- Sync icon with the waiting count (rule 73). Logout warning for unsynced work (auth.md rule 28). Ask the browser for persistent storage.

## Step 3 — the rest
- ~~C6 date mismatch flag in "দেখে নিন".~~ Not needed (owner, 2026-12-09): backend global rule 34 keeps it as a support-only note, not shown to the owner.
- C7 photo: product photo only (`photo_base64`, ≤ 200 KB; read with `GET /products/:id/photo`). Customer and delivery photos stay on the phone (owner decision). Done: the form's "ছবি তুলুন" button works (demo too); the photo shows in the product icon boxes; server: `photo_base64` on create / edit, downloads fetch new or changed photos once.
