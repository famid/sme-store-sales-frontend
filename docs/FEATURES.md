# Features (exact behaviour)

Navigation: bottom bar + ‹ back on every page except Home; phone back closes a sheet first.
Home: today summary, action grid, alerts. **Owner grid (fixed order):** বিক্রি · বাকি আদায় · খরচ · ফেরত ও বদল / মাল · মাল কেনা · ক্যাশ মেলানো · আরো. SR/DSR grids follow their permissions (unchanged).
**বাকি আদায়** (Home): pick the shop (dues first, লাইন chips, search) → the khata payment sheet → "জমা হলো" with an optional WhatsApp receipt. The khata page keeps its own "টাকা পেলাম" button.

## Sales (বিক্রি)
- Steps: pick items (search/scan/voice) → **দাম ও টাকা** (prices, delivery choice, payment) → memo.
- Prices: **কেনা** (cost, hidden without `cost` perm), **পাইকারি** (wholesale), **কমপক্ষে** (retail minimum).
  Below minimum needs `belowMin`; it is flagged for owner. Below cost is flagged too (warning only).
- Payment tabs: **পুরো পেলাম / পুরো বাকি / কিছু বাকি**. One cash box + "বিকাশ/ব্যাংকে পেলাম" popup
  (account, TrxID, charge hint). Cash cannot exceed what is left.
- Over credit limit: warning at checkout, flagged for owner (never blocked).
- Customer advance (অগ্রিম) is used automatically on the next bill.
- Rounding setting (বন্ধ / কাছের টাকায় / নিচের টাকায়) on sale memos.
- Quick sale for items not in the list → must be matched later (owner review).
- **Cancel = "বাতিল করে নতুন মেমো"**: opens a copy with the **same payment** (cash, online lines, due).
  The old memo is cancelled **only when the new one is saved**. Memos are never edited.
- Share memo: print / WhatsApp / Messenger text.

## Stock (মাল)
- Product types: কিনে বেচি, নিজে বানাই (recipe), যন্ত্রাংশ (parts; hidden in sales/orders).
- Variants, barcode, warranty, categories (tree), local names (search tags).
- Movement history with running balance; buckets: good, transit, maker, damaged, repair, repaired.
- After purchase, price suggestion if cost changed (never automatic).

## Credit ledger (বাকি খাতা)
- Due = opening due + memo dues − payments − returns. Negative due shows as **অগ্রিম** (green).
- "টাকা পেলাম": staff choose **ড্রয়ারে রাখলাম / আমার কাছে আছে** (default "আমার কাছে" if no `sell`).
- Online payments reduce due immediately; owner verifies (**পেয়েছি / পাইনি**). পাইনি asks:
  "কাস্টমারের বাকিতে ফেরত যাক" (due goes back up) or "আমাদের দিকের ভুল" (shop loss), note required.
- WhatsApp reminder, ledger by month.

## Orders (অর্ডার)
Names: action **"অর্ডার নিন"**, list **"কাস্টমারের অর্ডার"**, statuses বিল বাকি / বিল হয়েছে / বাতিল.
SR takes orders per shop; owner bills as-is or with changes (note required). Default delivery for orders.

## Delivery
- Memo status: পাঠানো বাকি → পথে → আংশিক / পৌঁছেছে / ফেরত এসেছে. Goods reserved in **transit**.
- Owner builds trips (by লাইন, person, date). DSR: shop page with quantities + reasons
  (নেয়নি / ভাঙা / ভুল মাল / কম গেছে), payments, receiver, photo, price dispute, "দোকান বন্ধ".
- **Overpaid memo** (paid more than delivered): must choose **নগদ ফেরত দিলাম** or **দোকানের অগ্রিম থাকবে**.
- Trip close (owner): cash counted vs collected (shortage written **once** against the person),
  goods back, own-account money: **ক্যাশ করে দিলো / অ্যাকাউন্টেই আছে / পাইনি** (+ cash-out charge).
  If the DSR paid from his own pocket: "জয়কে ৳… দিলাম (ড্রয়ার থেকে)" or "দোকান দেবে".
- Sales/profit count on delivery date, delivered quantity only.

## Returns (ফেরত)
- **মাল ফেরত** (commercial) and **ওয়ারেন্টি বদল** (৳0 memo; faulty → damaged or repair).
- Limit per memo line: sold (delivered) − already returned. Fully returned / undelivered / quick-only
  memos are greyed at the bottom of the list with a reason.
- Refund: "বাকি থেকে কাটুন" / "অগ্রিম থাকবে" or "নগদ ফেরত" (staff cash refunds reviewed by owner).

## Production (মাল তৈরি) — permission `make`
- Job: product + target (start date = today). Parts issued from recipe.
- Staff: + বানালাম, + নষ্ট (**which parts broke**), + যন্ত্রাংশ (take / return), জমা দিন.
  Own unticked entries can be deleted ("মুছুন", kept crossed out). Double-tap protected.
- Returns and broken parts wait for the owner's tick **in যাচাই only** (confirm, who/when, undo).
- Owner tabs: যাচাই বাকি / চলছে / শেষ + হিসাব. Two decisions:
  **আংশিক অনুমোদন** (stock in what's made, optional note, back to চলছে) and **শেষ**
  (stock in the rest; anything never received → expense "মাল তৈরির খরচ").
- Shows real cost "এখন" and "শেষ করলে"; price change option at stock-in if cost ≥ price.
- "পরে পেলাম" on finished jobs restores lost parts and lowers the expense.
- Owner can assign/reassign jobs. New job returns to the চলছে list.

## Purchases (মাল কেনা / GRN)
Multi-item per supplier, challan no., cash paid now (staff cash reviewed), supplier ledger & payments.

## Expenses (খরচ) — permission `expense`
Categories incl. "ক্যাশ আউট চার্জ" and "মাল তৈরির খরচ" (both **not** from the drawer). Staff expenses reviewed.

## Cash closing (ক্যাশ মেলানো) — see CASH_RULES.md
Four steps: **থাকার কথা → (অনলাইন) → ক্যাশ গুনুন → দেখে নিন → দিন শেষ**. "⋯" menu: ড্রয়ারে টাকা রাখলাম,
ড্রয়ার থেকে নিলাম, সারাংশ পাঠান.

## Reports (owner / `reports`)
Revenue (actual, after returns and partial deliveries), gross profit, expenses, losses, net, top items,
receivables, payables, by staff; আজ / ৭ / ৩০ দিন. Memo list shows **বিল হয়েছে** and **আসল বিক্রি**.

## Excel import (`import`)
মাল / বায়ার / সাপ্লায়ার templates (Bangla headers, example row, help sheet), row-by-row check, duplicates
skip/update, opening stock/dues recorded, skipped-rows file.

## Staff & security
Phone + 4-digit PIN; owner sets PINs. 5 wrong PINs → 5-minute lock (doubles), owner alerted.
Every action stamped; full history per record (latest 5 + "সব দেখুন").

## Settings
Shop info, payment accounts, TrxID required, rounding, costing (avg/FIFO), digits (বাংলা/English),
theme (ফোনের মতো/লাইট/ডার্ক, per phone), first-day morning cash, demo data reset (owner).
