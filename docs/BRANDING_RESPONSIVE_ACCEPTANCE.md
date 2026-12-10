# Branding and responsive acceptance — 10 December 2026

## Scope and source checkpoint

Work is local on `codex/branding-responsive-20261210`, based on merged main
`b4cb10850a15cb78e17bce4602861813f3abbbc0` (tree
`1d9b3586e1fd595c5e63d8c0ce138794af854878`). The original checkout and its
uncommitted checkout-test change and root `vercel.json` deletion are preserved.
No commit, push, merge, deployment, database mutation or configuration change is
part of this task.

Authorized read-only dashboard inspection found:

| Surface | Observed release |
| --- | --- |
| GitHub remote main | `b4cb10850a15cb78e17bce4602861813f3abbbc0` |
| Belmo live deployment | `b4cb108`, Running; public `/api/health` HTTP 200, Supabase connectivity healthy |
| Vercel production | **`d671e05`**, Ready; production storefront HTTP 200 |

The Vercel frontend is therefore older than the approved merged source. This
report's corrected UI acceptance applies to the local branch and its production
build, not to an already deployed corrected website. Hosting was left unchanged.

## Branding

- The original source is `frontend/src/assets/brand/logo.png`, 500 × 500,
  SHA-256 `8b246c1df2578844a356df3bf838ab791f8cc5238a9d0ac4c86d9e2d5591cbb9`.
  It is unchanged. Favicon derivatives isolate the existing emblem above the
  wordmark (source rectangle x39–460, y96–391), preserve its aspect ratio and
  gradients, and center it with padding. No substitute crown or traced logo is used.
- SVG favicon contains the losslessly embedded emblem raster; it is **not** a
  newly invented vector master. PNG sizes are 16/32px; ICO contains 16/32/48px;
  Apple Touch Icon is 180px. HTML references use these matching brand assets.
