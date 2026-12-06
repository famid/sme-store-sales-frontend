# Permissions

Roles are dynamic: owner can create roles and give per-person exceptions ("এই জনের জন্য বদলান",
tagged "আলাদা"). Owner role is locked (everything). Staff can be turned off (history kept).
Code: `PERMS`, `can()` in `src/data.js`; screen gates `SCREEN_PERM`, `OWNER_ONLY` in `src/App.jsx`.

## Switches (19)
| Group | Key | Label |
|---|---|---|
| বিক্রি | sell | বিক্রি ও মেমো |
| | order | অর্ডার নেওয়া |
| | belowMin | কমপক্ষে দামের নিচে বেচা |
| | returns | ফেরত ও বদল নেওয়া |
| | cancel | মেমো বাতিল |
| টাকা | credit | বাকি দেওয়া |
| | collect | বাকি আদায় |
| | expense | খরচ লেখা |
| | closing | ক্যাশ মেলানো |
| মাল | grn | মাল কেনা (GRN) |
| | make | মাল তৈরি করা |
| | cost | কেনা দাম ও লাভ দেখা |
| দেখা ও হিসাব | reports, memos, retList, customers | রিপোর্ট, মেমো তালিকা, ফেরত তালিকা, কাস্টমার |
| তালিকা | cats, lines, import | ক্যাটাগরি, লাইন, Excel থেকে আনা |

Defaults — SR: order, collect, memos, returns, retList, customers. DSR: same without order.
New roles start minimal.

## Owner-only (no switch, by decision)
Delivery management (trips, trip close), production review/approval/report, product add/edit and
price change, repairs, staff & permissions, settings (except theme + own account).

## Automatic UI (no settings)
- **Bottom bar:** middle round button = first of বিক্রি → অর্ডার নিন → ডেলিভারি (open trip) → টাকা পেলাম →
  মাল তৈরি. No main job → no round button, tabs spread evenly. খাতা tab only with `customers`.
- **আরো:** few items (≤12 or sparse) are merged into one "আপনার কাজ" grid.
- Home tiles and alerts follow permissions.

## Cost visibility
Without `cost`, no cost-based amount is shown anywhere, including production screens (shown as counts instead).
