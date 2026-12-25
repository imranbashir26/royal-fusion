# Checkout, Discovery Pack and support-navigation local checkpoint

Base: `414e9699e9f48061b8079a10bb95e6aa2c8b0ec5` on main. Local work only;
no commit/push/deploy, production SQL, real order, stock/settings write or WhatsApp
activation. Existing PROJECT_CONTEXT.md and Release 018 documentation hunks, root
vercel.json deletion and excluded checkoutIntegration.test.mjs bytes are preserved.
The named development handoff was not present in the repository; PROJECT_CONTEXT.md
was read as historical evidence and the actual implementation was traced.

## Checkout diagnosis and correction

Quotes require city and province at frontend, API schema and installed SQL levels.
Missing either intentionally withholds a quote; unavailable amounts are not zero.
The installed shipping canonicalization, fingerprints and frozen-request identity
also contain province. The initial province-removal proposal was CANCELLED by the
Owner: Province / Region now remains required as an explicit dropdown, initially
empty. No province is inferred, defaulted or backfilled and no migration is proposed.
Full Name, Email, Phone Number, Complete Address and City retain validation/limits.
Seven clearly named Pakistan provinces/regions are submitted unchanged; the backend
accepts text (not an enum). Inspected production shipping rates contained no scoped
rows, so no existing province-specific spelling/rate mapping was overridden.

Production ordering is intentionally unavailable: V1 routes/ordersV1.js exposes
orderingEnabled=false in production and rejects production creates; V2's immutable
checkoutExecutionPolicy allows creation only in test/development with a trusted
allowNonProductionOrders option. TesterCatalogService projects orderingEnabled=false
and purchasable=false. These controls were NOT changed. They are not Admin toggles
or environment flags to enable as a side effect of this work.

Read-only matching-project shipping inspection found the active method Standard
delivery - Pakistan, base fee Rs 200, free threshold Rs 5,000, and no shipping_rates
rows. Public settings agree. No rate was invented or changed. No production quote
POST was executed: unknown upstream quote errors are not claimed to be reproduced.

The extra quote-confirmation checkbox is removed. A fresh Place Order action accepts
the displayed valid server quote. Replacement requests clear submission eligibility;
failed/stale/expired quotes stay blocked. Changed totals show a review/new-click
notice. No price refresh submits automatically. Existing fingerprints, immutable
attempts, consent, duplicate guards, server pricing and stock transactions remain.

Order Notes is optional below the summary, still capped at 1,000 characters and
trimmed into the original shipping.notes payload. Explicit native form association
keeps notes validation and the summary's Place Order button bound to checkout.
Summary uses existing cream/burgundy/gold styling, clear totals and responsive layout.
Consent and saved historical order/address records are unchanged.

## All five pack diagnoses

Read-only public catalogue GET returned these published packs:

| Pack | Manual availability | Stock evidence | Independent ordering fence |
| --- | --- | --- | --- |
| Build Your Own Discovery Pack | false | stockAvailable=true; 25 eligible testers, each stock 5; minimum 3, maximum 9 | orderingEnabled=false, purchasable=false |
| Dark Signature Pack | false | stockAvailable=true; availablePackCount=5 | same |
| Floral Elegance Pack | false | stockAvailable=true; availablePackCount=5 | same |
| Fresh Essentials Pack | false | stockAvailable=true; availablePackCount=5 | same |
| Royal Discovery Pack | false | stockAvailable=true; availablePackCount=5 | same |

No missing/retired component or stock shortage was demonstrated for these responses.
The unavailability is intentional configuration plus the release fence, not a
projection defect to bypass. Details now explain manual pause, ordering pause,
stock shortage or invalid configuration separately. No availability is forced.
Builder estimates now distinguish per-pack and quantity-adjusted totals. Existing
canonical IDs, repeated selections, stock division and configurable bounds remain.
Production's configured 3–9 bounds are preserved; generic support for other saved
pack definitions is not rewritten or hardcoded.

For a future separately authorized catalogue correction: /admin/tester-packs ->
Tester Packs -> Edit each named pack -> Manual purchasing availability. Review
components/allowed testers and publication before saving. Do not fabricate stock.
Changing that switch alone will NOT remove the hard ordering release fence. No
Admin correction was performed, and no stock adjustment is currently indicated.

## Navigation and icons

