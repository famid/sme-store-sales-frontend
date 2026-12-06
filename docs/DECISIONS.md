# Decision log (what and why)

| Area | Decision | Why / rejected option |
|---|---|---|
| Platform | PWA (React + Vite), not native | One codebase, cheap Android, offline; can wrap with Capacitor later |
| Login | Phone + 4-digit PIN, owner sets PINs | Simple for low-literacy staff; no self-signup |
| Prices | Three prices: cost / wholesale / minimum | Staff may sell below minimum only with permission; always flagged |
| Below cost | Warning only, never blocked | Owner may clear old stock on purpose |
| Credit limit | Flag for owner only, no block, no extra switch | Avoid complexity at start |
| Costing | WAC default, FIFO optional | WAC is easy to explain |
| Memos | Never edited; cancel + reissue | Audit trail; cancel happens only when the new memo is saved |
| Reissue | Copy payment exactly (cash, online, due) | Earlier version lost dues / turned bKash into cash |
| Online money | Reduces due immediately; owner verifies later | Customer paid; waiting would make ledgers wrong. "পাইনি" = revert or our loss (note required) |
| Staff cash | "আমার কাছে আছে" until owner "বুঝে পেলাম" | SR money in pocket must not count in drawer |
| Expenses | Permission + owner review | Prevent fake expenses hiding cash |
| Staff cash-outs | Refund / supplier / GRN cash reviewed | Same loophole as expenses |
| Drawer | Non-drawer costs excluded (production loss, cash-out charge) | They never leave the drawer |
| Trip shortage | Counted once (drawer = counted) | Was double-counted before |
| Morning cash | Carry from last count; missed days computed | Shops forget to close; never skip a day |
| Closing | Count required or confirm empty; owner can correct with reason; late entries carried | Each was a real edge case found in review |
| Overpaid delivery | Must choose cash back or advance | Negative due was confusing |
| Returns | Limited to sold/delivered − returned | Same item could be returned twice |
| Delivery rounding | Counted in reports; reversed on full return | Khata and report must match |
| Production | Staff do all work; owner only reviews | Owner approves via আংশিক অনুমোদন / শেষ |
| Production failure | Record which parts broke (no unit count) | Unit count hid real loss |
| Production ticks | Only in যাচাই; confirm; undo until শেষ | Accidental taps; running page must not change layout |
| Parts | Hidden in sales/orders | Owner chose not to sell parts yet |
| Language | Bangla UI; digits setting only (full English later) | Full i18n is large; do after UI is stable |
| Theme | Per phone, 3 choices | Owner and staff differ |
| Excel import | Only মাল, বায়ার, সাপ্লায়ার for now | Extend later in `IMPORTS` |
| Home (owner) | 8 tiles in a fixed order; ডেলিভারি/চাহিদা/খাতা moved to আরো | Daily jobs first; less confusion |
| Due collection name | "বাকি আদায়" on Home | "টাকা পেলাম" was confused with বিক্রি; "হাল খাতা" means the yearly event |
| Bottom bar | Built from permissions automatically | Dynamic roles must never show a hole |
| Cash closing UI | 4 numbered steps; extras in "⋯" | Earlier page mixed jobs and confused the owner |
| Demo data | Bhola context; suppliers in Dhaka | Pilot location |
| Save failure | Soft warning only | Backend will solve storage |
| Offline pill | Keep as is | Owner decision |
| Storage | IndexedDB default, localStorage by `.env` | Bigger and safer; switchable for testing |
| Numbers | Device code + counter (A-1001), one number forever | Offline phones never clash; same plan as backend |
| Unit price precision | 4 decimals; totals 2 | Cheap parts (৳০.০২৮) would be wrong at 2 decimals |
