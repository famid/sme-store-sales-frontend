# Remaining tasks (frontend)

Status date: 29/11/2026. Three groups. Ask the owner before starting any item (AGENTS.md rules).

## A. Frontend only — can be done now (no API needed)
| # | Task | Notes |
|---|---|---|
| A1 | **Backup / export** (Settings › ডেটা ব্যাকআপ, owner) | Full JSON backup + restore; Excel export (memos, khata, stock, expenses, suppliers); share via WhatsApp/Drive. Most useful before the pilot. |
| A2 | "প্রমাণ লাগবে" setting in delivery | Require receiver name and/or photo before "পৌঁছে দিলাম". Agreed earlier, not built. |
| A3 | SR sees only his own লাইন | Customers, orders and khata filtered by the SR's লাইন. |
| A4 | Remembered recent logins on shared phones | Idea, undecided. |
| A5 | Parts (`part`) sellable option | Undecided; currently hidden in sales/orders. |
| A6 | Returns picked up during delivery processed automatically | Now done by hand on ফেরত. |
| A7 | First-time setup wizard | After first client feedback. |
| A8 | Full English UI (i18n) | After first client feedback; digits setting already exists. |

## B. Internal data changes — do when connecting the API (no screen change)
Match the backend design (`backend-specs/specs/DIFFERENCES.md`). Do **not** restructure the demo data now;
the data layer (`repo`) maps to the backend shape during API integration.
- One `payments` table for all money in (memo payments move out of the memo).
- Memo paid/due derived from payments (never stored or edited).
- Reissue = reversing payment rows + new rows.
- Separate records instead of edits: `reviews`, `handovers` + `handover_payments`, `quick_matches`, `job_check_ticks`, `job_entry_removals`, `trip_goods_results`, `closing_fixes`, expense corrections.
- Opening dues as opening ledger entries; corrections as adjustment entries.
- Stock as `stock_moves` + `stock_balances` / `product_costs` / `fifo_batches` / `cost_owed`.
- One `audit_log` instead of per-record history arrays.
- Customer kind values `shop` / `person`; photos as URLs.

## C. Needs the backend / API
| # | Task | Notes |
|---|---|---|
| C1 | Real login: hashed PIN, server-side lockout | Per user across devices. |
| C2 | "কোন দোকান?" picker after PIN | Same phone in two shops. |
| C3 | Device code from the server (A, B, …) | Replaces the demo's fixed `A`; counters continue from the server. |
| C4 | Sync between phones, sync status, unsynced-work warning before logout | Basic sync rules in backend 00-rules section I; deeper sync is an open question. |
| C5 | "দোকান সাময়িক বন্ধ" read-only banner | Suspended shop. |
| C6 | ~~Date mismatch flag in "দেখে নিন"~~ | Not needed: backend rule 34 keeps it support-only. |
| C7 | Product photo only (`photo_base64`) | Customer / delivery photos stay on the phone. UI not approved yet. |
| C8 | Platform admin screens | Separate app or area; not in the shop app. |