Tracking links already target /contact?topic=order-tracking, but ContactPage ignored
the query, producing a URL-only change. It now renders visible concierge tracking
instructions when the query changes, including within the same Contact page.
There is no dedicated live tracking page/system in the current route registry.
Returns & Exchanges has an existing /returns-refunds policy route; desktop/mobile
Help navigation now points there. Historical /contact?topic=returns also renders
support instructions and a link to the existing policy. No policy content or FAQ
was changed. Both requested WhatsApp icons reuse the existing official SVG asset,
with empty decorative alt text, existing accessible link names and destinations.

## Verification

Completed focused checks:
- Checkout browser suite: 24 PASS, 0 failures, including explicit region selection,
  loading/failure/expiry, notes, updated prices, duplicate clicks, saved retry,
  cross-tab completion and production ordering denial.
- Discovery Pack browser suite: 11 PASS, including curated add/cart/V2 quote path,
  custom 3–9 boundaries, repeated units, pack-quantity stock, removals and mobile.
- Selected Contact Help browser case: PASS at 1280 and 375 px, including same-page
  tracking content/form retention, real returns content, SVG paths and destinations.
- Coupon browser suite: 5 PASS; consent checkout/reload/lost-response browser: 1 PASS.
- Selected HTML-document checkout/navigation boundaries: 3 PASS (normal checkout,
  lost response with immutable retry, production ordering denial).
- Discovery Pack contracts: 5 PASS; actual checkout declarations/submit handlers:
  13 PASS; consent contracts: 3 PASS; isolated JSON guest API checks: 2 PASS.
- Frontend TypeScript and production build PASS (existing large-chunk warning).
  Affected JavaScript syntax and diff checks PASS.

The first broad browser attempt was interrupted after failures while work was still
being refined; it is not passing evidence. Subsequent checkout run was 21/23:
obsolete checkbox-era assertion corrected; cross-tab timeout passed on focused
recheck. Final checkout suite is 24/24 after the summary action relocation.
New Contact fixture corrections supplied settings/form setup, checked Vite-inlined
SVG paths rather than an assumed filename, scoped links to the active navigation,
and waited for the actual existing policy title/route animation. No force clicks,
timeout increases or relaxed money/identity/stock assertions were used.
The isolated JSON API checks initially exceeded their existing 8-second startup
bound under concurrent work, then both passed without changing their helper.

HTML-document checkout boundary checks initially timed out using the harness's
hardcoded bundled Chromium. The helper now honors RF_BROWSER_CHANNEL (default still
chromium), matching the existing browser harness; its 15-second launch bound is
unchanged. A Chrome attempt also exceeded that launch bound; a direct isolated
15-second Chrome smoke then passed, followed by all three selected HTML checks
passing. No definitive OS-level cause is asserted and no timeout was increased.

Desktop/mobile checkout screenshots were generated outside Git in the user's Temp
directory and reviewed. Latest screenshot prefix: royal-checkout-1280-5b73acac and
royal-checkout-375-5a7f779f. Fixture prices are synthetic; no live delivery/order
acceptance, physical-device or full accessibility certification is claimed.

## Exact task file inventory (16 files)

```text
backend/server/tests/guest-checkout-regression.test.js
docs/CHECKOUT_DISCOVERY_UI_VERIFICATION.md
frontend/src/components/layout/Navbar.tsx
frontend/src/components/testerPacks/ConfigurablePackBuilder.tsx
frontend/src/components/testerPacks/FixedPackView.tsx
frontend/src/pages/CheckoutPage.tsx
frontend/src/pages/ContactPage.tsx
frontend/src/services/testerPackAvailability.ts
frontend/tests/blogHtmlIntegrationBrowser.test.mjs
frontend/tests/checkoutBrowser.test.mjs
frontend/tests/contactBrowser.test.mjs
frontend/tests/couponSaleBrowser.test.mjs
frontend/tests/support/blogHtmlIntegrationBrowserHarness.mjs
frontend/tests/testerPackBrowser.test.mjs
frontend/tests/variantBrowser.test.mjs
frontend/tests/whatsappBrowser.test.mjs
```

Only the removed confirmation declaration was removed from the backend AST fixture;
checkout declarations/handlers are still extracted from actual production source.
Other affected checkout browser fixtures were aligned with the dropdown, contact
labels and Place Order acceptance. The variant browser fixture was syntax-checked;
its existing DOM force-enable guard case was not run as part of this task.
No new test files or dependencies were added. Production backend, migrations,
WhatsApp gateway/session code and shared hosting integration remain unchanged.

Ready for focused review. No unresolved application blocker was identified in the
verified paths. Public ordering and all five packs deliberately remain unavailable
under the preserved controls; this checkpoint is not commercial launch approval.
