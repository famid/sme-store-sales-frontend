# Project

## Vision
A shop "khata" app that a small Bangladeshi parts shop owner and his staff can use on a cheap Android
phone, in Bangla, with unstable internet — replacing paper memos and the paper credit book.

## Users
- **Owner (মালিক):** runs the shop, sets prices, sees cost/profit, closes cash daily.
- **SR (বিক্রয় প্রতিনিধি):** visits shops in the market, takes orders (চাহিদা), collects dues.
- **DSR (বিতরণ প্রতিনিধি):** delivers goods on trips, collects cash/bKash, brings back returns.
- **Counter staff / custom roles:** owner can create any role (permissions are dynamic).
- Most users are low-literacy, use WhatsApp/Messenger, prefer voice and big buttons.

## Context
- Pilot location: **Bhola** (ভোলা, Barishal). লাইন = one per upazila: ভোলা সদর, বোরহানউদ্দিন,
  দৌলতখান, লালমোহন, চরফ্যাশন, তজুমদ্দিন, মনপুরা. Far upazilas mean multi-day delivery trips.
- Suppliers send goods **from Dhaka** (পাটুয়াটুলী, গুলিস্তান).
- Customers are mostly B2B shops (wholesale, credit) plus walk-in retail.

## Scope (frontend, done)
POS sales, quick sale for unlisted items, stock with full movement history, WAC/FIFO costing,
credit ledger with limits and advances, delivery trips, payments (cash / bKash / Nagad / bank with
TrxID), returns and warranty replacement, repairs, own production with approvals, purchases (GRN) and
supplier ledger, expenses, cash closing, reports, staff/roles/permissions, Excel import, action history,
light/dark theme, Bangla/English digits.

## Platform
React 18 + Vite PWA, installable, offline-first. Single codebase. Data layer behind `repo` so the
backend can be swapped in later.

## Pilot plan
1 shop for 3 months, at most 10 shops in year one. Next: IndexedDB + `.env` switch, backup/export,
then backend (see ROADMAP.md).