- The WhatsApp glyph is the unmodified **Digital_Glyph_Green_RGB_2026.svg** from
  [Meta's official WhatsApp Brand Resource Center](https://www.meta.com/brand/resources/whatsapp/whatsapp-brand/),
  downloaded 10 December 2026. Copied asset SHA-256:
  `f7b1311db718533e671645f57cd94b92f0e006e61d7e6581a80675fc5a478fc4`.
  Its official green, shape and proportions remain intact, with clear space on a
  white contact button. The configured number, message, external destination and
  accessible contact label remain unchanged. No order automation was introduced.
  The Apple icon uses the existing cream background so transparent pixels do not
  become an unintended dark background on home screens.

## Method and boundaries

The responsive harness uses the installed Playwright/Vite infrastructure and the
actual React application, routes, components and CSS. Synthetic public DTOs and
authenticated Owner/customer fixtures reuse the existing focused test contracts.
All business API requests are intercepted. Record mutations are rejected; these
checks do not submit orders, Admin saves, contact messages or reviews. Existing
Google font resources are used (locally cached during the run for deterministic
typography). Browser binaries are Playwright's official pinned builds; no package,
lockfile or application dependency was changed.

Requested widths: **320, 360, 375, 390, 414, 430, 480, 768, 820, 1024, 1280,
1366, 1440, 1920, 2560 CSS pixels**. The route matrix uses 900px height and an
additional 320px short-landscape height at widths through 1024px. Checks cover
document overflow, controls extending beyond the viewport, uncontained content,
runtime errors, route content and unmapped fixture requests. Intentional contained
horizontal table scrolling is distinguished from page overflow. Screenshots
supplement geometry checks; geometry alone does not prove visual correctness.

This is responsive browser-engine acceptance, not a claim of universal device
compatibility. Physical iOS/Android keyboards, notches, browser chrome and assistive
technologies require real-device checks; CSS safe-area behavior and reduced-height
layouts can be checked locally but do not replace that evidence.

## Confirmed corrections

1. Admin Login's implicit grid minimum widened the form to 364px on a 320px
   viewport. A shrinkable grid track/form and responsive padding contain it.
2. The populated cart's implicit grid and unwrapped quantity/removal row retained
   a 325px minimum, clipping Remove controls. Explicit shrinkable tracks and
   wrapping actions eliminate the overflow without hiding it.
3. Search input intrinsic width compressed the search and close icons at 320px.
   The input now shrinks, icons retain their dimensions, and results scroll within
   the available dynamic viewport height.
4. Floating contact/mobile shortcuts now respect safe-area spacing and hide during
   dialogs and mobile form entry; WhatsApp is omitted on cart/checkout routes to
   leave purchasing controls unobstructed. Mobile quick actions have 44px targets.
5. A closed mobile Admin sidebar remained keyboard-focusable at x=-244px. It is
   now hidden from focus while collapsed, with normal desktop visibility retained.
6. Search, cart, Shop filters and the mobile Admin sidebar contain keyboard focus,
   support Escape, restore the opener and prevent background scrolling. Opener
   tracking accounts for WebKit's pointer-focus behavior. Mobile navigation and
   filter/sidebar drawers close when entering their desktop breakpoints, releasing
   scroll locks instead of leaving a hidden modal active.
7. The configurable pack's fixed action bar overlapped mobile quick navigation
   at 320px and the floating contact button at 768px. It now sits above the
   navigation, wraps when necessary and reserves its measured height in the
   layout. The obsolete additional 96px spacer was removed. Short landscape
   viewports retain the equivalent in-flow summary/action instead of duplicating
   a fixed bar over the page. Prices, selection limits and purchasing guards are
   unchanged.
8. The customer account panel now locks background scrolling and contains its
   scrolling body, including shorter landscape viewports.
9. Footer screenshots exposed the contact widget covering the copyright line.
   The widget is now suppressed while the footer is visible; existing footer
   contact links remain available. Its configured WhatsApp destination is unchanged.

No additional overflow hiding was added to conceal these layout defects. Existing
page overflow styles remain; the geometry checks inspect children as well as the
document width, which exposed the cart defect despite those pre-existing styles.

## Verification results

The completed route matrix has **52 route states × 25 layouts × 3 engines =
3,900 measurements**. The interactive matrix has **61 states × 25 layouts × 3
engines = 4,575 measurements**. All 8,475 retained measurements passed document
width, uncontained content, clipped controls and applicable floating-widget checks.
All requested widths are represented exactly once per measured layout; the extra
ten layouts are short-landscape checks. Earlier failed diagnostic attempts are
not counted as passing evidence. Lazy-page readiness was corrected to await main
content rather than a footer heading, and affected routes were rerun. Shop
interaction checks await rendered filtered results, and footer checks scroll
instantly to avoid measuring mid-smooth-scroll positions.

| Browser engine | Actual version | Route matrix | Interactive matrix |
| --- | --- | --- | --- |
| Chromium | 151.0.7922.34 | 1,300 PASS | 1,525 PASS |
| Firefox | 153.0 | 1,300 PASS | 1,525 PASS |
| Playwright WebKit on Windows | 26.5 | 1,300 PASS | 1,525 PASS |

Interactive coverage includes all seven Product editor tabs, four Collection tabs,
four Coupon tabs, five Campaign tabs, six Store Settings tabs and four SEO tabs;
Category editor sections; fixed/configurable pack editors; collection banner and
membership previews; review, contact, customer, testimonial and Finder details;
sign-in, registration, customer profile, My Orders and receipt panels; search,
populated cart and filter drawers; all six storefront Finder choices; a selected
configurable pack; and a 25-row Products table. The desktop Products header was
confirmed sticky beneath the actual 76px Admin header in all three engines.

Nine existing targeted browser regressions passed: FAQ anchor navigation, product
gallery containment, unavailable cart/drawer/checkout lines, five storefront
wishlist/password/Finder cases and the My Orders/receipt/tab-switching case.
These use existing isolated fixtures; none repeats the full checkout acceptance.

Final consolidated branding/interaction run: **21 tests PASS, 0 failures** in
`branding-final.log`. This includes the finished footer-aware WhatsApp suppression
at 320/768/1440/2560px in all three engines, plus favicon fetch/MIME/decode from
development and local production-preview servers. The final footer screenshot was
visually inspected: copyright and contact information are unobstructed.

Frontend TypeScript and production build passed through `npm run build --workspace
frontend` (`tsc -b && vite build`); see `build-final.log`. The existing large-chunk
advisory is nonfatal. Scoped diff validation passed. No audit, matrix, regression
or successful build was repeated after the Owner's resume instruction; existing
completed logs were collected. No responsive harness process remains running.

**Final status: PASS for the documented local responsive/branding scope.**
Production deployment and physical-device certification are not included. Existing
ordering, confirmation dispatch, SEO/publication, policy CMS and media controls
were not activated or reconfigured. Backend/shared code, database contracts,
dependency manifests and both intentional Git exclusions remain untouched.

## Evidence and limitations

Raw JSON, logs and screenshots are outside Git in
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/`.
The `after-<engine>-matrix.json` and `after-<engine>-overlays.json` files retain
each viewport's measurements. `frontend/tests/responsive/` contains the opt-in
reproduction harness. These suites are not silently added to mandatory CI.

| Correction | Before | After |
| --- | --- | --- |
| Admin Login, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/admin-login-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-admin-login-320.png) |
| Populated cart, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/cart-populated-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-cart-320.png) |
| Search overlay, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/search-overlay-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-search-overlay-320.png) |
| Pack controls/navigation, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/configurable-pack-nav-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-configurable-pack-320.png) |
| Pack controls/contact, 768px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/configurable-pack-nav-768.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-configurable-pack-768.png) |
| Official contact artwork, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/home-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-home-320.png) |
| Footer copy clearance, 320px | [Before](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/before/footer-whatsapp-320.png) | [After](C:/Users/DCS/AppData/Local/RoyalFusion/runtime/responsive-branding-20261210/after/chromium-footer-320.png) |

Representative screenshots were visually inspected alongside automated geometry,
including small-screen editors, dashboard, cart, search, pack builder and footer.
Not every screenshot is a separately performed manual visual review. The original
closed-sidebar keyboard defect is recorded in `before/admin-keyboard.json`.

Private and populated mutation-related views use synthetic identities and records,
not connected administrative writes. Dynamic route examples do not prove every
catalogue record/content permutation. A read-only public pack response supplied
the actual Build Your Own name, descriptions and existing photography for its
presentation fixture; the API currently reports minimum 3 / maximum 9 and manual
availability false, while its existing description says at least two. Those
business values/content were preserved rather than silently corrected by a UI task.

No real-device iOS/Android, older browser versions, screen-reader session, actual
mobile keyboard or physical safe-area behavior was tested. Windows WebKit is not
a claim of real Safari certification. Authentication, mutation/security acceptance,
live order submission and database integrity suites are outside this UI scope.
The deployed frontend remains older than this branch; no production corrected-UI
claim is made. The build's existing >500kB chunk advisory remains; no performance
refactor was introduced.

## Page-wise route results

All rows below passed the documented width/layout matrix in all three engines.
Account/login/registration and remaining editor states are listed in interactive
coverage above; they are modals rather than additional public routes. The success
route includes its safe no-confirmation state; populated receipts use fixtures.

| Page / state | Route | Chromium / Firefox / WebKit |
| --- | --- | --- |
| home | `/` | PASS |
| best-sellers | `/shop?best=true` | PASS |
| perfume | `/product/baraan` | PASS |
| attar | `/product/attar-fixture` | PASS |
| collections | `/collections` | PASS |
| discovery-packs | `/discovery-packs` | PASS |
| fixed-pack | `/discovery-packs/signature-trio-discovery-set` | PASS |
| attars | `/attars` | PASS |
| journal | `/blogs` | PASS |
| article | `/blogs/latest-article` | PASS |
| about-faq | `/about#faqs` | PASS |
| contact | `/contact` | PASS |
| wishlist | `/wishlist` | PASS |
| cart | `/cart` | PASS |
| checkout | `/checkout` | PASS |
| checkout-success | `/checkout/success` | PASS |
| privacy | `/privacy-policy` | PASS |
| terms | `/terms-and-conditions` | PASS |
| shipping | `/shipping-policy` | PASS |
| returns | `/returns-refunds` | PASS |
| terms-alias | `/terms` | PASS |
| terms-service-alias | `/terms-of-service` | PASS |
| returns-alias | `/return-policy` | PASS |
| packs-alias | `/tester-packs` | PASS |
| not-found | `/not-a-real-page` | PASS |
| admin-login | `/admin/login` | PASS |
| admin-dashboard | `/admin/dashboard` | PASS |
| admin-reports | `/admin/reports` | PASS |
| admin-products | `/admin/products` | PASS |
| admin-categories | `/admin/categories` | PASS |
| admin-collections | `/admin/collections` | PASS |
| admin-tester-packs | `/admin/tester-packs` | PASS |
| admin-fragrance-finder | `/admin/fragrance-finder` | PASS |
| admin-orders | `/admin/orders` | PASS |
| admin-orders-90000000-0000-4000-8000-000000000001 | `/admin/orders/90000000-0000-4000-8000-000000000001` | PASS |
| admin-customers | `/admin/customers` | PASS |
| admin-coupons | `/admin/coupons` | PASS |
| admin-banners | `/admin/banners` | PASS |
| admin-blogs | `/admin/blogs` | PASS |
| admin-testimonials | `/admin/testimonials` | PASS |
| admin-reviews | `/admin/reviews` | PASS |
| admin-contact-messages | `/admin/contact-messages` | PASS |
| admin-settings | `/admin/settings` | PASS |
| admin-seo | `/admin/seo` | PASS |
| admin-editable-pages | `/admin/editable-pages` | PASS |
| admin-users | `/admin/users` | PASS |
| filtered-shop | `/shop?category=attars&sort=Price%20Low%20to%20High&q=Amber` | PASS |
| tester | `/product/tester-fixture` | PASS |
| configurable-pack | `/discovery-packs/bespoke-discovery-set` | PASS |
| build-your-own | `/discovery-packs/build-your-own-discovery-pack` | PASS |
| shop | `/shop` | PASS |
| pack-alias | `/tester-packs/signature-trio-discovery-set` | PASS |

## Exact modified and added files

No files were deleted. All changes are confined to the following files in the
separate worktree:

- `PROJECT_CONTEXT.md`
- `frontend/index.html`
- `frontend/public/favicon.svg`
- `frontend/src/admin/AdminLayout.tsx`
- `frontend/src/admin/AdminLoginPage.tsx`
- `frontend/src/components/account/AccountModal.tsx`
- `frontend/src/components/layout/CartDrawer.tsx`
- `frontend/src/components/layout/FloatingWhatsApp.tsx`
- `frontend/src/components/layout/Layout.tsx`
- `frontend/src/components/layout/MobileBottomBar.tsx`
- `frontend/src/components/layout/Navbar.tsx`
- `frontend/src/components/layout/SearchOverlay.tsx`
- `frontend/src/components/testerPacks/ConfigurablePackBuilder.tsx`
- `frontend/src/pages/CartPage.tsx`
- `frontend/src/pages/ShopPage.tsx`
- `docs/BRANDING_RESPONSIVE_ACCEPTANCE.md`
- `frontend/public/apple-touch-icon.png`
- `frontend/public/favicon-16.png`
- `frontend/public/favicon-32.png`
- `frontend/public/favicon.ico`
- `frontend/src/assets/icons/whatsapp-official.svg`
- `frontend/src/components/layout/FloatingWhatsApp.css`
- `frontend/src/components/testerPacks/ConfigurablePackBuilder.css`
- `frontend/src/hooks/useDialogFocus.ts`
- `frontend/tests/responsive/audit.mjs`
- `frontend/tests/responsive/branding.test.mjs`
- `frontend/tests/responsive/fixtures.mjs`
- `frontend/tests/responsive/geometry.mjs`
- `frontend/tests/responsive/harness.mjs`
- `frontend/tests/responsive/overlays.mjs`
