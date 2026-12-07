# Reports & Analytics refinement — 2 December 2026

Implementation handoff. No shared records, migrations, provider settings, or ordering controls changed. A backend restart is required for the reporting contract and new GET inventory endpoint. Restart was not performed in this task.

## Metric definitions

- Recorded orders: all orders created inside the selected Karachi calendar period. Recorded order value sums their saved final totals, including excluded statuses.
- Eligible orders: exclude order statuses Cancelled, Returned and Refunded, and payment status Refunded. Pending/unpaid orders otherwise remain eligible.
- Eligible merchandise subtotal, recorded discounts, shipping, final value and paid value use that same eligibility predicate. Each saved order must reconcile: subtotal minus discount plus shipping equals total. Aggregation uses safe integer paisa and rejects missing, negative, overprecision or unsafe values.
- Paid order value: eligible orders whose payment_status is Paid. Attributed to order creation date, not payment/settlement date; not reconciled receipts.
- Average order value: eligible final value divided by eligible order count, rounded half-up to one paisa. Null/N/A at zero eligible orders.
- Payment-method recorded counts include excluded orders; eligible counts and monetary totals use the headline eligibility predicate.
- Product performance: top ten historical purchased-line snapshot groups by recorded line value, before order-level discounts and excluding shipping. Pack parents count once; order_item_components is not queried. No product discount allocation is invented.
- Customer activity: distinct non-null customer IDs across recorded selected-period orders; guest orders count orders, not people. Status breakdown covers the eight existing order statuses.
- Coupons: saved coupon codes and saved discounts on eligible selected-period orders. No redemption-ledger or marketing-attribution claim; no reconstructed free-shipping benefit.
- Inventory: active canonical physical variants at zero through five units, joined to standard/tester parents; pack parents excluded. Product publication/activity is displayed, not used as a filter. Positive low stock means one through five; out of stock means zero. Inventory and all-time backlog are live snapshots, independent of the selected period.

## Query bounds and exports

Selected order reads, purchased line reads and inventory alert reads remain bounded at 10,000 records. Orders/inventory use exact counts, 500-row pages, deterministic ordering and duplicate/incomplete-page checks. A larger current-year calendar result becomes explicitly unavailable without preventing a smaller selected-period report. Oversized selected periods fail explicitly; product/inventory section failures are also explicit. Financial invalidity stops the report instead of returning partial financial figures.

Report-specific CSVs use the displayed report object. Overview includes explicit availability markers for missing calendar sections. Orders exports historical financial reconciliation, trend, payment distribution and supported statuses. Customers exports customer/guest counts and recorded coupon-associated discounts. Product CSV is labelled top ten, never a complete product export. Inventory export re-reads every matching alert within the existing bound and includes filters, exact count and snapshot timestamp; incomplete exports are rejected. All text cells are quoted, quotes escaped, and leading spreadsheet formula characters protected.

GET /api/v1/admin/reports retains administrator identity and orders.read checks; GET /inventory additionally requires products.read. Existing session enforcement, no-store headers and rate limiting remain. No writes or new database objects were introduced.

## UI and refresh

Four persistent accessible tabs share selected dates and period navigation. Inventory controls/pagination persist across tabs. Corrected Dashboard chart is reused, including zero-height values and accessible data. Loaded report data survives refresh; request cancellation, generation checks and stable identity dependencies prevent obsolete responses. Focus/visibility and 30-second visible-page refreshes are retained and deduplicated. Previous-period data remains explicitly labelled while another period is pending; exports wait for the matching report. Financial validation or authorization failure clears protected results.

## Focused verification

- Backend reporting: 9/9 focused tests passed. Covers calendar/leap boundaries, custom limits, eligibility, refunds/returns/cancellations, unpaid/paid orders, saved discounts/shipping, decimal arithmetic, AOV rounding/N/A, customer/status counting, canonical inventory, full filtered exports, permission denial, top-line snapshots, and oversized unrelated-year isolation.
- Frontend reporting contracts/CSV: 5/5 passed, including formula protection, quoting, incomplete-section contracts, exact export scope and cookie/cancellation transport.
- Frontend TypeScript no-emit validation passed; scoped whitespace/conflict checks passed for all 12 implementation/test files. Targeted JavaScript syntax checks passed.
- Isolated CUA browser preview used real Admin components and report service with in-memory fixture query adapters. Confirmed four tabs, financial labels, custom-date retention, 43-alert pagination, literal SKU search, six zero-stock alerts, retained inventory filters, N/A empty-state AOV and zero-height chart bars.
- Focus/visibility events were exercised through fixture controls; server evidence showed maximum one concurrent report request and zero mutations. A scheduled delayed background refresh retained eight loaded cards, selected scope and settled scrollY=1193.6 before/during/after refresh.
- Browser responsive measurements included desktop, tablet and 390px. Final mobile verification confirmed the heading stayed within the 343px module and the inventory table used stacked grid rows with no horizontal page overflow. No full browser regression suite or production build was run.

## Modified/new files

- backend/server/routes/adminReportsV1.js
- backend/server/services/adminReportsService.js
- backend/server/tests/admin-reports-v1.test.js
- backend/server/tests/support/reportsFixture.js
- frontend/src/admin/AdminReportsPage.tsx
- frontend/src/admin/AdminReportsWorkspace.tsx
- frontend/src/admin/AdminReports.css
- frontend/src/services/adminReportsApi.ts
- frontend/src/services/adminReportCsv.ts
- frontend/tests/adminReportsBrowser.test.mjs
- frontend/tests/adminReportsContract.test.mjs
- frontend/tests/support/reportsAdminPreview.mjs
- docs/reports-analytics-refinement.md (this handoff)

## Remaining limits

No cash reconciliation, profit accounting, prior-period growth, unique guest identification, complete product-performance export beyond the top-ten report, export audit subsystem or database-level transactional snapshot was added. Row limits remain deliberate. Existing production database grants/RLS/triggers were not re-certified by fixture tests. The shared pending/unpaid COD order was not read or mutated during implementation; prior read-only assessment remains the evidence for its saved PKR 3,100 value.
