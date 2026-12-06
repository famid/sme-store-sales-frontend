# Roadmap

## Done recently
Storage switch via `.env` (IndexedDB default), cost hidden on production screens, 4-decimal unit prices,
device-style numbers (A-1001, barcode with device number), supplier address.

## Open (frontend)
1. When the backend is connected: "কোন দোকান?" picker, suspended-shop banner, date-mismatch flag, sync status / unsynced warning.
2. "প্রমাণ লাগবে" setting in delivery (require receiver name/photo) — agreed, not built.
3. SR sees only own লাইন — later.
4. Remembered recent logins on shared phones — idea, undecided.
5. Placeholders: product photos / photo search, Bluetooth printer.
6. Picked-up returns during delivery are processed by hand on ফেরত.
7. Parts sellable option — undecided (currently hidden).
8. Full English UI (i18n) — after first client feedback.
9. First-time setup wizard — after first client feedback.

## Next (agreed direction, not started)
1. **Backup / export (Settings › ডেটা ব্যাকআপ, owner):** full JSON backup + restore; Excel export
   (memos, khata, stock, expenses, suppliers); share via WhatsApp/Drive.

## Backend phase
Real accounts with hashed PINs, multi-device sync (staff phones ↔ owner), server storage, offline queue
with background sync, virtualized lists. Options discussed: Supabase/PostgreSQL or custom API
(owner is an experienced backend engineer). Frontend `.env`: `VITE_API_URL`, never secrets.

## Known limits (by design until backend)
Each phone keeps its own data; PIN lock is per phone; device date can be changed; demo PINs are plain.
