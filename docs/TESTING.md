# Testing

No test framework; plain Node scripts in `tests/`.

## Setup
```
cd tests
npm install jsdom@24 esbuild
```
Build the browser bundle used by click-through tests (from `tests/`):
```
npx esbuild entry.jsx --bundle --outfile=bundle.js --format=iife \
  --define:process.env.NODE_ENV='"development"' --loader:.css=empty --jsx=automatic \
  --alias:react=../node_modules/react --alias:react-dom=../node_modules/react-dom \
  --alias:@tabler/icons-react=../node_modules/@tabler/icons-react --alias:xlsx=../node_modules/xlsx/xlsx.mjs
```
Data checks (`*.mjs`) are bundled for node the same way with `--platform=node --format=esm`.

## Must pass after any change
| Test | Covers |
|---|---|
| `smoke.cjs`, `smoke2.cjs` | Every menu item and Home tile for owner, SR, DSR |
| `cashmatrix.mjs` | All 12 cash rules (CASH_RULES.md) |
| `cashui.cjs` | Cash closing screen: in/out, empty close, correction, late entry |
| `fix.cjs` | Trip shortage, online "পাইনি", returns limit; writes `state.json` |
| `inv.mjs`, `inv2.mjs`, `inv3.mjs` | Books: stock = moves, buckets, ledgers = dues, payments, no over-returns |
| `t9a…t9e.cjs`, `t34.cjs` | Reissue payment, below cost, PIN lock, staff cash, over-limit, overpaid delivery, safe cancel |
| `run23/25/26/27/28.cjs`, `nav`, `login`, `theme` | Production, import, digits, permissions, bottom bar, login, theme |

Report results honestly; if a test needs updating because the UI changed on purpose, say so.
