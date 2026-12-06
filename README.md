# দোকান খাতা (Dokan POS) — frontend

Bangla mobile-first PWA for small mobile-parts shops (pilot: Bhola). React 18 + Vite.

**AI agents and new developers: start with [AGENTS.md](AGENTS.md), then [docs/](docs/).**

```
cp .env.example .env   # VITE_STORAGE=indexeddb (default) or localstorage
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
```
Demo logins: owner 01711-000000 / 1234 · SR 01811-111111 / 1111 · DSR 01911-222222 / 2222

---

# দোকান খাতা — Frontend demo (Dokan POS)

Mobile-first PWA for small electronics / mobile-parts shops in Bangladesh.
Frontend only, with demo data saved on the phone. The backend comes next.

## Run it

```bash
npm install
npm run dev        # open the "Network" URL on your phone (same Wi-Fi)
npm run build      # production build in dist/ (installable PWA, works offline)
npm run preview
```

On Android Chrome: open the URL, then use "Add to Home screen".

## What's inside

| Area | Screens |
|---|---|
| Selling | Home (bKash-style action grid), pick products (photo tiles, voice search), price & payment (calculator keypad), cash memo (print / WhatsApp / Messenger) |
| Stock | Product list, product detail with full stock movement history (filters: all / in / out / damaged-repair), add/edit product, damage entry |
| Purchase (GRN) | Multi-product GRN per supplier, optional challan no, decimal prices, average cost |
| Suppliers | Search picker (recent first, add new), supplier khata under আরো: dues filter, ledger, GRN detail, payments |
| Own products | Assembly (parts → finished goods with labour cost), repair queue (fix → owner chooses new or repaired stock, or write off) |
| Categories | Search picker, create inline, two levels shown (stored as a tree, deeper nesting supported), list under আরো › তালিকা |
| Tags | Multiple local names per product, searchable, with suggestions |
| Variation | Optional "রঙ/সাইজ আছে?"; every product has a hidden default variant; stock, SKU and barcode per variant |
| Barcode | Optional tool (Settings): EAN-13 with "2" prefix, label printing after GRN / per product / bulk, camera or USB scanner |
| SKU | Auto-generated, read-only, per variant |
| Costing | Average (default) or FIFO; last purchase price shown; price suggestion after GRN when cost changes |
| Warranty | দিন / মাস / বছর; wholesale memos show period only, retail memos show end date |
| Large data | Lists load ~30 rows at a time, remember scroll, show "N টির মধ্যে M টি"; ledgers grouped by month with a month filter; Settings › বড় ডেমো loads 300 shops, ~2,000 products, 200+ categories |
| মেমো তালিকা | Search (memo no / name / phone), date range, filters (buyer, payment, type, status, staff, লাইন, below-minimum), totals, grouped by day |
| GRN তালিকা | Search (GRN / challan / supplier), date range, filters (supplier, paid/due, product), totals; GRN detail with payment and labels |
| Memo history | Memos are never edited. Each memo shows a ইতিহাস timeline (returns, replacements, matching, review, cancel) with links; "বাতিল করে নতুন মেমো" keeps both linked |
| ফেরত ও বদল | List of all returns and replacements with filters, each linked to its memo |
| Rounding | Optional memo-total rounding (off / nearest taka / down), shown as a রাউন্ড line |
| Staff & login | Owner adds staff (name, phone, role, 4-digit PIN). Login = phone + PIN; “বের হন” for shared phones. Owner resets PIN, changes role, turns staff off (history kept) |
| Roles | Dynamic: মালিক (locked, everything), বিক্রয় প্রতিনিধি (SR), বিতরণ প্রতিনিধি (DSR) by default; owner creates more with 14 permission switches; optional per-person exceptions. Menus, buttons and screens follow permissions |
| Delivery | Checkout asks “মাল কীভাবে যাবে?”. Delivery memos keep goods in “পথে” until delivered. Owner: ডেলিভারি (pick memos by লাইন, person, date → ট্রিপ শুরু; trips on the way; closed trips). Delivery person: আমার ডেলিভারি, one-page delivery at the shop (quantity, reason chips, money, optional receiver and photo, price-dispute flag, shop closed), picked-up returns, জমা দেওয়ার হিসাব. Owner closes the trip (cash, goods back, pickups, notes); shortages are written against the person. Sales, profit and dues count on delivery; cash in the field shows as “মাঠে আছে” |
| Action history | Every action stamped with the logged-in person and time; each record shows its latest 5 with “সব দেখুন” |
| Payments | Settings › টাকা নেওয়ার মাধ্যম (bKash, Nagad, Rocket, bank…: name, number, whose account, optional charge %). Checkout, টাকা পেলাম and delivery use receipt-style lines: method first, amount pre-filled, TrxID for online (duplicate warning), charge hint “কাস্টমারকে বলুন ৳… পাঠাতে” with “চার্জসহ পাঠিয়েছে”. Cash closing: ড্রয়ারে থাকার কথা (cash only) and অনলাইনে থাকার কথা per account with “পেয়েছি?”. Money in a delivery person's own account is matched at trip close, with an optional cash-out charge (expense) |
| মাল তৈরি | All inside the মাল তৈরি icon. Staff (permission “মাল তৈরি করা”): tabs চলছে / শেষ; new job (product + target, today's date) returns to the list; job page keeps the parts table (নিলো / লাগলো / ফেরত / হাতে); + বানালাম / + নষ্ট / + যন্ত্রাংশ (নিলাম or ফেরত দিলাম); returns and failures show “মালিক দেখা বাকি” until the owner ticks them; জমা দিন warns about parts in hand (keep them while the job continues). Owner: tabs যাচাই বাকি / চলছে / শেষ and হিসাব; ticks “হাতে পেলেন?” for each return (→ stock) and failure (→ নষ্ট মাল), anytime; two buttons: আংশিক অনুমোদন (stock in what's made, optional note, back to চলছে, parts stay with the maker) and শেষ (stock in the rest, anything never received → “মাল তৈরির খরচ”); can assign/reassign jobs |
| Excel import | আরো › দোকান চালানো › Excel থেকে আনুন (owner): pick মাল / বায়ার / সাপ্লায়ার, download a Bangla template (example row + help sheet), upload .xlsx/.csv, check every row (errors with line number and reason, “already exists” → skip or update), then import. Opening stock and opening dues are recorded properly; new categories and লাইন are created; a file of skipped rows with reasons can be downloaded. Built so more list types can be added (src/importer.js) |
| Credit | Baki khata for shops (B2B, optional soft limit) and individuals (B2C), receive payment, WhatsApp reminder |
| চাহিদা | Salesman: pick shop from a search sheet (name / phone / লাইন, recent first, add new on the spot), search products, soft stock warning only → at the shop: bill as requested, or change quantity/price with a required note (logged and printed on the memo) |
| Buyers | Name required; optional mobile, WhatsApp ("same as mobile" checkbox), লাইন, address, photo |
| লাইন | Owner-defined sales lines in Settings, used as a quick filter |
| Returns | Commercial return (back to stock, reduce due or cash refund) and warranty replacement (৳0 memo, faulty item → repair or damaged) |
| Owner tools | Quick expense (voice), cash count by notes, review of below-minimum sales and quick-sale matching, reports, supplier dues |
| আরো | Grouped: lists, requests and orders, transactions, accounts; separate Settings (shop info, user, costing, printer, reset) |

## Structure

```
src/
  data.js    data layer: seed data, repo (load/save), stock moves, selectors (dues, cash, reports)
  parts.jsx  paging, month groups, category picker, tags, warranty picker, barcode + labels, scanner
  ui.jsx     Bangla numbers/dates, Tabler icons, Header, Keypad (with decimal), Sheet, voice, sharing
  App.jsx    all screens
  styles.css design tokens (bottle green #17663F, light + dark), Hind Siliguri, print layout for 58mm memo
```

### Backend later

Screens only call `repo` and the selectors in `data.js`. To connect the backend,
replace `repo.load/save` with an IndexedDB + sync implementation (or an API repo)
and turn the mutations in `update(...)` into service calls. The UI stays the same.

## Demo tips for the client

- Tap the yellow "নেট নেই" badge to show offline → online sync.
- Demo logins (shown on the login screen): মালিক 01711-000000 / 1234 · SR সুমন 01811-111111 / 1111 · DSR জয় 01911-222222 / 2222.
- আরো › স্টাফ ও অনুমতি to add staff and roles.
- আরো › সেটিংস › শুরুর ডেমো তথ্যে ফিরুন resets everything.
