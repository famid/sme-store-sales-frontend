# UI guide

## Look
- Brand green `#17663F`; light grey-green background; white cards; dark mode supported (tokens in `styles.css`,
  `:root[data-theme]`). Theme per phone: ফোনের মতো / লাইট / ডার্ক (Settings + login corner button).
- Fonts: **Hind Siliguri** for text, **Noto Sans Bengali** for digits only (clear "১").
- Icons: Tabler (`@tabler/icons-react`) via `Ic` names in `ui.jsx`.
- Money: green `+` for in, red `−` for out/dues. Use `tk()`; digits via `bn()` (বাংলা/English setting).

## Patterns (approved — reuse, don't reinvent)
- Header with ‹ back, title, small subtitle; bottom sheet (`Sheet`) for choices and confirmations.
- Numbers typed with the app keypad (`AmountField`), not the phone keyboard. Steppers for counts.
- Slider toggles, not checkboxes (except tick lists in production review).
- Lists: cards with rows; long lists page in 30s; month headers.
- Step pages with numbered steps (checkout, cash closing). One main button at the bottom.
- Show a section **only when it has something** (no "৳০" cards).
- Warnings are soft (yellow/red cards), never blocking unless money would be wrong.
- Every destructive or money action: confirm sheet; double-tap guard is global.

## Approved screens (do not redesign without asking)
Login (centered, keypad panel docked at bottom), Home grid, checkout payment tabs, delivery shop page,
production job page with parts table, cash closing (4 steps), Excel import flow.

## Language
Bangla UI, short sentences, no jargon; English only for hints (GRN, TrxID, Excel).
Agents answer the owner in short English with Bangla UI terms.
