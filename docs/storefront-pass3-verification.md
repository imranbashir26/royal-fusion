# Storefront Refinement Pass 3 — implementation and verification

29 November 2026. Development pass only; no shared catalogue writes or deployment.

## Root causes and corrections

| Task | Root cause | Result |
| --- | --- | --- |
| Saved Fragrances | Independent Wishlist markup used compact ProductBottle, generic background, description text and a different card layout. It only resolved normal catalogue products. | Reuses ProductCard for perfumes, attars and testers, including dedicated image/hover/background, ratings, price and badges. Optional actions preserve standard Shop layout; Move to Cart removes the saved ID only after a successful canonical cart add. Remove and detail links remain. Saved fixed/configurable packs use the existing TesterPackCard with portrait media, correct detail links and existing availability checks. |
| Cart images | A fixed-size ProductBottle wrapper and illustrated fallback were nested in a smaller cart grid image slot. | Dedicated bounded CartProductImage uses saved card image (main image for packs/fallback source), product background, object-contain, 128 × 128 container, 12 px padding, overflow protection and a bounded unavailable icon. No cart calculations, selection, quantities or checkout policies changed. |
| Password visibility | Shared customer Field always rendered type=password without a visibility control. | Independent hidden-by-default state per password/confirmation input, Eye/EyeOff buttons, type=button, accessible labels/pressed state, native keyboard behavior, explicit current-password/new-password autocomplete. Mode switching resets password visibility; backend auth unchanged. |
| Finder unavailable | The connected Supabase REST schema cannot find fragrance_finder_preferences; local public Finder returns HTTP 500 FINDER_SERVICE_ERROR. | Existing CMS product-ID resolver retained. No parallel hardcoded catalogue added. Recommendation presentation now uses actual saved description, raw fragrance profile/top notes, canonical variant price and availability. Six exact verified UUID assignments proposed separately; missing schema requires its own release decision. |
| Empty collections | Zero collection rows and zero product_collections rows, including inactive records. | Existing active-only public query and junction membership integration confirmed. Six exact proposed collections documented; no database records created. |
| No Build Your Own | Four definitions exist, all fixed; no configurable definition in any status. All four fixed definitions retain manual_available=false. | Existing builder and Admin workflow retained. One configurable definition proposed with minimum 2, null maximum, repeats, authoritative tester prices, no fixed-pack discount or parent physical stock. All 25 eligible variant identities recorded. |

Additional correction found during browser testing: canceling an initial pack lookup
when the normal catalogue finished loading could leave the wishlist loading flag set.
The resolved normal-product path now clears that flag.

## Exact files changed in this pass

Existing unrelated edits in the working tree were retained. These paths include only
the files edited for Pass 3; earlier uncommitted work in these files remains intact.

1. `frontend/src/pages/WishlistPage.tsx`
2. `frontend/src/pages/CartPage.tsx`
3. `frontend/src/components/products/ProductCard.tsx`
4. `frontend/src/components/products/CartProductImage.tsx` (new)
5. `frontend/src/components/testerPacks/TesterPackCard.tsx`
6. `frontend/src/components/account/AccountModal.tsx`
7. `frontend/src/components/home/FragranceFinder.tsx`
8. `frontend/src/services/productionMappers.ts`
9. `frontend/src/types/index.ts`
10. `frontend/tests/storefrontPass3Browser.test.mjs` (new)
11. `frontend/tests/support/variantBrowserHarness.mjs`
12. `docs/storefront-pass3-configuration-proposal.md` (new)
13. `docs/storefront-pass3-verification.md` (new)

The browser harness now accepts RF_BROWSER_CHANNEL and a 30-second launch timeout.
Its default remains bundled Chromium; this machine required RF_BROWSER_CHANNEL=chrome.
No browser dependency was installed or downloaded.

## Verification

Targeted frontend contracts/integration: **59 passed**, zero failed:

`node --test tests/fragranceFinder.test.mjs tests/collectionConsistency.test.mjs tests/adminCollectionContract.test.mjs tests/testerPackDiscovery.test.mjs tests/testerPackShopping.test.mjs tests/customerAuth.test.mjs tests/productVariants.test.mjs`

Final browser command (isolated localhost Vite with intercepted catalogue/auth/quote
fixtures; no real account creation, orders or catalogue writes):

`RF_BROWSER_CHANNEL=chrome node --test --test-concurrency=1 tests/storefrontPass3Browser.test.mjs tests/customerAuthBrowser.test.mjs tests/testerPackBrowser.test.mjs`

The five new tests cover desktop/tablet/mobile card geometry and cart containment,
Move/Remove and persistence, quantity and Select All, perfume/attar/tester and saved pack
presentation, password keyboard/independence/no submission, and all six proposed Finder
selections with canonical content, prices and detail URLs. Existing customer-auth and
ten tester-pack browser cases cover sign-up/sign-in, fixed/configurable details,
repeated selection, minimum-two and saved minimums, stock limits, pricing/cart/quote
integration, stale pack states and disabled ordering. Final result: **16 passed**, zero
failed (five new cases, one customer-auth case and ten discovery-pack cases).

Backend mock-based Finder and collection API tests: **12 passed**, zero failed:

`node --test server/tests/fragrance-finder-v1.test.js server/tests/admin-collections-v1.test.js`

An attempted direct invocation of tester-catalog-api.test.js was rejected before setup
by its native PostgreSQL harness guard (20 cases could not initialize). Its required
native acceptance runner/database was deliberately not started. These cases are not
reported as passed; applicable pack behavior was checked through frontend integration,
browser fixtures, source inspection and the existing read-only tester service.

TypeScript: `npx tsc -b` passed. Production: `npm run build` passed (existing large-chunk
advisory only). Git diff and explicit changed-file whitespace validation passed.

Initial browser automation service and bundled Chromium launch attempts timed out.
Installed Chrome recovered the browser workflow. Initial new test failures exposed
the wishlist loading flag and two test synchronization/label assumptions; those were
corrected and rerun. They are not counted as successful verification until passing.

## Actual localhost and catalogue checks

Read-only shared catalogue queries confirmed **77 of 77 Published**, no collections or
memberships, four fixed pack definitions and no configurable definition. Existing
TesterCatalogService.testers() confirmed all **25 individual 5 ml tester variants** are
public-eligible, currently effective PKR 300, stock 5 each. No writes were issued.

A fresh, isolated Chrome profile visited the actual `http://localhost:5173` storefront,
with non-GET/HEAD/OPTIONS network requests blocked. It saved Baraan to that profile's
local wishlist, moved it into that profile's local cart, and inspected 1440, 768 and
390 px layouts. Wishlist had no horizontal overflow; cart image boxes were 128 × 128,
object-fit=contain and geometrically contained at all three widths. The order summary
showed one selected unit, subtotal/total PKR 2,900 and shipping calculated at checkout.
The decoded saved Baraan card image was also visually inspected in the cart.

Local screenshots are in the existing ignored area:
`catalogue-import.local/storefront-pass3-20261129/`
(wishlist-1440/768/390.png, cart-1440/768/390.png and cart-debug.png).

## Pending approval

See storefront-pass3-configuration-proposal.md for exact Finder UUID assignments, six
collection descriptions/memberships/banner and SEO requirements, and the configurable
pack definition with 25 canonical component variant IDs. These missing configurations
were verified locally with fixtures; they are not visible live until approved and
created through the authorized Admin/release workflow. Images still need owner selection.

No migrations, Migration 012 edits, MEDIA_V2 activation, live uploads/deletions, inventory,
price, SKU, slug, publication, merchandising or ordering-setting changes occurred.
No real order, commit, push or deployment was performed.
