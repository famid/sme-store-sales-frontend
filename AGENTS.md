# AGENTS.md — read this first

This file is for any AI coding agent (Claude Code, Cursor, Copilot, …) working on this repo.
Read it fully, then read the files in `docs/` before changing anything.

## What this is
**দোকান খাতা (Dokan Khata / Dokan POS)** — a Bangla-language, mobile-first PWA for small
mobile-parts / electronics shops in Bangladesh (pilot shop: "রাফিয়া টেলিকম" (Rafia Telecom), সদর রোড, ভোলা).
It does sales (POS), stock, credit ledger (বাকি খাতা), delivery trips, purchases (GRN), returns
and warranty, own production (মাল তৈরি), cash closing, staff and permissions, Excel import.

Status: **frontend demo complete for a pilot**. Storage: IndexedDB or localStorage (switch in `.env`). Backend specs exist in a separate repo (`backend-specs/`). See `docs/ROADMAP.md`.

## Working rules from the product owner (MUST follow)
1. **No code/file change until the owner confirms.** Discuss, show a plan or a UI preview first.
2. When the owner explains an idea, **restate your understanding first**, then propose.
3. Go **step by step**; when reviewing issues, explain **one at a time with a simple example**.
4. **Keep answers short.** Tokens are limited.
5. **Do not redesign approved screens.** Keep the existing style (see `docs/UI_GUIDE.md`).
6. **Simple over clever.** Users are low-literacy shopkeepers. No overwhelming options.
7. Admit mistakes plainly and fix them. Never hide a known edge case.
8. After any change: run the tests (`docs/TESTING.md`), rebuild, and report results honestly.
9. When fixing money logic, map **all** related cases at once (see `docs/CASH_RULES.md`) — do not patch piecemeal.

## Run
```
cp .env.example .env   # VITE_STORAGE=indexeddb | localstorage
npm install
npm run dev        # http://localhost:5173 (also on LAN: --host is set)
npm run build      # output in dist/
```
Demo logins: owner `01711-000000` / `1234`, SR `01811-111111` / `1111`, DSR `01911-222222` / `2222`.

## Code map
| File | Lines | Holds |
|---|---|---|
| `src/data.js` | ~780 | All data + business logic: seed demo data, storage (`repo`), stock moves, costing (WAC/FIFO), dues, ledgers, cash (`dayCash`, `morningCash`), reports, permissions (`PERMS`, `can`), production jobs, delivery, flags |
| `src/App.jsx` | ~3900 | All screens (one file, function per screen), routing (stack), context `useApp()` |
| `src/ui.jsx` | ~190 | Small UI pieces: icons map `Ic`, `Header`, `Sheet`, `Keypad`, `bn()` digits, `tk()` money |
| `src/parts.jsx` | ~260 | Larger shared pieces (product picker, amount field, steppers, etc.) |
| `src/importer.js` | ~135 | Excel templates, file reading, row checks |
| `src/styles.css` | ~260 | All styles, light/dark tokens |
| `tests/` | — | jsdom click-through tests + data invariant checks |

Key conventions:
- All state is one object `db`; change it only via `update((d) => { ... })` (clones, saves, re-renders).
- Every stock change goes through `mv()` / `stockIn()` / `stockOut()` so buckets stay consistent.
- Every user action is stamped with person + time (`logTo`, `stamp()`); history is never edited.
- Money: `r2()` rounding; show with `tk()`; digits with `bn()` (respects the digits setting).
- Storage key `dokan-pos-demo-vNN` — **bump it when the data shape changes** (demo resets). Driver chosen by `VITE_STORAGE` (`repo` in data.js; IndexedDB loads async behind a short "লোড হচ্ছে…" screen; old localStorage data moves over automatically).
- Document numbers are shown as device code + counter (`A-1001`) via `dn()` / `docNo()`; the demo device is `A` (`settings.device`).
- Unit prices keep up to 4 decimals (`places={4}` on price fields, `r4()` for costs); line totals are rounded once to 2.

## Docs index
- `docs/PROJECT.md` — vision, users, scope, pilot
- `docs/FEATURES.md` — every module's exact behaviour
- `docs/CASH_RULES.md` — drawer/cash rules (tested)
- `docs/DATA_MODEL.md` — records, fields, buckets, formulas
- `docs/PERMISSIONS.md` — roles, switches, owner-only, bottom bar
- `docs/UI_GUIDE.md` — style, patterns, do/don't
- `docs/DECISIONS.md` — decision log with reasons
- `docs/ROADMAP.md` — open items and next phases
- `docs/REMAINING_TASKS.md` — what is left: frontend-only / internal (at API time) / needs backend
- `docs/TESTING.md` — how to test, must-pass scenarios
