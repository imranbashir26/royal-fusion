# SEO metadata and route foundations

Implementation checkpoint: **5 December 2026, Asia/Karachi**. Implemented locally and verified with isolated fixtures. No connected metadata save, activation, migration, configuration change, service restart, commit, push or deployment occurred during implementation. The separately authorized local restart and connected read-only runtime checkpoint are recorded below. Release 015 and its guarded writer contract are unchanged.

This phase supplies a reusable **metadata policy**, not an HTML rendering or indexing release. It does not implement SSR, prerendering, a sitemap, robots.txt, server redirects, HTTP status handling, indexing headers or JSON-LD. Client eligibility is not evidence that Google has indexed a page or that social crawlers receive route-specific HTML.

## Policy and adapters

`shared/metadataPolicy.js` is framework-independent JavaScript with TypeScript declarations. It accepts owning public DTOs and explicit availability states, and returns:

```text
title, description, canonical, robots,
ogTitle, ogDescription, ogImage, ogType,
state: loading | ready | missing | unavailable,
source, eligible
```

It performs no fetch, mutation, DOM access, environment lookup or React operation. Future Express/server renderers can consume the same result after constructing validated public inputs and applying context-appropriate HTML escaping. No server rendering approach is selected by this phase.

`frontend/src/services/storefrontSeo.ts` is the compatibility/catalogue and Sanity adapter. The old optional caller-origin argument is ignored. The existing native Sanity resolver retains publication, pagination, canonical and noIndex semantics; `resolveSanityRouteMetadata` then supplies its result to the shared route policy. A canonical inconsistent with the approved origin fails closed rather than authorizing another host or falling back to legacy articles.

`metadataHead.ts` is the DOM adapter. It sets text/meta properties without HTML interpolation, replaces duplicate managed tags, clears absent canonical/images/descriptions and stale article/image auxiliary tags, and reports state/source/eligibility on `document.head.dataset`. `SeoManager` is mounted once above **both public and Admin routes**, with the existing blog integration and a small route-scoped pack-result provider. Layout effects update the head on navigation before browser paint; unmount resets to safe private metadata. This prevents public product/article metadata surviving into Admin/login or another unavailable route.

## Route matrix

| Route | Owner and ready metadata | Eligibility and non-ready handling |
| --- | --- | --- |
| `/` | Exact active static override → home-specific bundled title/description | Public canonical route eligible unless saved robots deny it; homepage metadata does not require a catalogue entity |
| `/shop` | Exact active static override → shop-specific defaults | Ready catalogue required; filters/search/sort are noindex with clean `/shop` canonical |
| `/collections` | Exact active static override → collections-specific defaults | Ready catalogue required; no individual collection route is introduced |
| `/attars` | Exact active static override → attar-specific defaults | Ready catalogue required |
| `/about` | Exact active static override → about-specific defaults | Public canonical route eligible unless saved robots deny it |
| `/contact` | Exact active static override → contact-specific defaults | Public canonical route eligible unless saved robots deny it; no copied business contact values |
| `/product/:slug` | Published, active normal/tester catalogue record; existing catalogue SEO fields → actual name/description/images | Requires ready catalogue and valid published slug; missing/unpublished is missing, read failure unavailable, initial request loading; no stale image/canonical |
| `/discovery-packs` | Bundled Discovery Pack listing metadata and existing list-request state | Ready public pack-list result required; unavailable/loading is noindex |
| `/discovery-packs/:slug` | Published, active public pack DTO; existing pack SEO fields → actual name/short/full description and pack imagery | Canonical slug eligible even when manual purchasing, global ordering or component stock prevents purchase |
| `/discovery-packs/:uuid` | Same owning pack record when available | Canonical points to its published slug; UUID alias is noindex, not a second landing identity |
| `/shop?category=…` | Existing category-owned SEO when populated | Noindex; canonical `/shop`; no static SEO duplication or approved category landing route inferred |
| `/shop?collection=…` | Existing collection-owned SEO when populated; collection takes deterministic precedence over category when both occur | Noindex; canonical `/shop`; membership/order/merchandising unchanged |
| Other search/filter/unknown query combinations | Appropriate route copy, without manufacturing a landing page | Noindex; clean known-route canonical. Explicit tracking keys are canonicalized away without disabling an otherwise eligible page |
| `/blogs`, including supported pagination | Existing native published Sanity listing adapter | Ready valid listing eligible; empty listing retains native noindex behavior and first-page canonical semantics; invalid/beyond-end/error behavior preserved |
| `/blogs/:slug` | Existing native Sanity article SEO/content/image adapter | Native noIndex honored; loading is non-indexable with native trusted canonical when valid; missing/unavailable suppress canonicals and stale article/image copy |
| `/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, `/returns-refunds` | Existing held static policy titles/descriptions | Existing content source/cutover unchanged. Canonical uses approved origin; this phase does not publish policy rewrites or unlock policy SEO edits |
| `/terms`, `/terms-of-service`, `/return-policy`, `/tester-packs` | Existing client aliases | Non-indexable alias metadata; known fixed aliases point to the established target. No server redirect added |
| `/tester-packs/:identifier` | Existing client redirect to Discovery Packs remains | Noindex during alias handling; target supplies its own eventual metadata |
| `/cart`, `/checkout/*`, `/wishlist`, `/admin/*`, private/auth/account families | Generic Royal Fusion metadata | Noindex,nofollow; no product/article canonical, description or image retained |
| Unknown, unsupported, malformed or unpublished identity | Safe missing metadata | Noindex, no canonical/image; no inherited home/product/article copy |

Trailing-slash variants use the known target canonical but are non-indexable aliases; case/encoded/unsupported identities do not silently create new indexable routes. Existing client navigation and route scroll behavior are preserved. `/collections/:slug` remains unsupported, not an invented collection detail page.

## Metadata precedence and content

### Six static pages

Each supported route has its own meaningful bundled title and description within the existing 70/160 limits. There is no cross-page home override fallback. A blank active field falls back to that route's bundled value; defaults are never persisted. Active exact title/description and Open Graph fields override the corresponding static defaults. Inactive or unproven-active rows are excluded by both public mapping and policy. An active row's empty image does not borrow an unrelated product's image.

Saved core robots directives are normalized conservatively, preserving noindex/nofollow even with capitalization/spacing differences. Unknown directives are non-indexable for review rather than silently becoming index,follow. No stored robots value is edited. A valid canonical override can only agree with the same approved route identity; invalid/foreign/legacy canonicals cannot alter the trusted output.

### Catalogue and packs

Normal product mapping now preserves actual `status` and `active` evidence from the existing published/active public query. The policy never infers publication from price, stock, variant availability or merchandising flags. No publication evidence means no indexable product identity. Published out-of-stock products remain eligible.

Entity metadata uses catalogue-owned SEO title/description when populated, then the actual name plus Royal Fusion and a concise actual short-description/full-description excerpt. It never uses static SEO rows or an unrelated homepage image for products/packs. Descriptions are converted to bounded plain text; existing database descriptions remain untouched. Images are validated HTTPS, credential-free references; supported root-relative existing `/assets/` or `/uploads/` references become absolute against the trusted origin, and paths escaping those prefixes are rejected. No URL probe, upload, ownership transfer, deletion or new media reference is performed.

The existing public pack hydration adds only optional read-only `seoTitle` / `seoDescription` from the already selected catalogue row. The Admin pack DTO remains unchanged. Older public responses without these fields remain compatible and use actual pack names/descriptions. No pack pricing, inventory, purchasing, component or definition logic is modified.

`RouteMetadataProvider` carries results from the **existing** listing/detail requests. It performs no additional fetch. Route-key/path checks and the existing detail-request sequence guard prevent late results from changing a different route's head. Separate loading/ready/missing/unavailable states are published without changing the pack builder or error/purchasing workflow. In the development StrictMode fixture, the original page request effect runs twice; this phase introduces no metadata-specific extra request.

### Sanity

The configured published-only public source, native draft/version exclusion, image validation, article canonical validation, pagination and noIndex remain the editorial authority. No Sanity schema, GROQ, document, token, permission or feature flag is changed. Legacy/prototype blog arrays are not treated as proof of a published article when the native authority is absent. Misconfigured native canonical origin is unavailable/non-indexable, with no alternate-domain or browser-origin fallback. Standalone prepared blog HTML code remains unchanged and disabled according to its existing release controls.

## Canonical rules

- Authoritative origin: **`https://royalfusion.vercel.app`**, reused from the approved shared Release 015 origin constant. No component hardcodes an independent domain.
- General canonical generation never uses `window.location.origin`, request Host/Origin headers, caller-supplied legacy origins or arbitrary metadata URLs.
- Only a resolved supported identity receives a canonical. Product and pack slugs must be validated public identities. UUID pack links use their owning record's slug canonical and remain non-indexable aliases.
- Private, unknown, missing and unavailable entity routes have no canonical. Loading entity data cannot establish a published canonical; native Sanity retains its existing trusted loading-route behavior.
- Search/filter query parameters are not indexable landing identities. Canonicals exclude query/hash except native validated Sanity listing pagination. Recognized tracking-only parameters are `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `gclid`, `fbclid`, `msclkid`.
- Native journal canonical output must agree with the same approved origin and exact route. Only existing valid listing pagination is retained; article queries keep the native invalid/noindex behavior.
- Host configuration and domains were not changed. A future official-domain move still requires separately approved coordinated database/server/public configuration and deployment work.

## Admin previews and readiness

The four-tab workspace remains intact. Its fallback preview uses the corrected resolver and actual loaded catalogue state, separately from saved/pending fields. The preview host is informational; current fallback and intended production canonicals now agree on the trusted origin even on localhost. Metadata state is visible in the fallback details. Saving still sends only dirty fields and the original per-page revision through Release 015; no new publication/robots/image controls exist.

Technical SEO marks the shared **client** route policy implemented and keeps initial HTML/rendering, robots.txt, sitemaps and structured data pending and Search Console unverified. It does not equate DOM metadata or an `eligible` flag with deployed crawler readiness.

## Focused verification

All API mutations used pre-existing isolated mocks where applicable; no connected metadata/catalogue/Sanity mutation or provider configuration was used. Browser fixtures intercept external requests and do not use the Owner profile or connected database. No checkout order or coupon redemption was placed.

- From `frontend`, `node --test tests/metadataFoundations.test.mjs tests/adminPhase3Integration.test.mjs tests/seoAdapter.test.mjs tests/blogIntegration.test.mjs tests/testerPackDiscovery.test.mjs`: **55 passed**. Includes ten new policy/DTO tests; six defaults and limits; active/inactive precedence; publication/out-of-stock rules; entity states/images; pack slug/UUID handling; filters/ownership; private/unknown/alias rules; unchanged held policy copy; conservative robots/canonicals; optional public pack SEO fields; original guarded editor contracts, native Sanity publication and pack/cart unit contracts.
- `RF_BROWSER_CHANNEL=msedge; node --test tests/metadataFoundationsBrowser.test.mjs`: **4 passed**. Actual App mounting, all six page heads, product→utility/Admin cleanup, duplicate/stale tag removal, direct Admin load, out-of-stock versus failed catalogue, filters/missing products, pack loading/missing/unavailable/UUID aliases and late response isolation. The delayed-pack test waits for an actual first request before navigating and accounts for the existing StrictMode request effect.
- `RF_BROWSER_CHANNEL=msedge; node --test --test-name-pattern="independent article detail|empty, missing|unavailable, rate|unpublish followed|rapid navigation|fixture client ignoring|noindex editorial|invalid enabled canonical" tests/blogBrowser.test.mjs`: **8 passed**. Real fixture GROQ/public DTOs, canonical/noIndex, unpublish, invalid/empty/error states, Portable Text/images and late/cancel-ignoring navigation behavior remain intact.
- `RF_BROWSER_CHANNEL=msedge; node --test --test-name-pattern="public SEO read|SEO workspace tabs" tests/adminPhase3Browser.test.mjs`: **2 passed**. Safe public metadata, inactive rows, trusted canonicals, retained workspace behavior and responsive tab/preview checks.
- Frontend TypeScript (`npx tsc -b --pretty false`) and `npm run build --workspace frontend`: **passed**. Vite emits its non-blocking existing large-chunk warning. No production deployment or hosting update followed.
- Scoped tracked/untracked diff validation: **passed**, using CRLF-aware whitespace rules. Release 015 and local environment/policy-control/intentional checkout-test fingerprints remain unchanged; root `vercel.json` remains intentionally deleted.

Initial failures were fixture/compatibility work, not connected runtime evidence: legacy public-mapper canonical sanitization was retained after a regression assertion; synthetic Sanity documents and their test configuration were aligned to the approved fixture origin; the late-pack fixture was made to wait for the held request and new alias acknowledgement. The final focused checks passed. No security assertion was bypassed and no live records were created to make tests pass.

## Changed files

Policy and data:

- `shared/metadataPolicy.js`, `shared/metadataPolicy.d.ts`
- `frontend/src/services/storefrontSeo.ts`
- `frontend/src/services/productionMappers.ts`, `frontend/src/types/index.ts`
- `frontend/src/services/publicTesterPacksApi.ts`
- `backend/server/services/testerCatalogService.js` — optional public SEO projection only

Runtime and preview:

- `frontend/src/App.tsx`
- `frontend/src/components/layout/SeoManager.tsx`
- `frontend/src/services/metadataHead.ts`, `frontend/src/services/RouteMetadataProvider.tsx`
- `frontend/src/pages/DiscoveryPacksPage.tsx`, `frontend/src/pages/TesterPackDetailsPage.tsx`
- `frontend/src/admin/AdminSeoSettingsPage.tsx`, `frontend/src/services/seoWorkspace.ts`

Verification/documentation:

- `frontend/tests/metadataFoundations.test.mjs`, `frontend/tests/metadataFoundationsBrowser.test.mjs`
- `frontend/tests/adminPhase3Integration.test.mjs`, `frontend/tests/adminPhase3Browser.test.mjs`
- `frontend/tests/blogIntegration.test.mjs`, `frontend/tests/support/blogFixtures.mjs`
- `docs/SEO_METADATA_FOUNDATIONS.md`, `docs/SEO_SETTINGS_ADAPTER.md`

## Remaining limitations and operational follow-up

1. **The authorized runtime restart is complete:** backend PID **21544** has loaded the optional public pack SEO projection. All five existing packs return empty string SEO fields and retain their existing business data. No metadata save was needed or performed.
2. Client metadata is verified in fixtures and the actual local browser, not newly deployed or crawler-observed initial HTML. SPA fallback HTTP 200/soft-404 behavior, response headers, server-side private-route exclusion, robots.txt and sitemap delivery remain unresolved deployment/rendering work.
3. No SSR, prerendering, structured data, automatic URL submission or Search Console metrics were implemented. Future renderers must consume the policy after validating owning DTOs and escape text/attributes correctly; this plain-text policy is not an HTML serializer.
4. Dedicated indexable category/collection landing URLs, server alias redirects, general normalization/redirect strategy and an eventual domain cutover remain unapproved. Current filter links stay usable and non-indexable.
5. Held policy metadata intentionally retains the previously documented shipping-threshold and remaining-volume wording until the coordinated policy-content/FAQ/SEO cutover. None of the four public policy content files was edited.
6. No static SEO rows were saved or activated. First live metadata operations, robots/publication/image ownership changes and runtime mutation/audit verification remain separately controlled. Ordering restrictions and disabled policy CMS/media V2 remain unchanged.

## Authorized local runtime checkpoint — 5 December 2026

**Verdict: GO for the local metadata-foundations runtime scope.** This is not approval for connected metadata saves, activation, deployment or crawler/indexing readiness. No application code, configuration, feature flags, business records or Sanity documents were changed. Only this document was updated in the runtime task. The earlier fixture tests/build were not rerun.

### Backend restart and sustained health

- Confirmed the actual existing Royal Fusion Node listener was PID **21280**, running `node server/index.js` from the existing `backend` directory. The guarded console helper sent an isolated Ctrl+C and confirmed the old process exited.
- Started its replacement independently of the verifier using hidden `Start-Process`, the same command, working directory and existing environment-loading configuration. New PID: **21544**. Exactly **one** listener on port **4177** was confirmed after startup and again after browser inspection.
- `/api/health` returned **HTTP 200** at **21:50:21, 21:50:27 and 21:50:33 PKT**, each with `status:ok`, `supabaseConfigured:true`, `supabaseConnectivity:healthy` and authentication configured. A final read-only check at **23:03:48 PKT** also returned HTTP 200 with healthy Supabase connectivity. The legacy `databaseProvider:json` label was not used as a connectivity verdict.
- Startup stderr remained **0 bytes**. No startup error was observed. The persistent backend remains running; no further restart is required for this checkpoint.

Operational evidence is outside Git:

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\metadata-foundations-20261205T164930Z\
  restart.json
  stop-result.json
  health.json
  backend.stdout.log
  backend.stderr.log
  packs-before.json
  packs-after.json
  pack-contract-verification.json
  readonly-inventories.json
  final-readonly-verification.json
```

### Public Discovery Pack response

`GET /api/v2/public/tester-packs?page=1&pageSize=100` returned **HTTP 200**, all **five** existing Published/active packs, and optional read-only `seoTitle`/`seoDescription` strings. Both fields are empty on every current pack, which correctly invokes the actual-name/description fallback. The configurable Build Your Own Discovery Pack and the four existing curated packs remain present.

Compared the public `data` before/after restart, excluding only the two new optional fields and volatile `pricingAt`/`validUntil`. Pricing, inventory/component details, definitions/revisions, publication, media and purchasing data were unchanged. All five retain `manualAvailable:false`, `orderingEnabled:false` and `purchasable:false`. No ordering/cart mutation was performed. An initial envelope comparison differed solely at the expected per-request `meta.requestId`; the corrected data comparison passed, without ignoring any business difference.

### Actual browser-rendered route matrix

Inspected the existing local app in the Royal Fusion Chrome profile using a temporary inspection tab and the existing authenticated Owner tab. Read actual rendered head tags; no intercepted fixtures, browser storage/cookie extraction, script-injected navigation, metadata saves or authentication bypass was used. All **14 requested representative routes** reached their expected final states.

Every ready public route below had one canonical, matching `og:url`, the trusted `https://royalfusion.vercel.app` origin, a nonempty route-appropriate description, and matching title/description Open Graph copy. No observed canonical or Open Graph URL used localhost. Static pages honestly have no saved sharing image; entity pages use their actual existing Cloudinary or Sanity image.

| Actual route | Observed title | Source / final state | Robots | Canonical / image |
| --- | --- | --- | --- | --- |
| `/` | Royal Fusion \| Perfumes, Attars & Discovery Packs | bundled / ready | index,follow | Trusted `/`; no image |
| `/shop` | Shop Perfumes & Fragrance Testers \| Royal Fusion | bundled / ready | index,follow | Trusted `/shop`; no image |
| `/collections` | Curated Fragrance Collections \| Royal Fusion | bundled / ready | index,follow | Trusted `/collections`; no image |
| `/attars` | Shop Attars \| Royal Fusion | bundled / ready | index,follow | Trusted `/attars`; no image |
| `/about` | About Royal Fusion \| Our Fragrance Story | bundled / ready | index,follow | Trusted `/about`; no image |
| `/contact` | Contact Royal Fusion \| Fragrance & Order Support | bundled / ready | index,follow | Trusted `/contact`; no image |
| `/product/baraan` | Baraan Men's Perfume \| Royal Fusion | catalogue / ready | index,follow | Exact trusted slug; actual image; `og:type=product` |
| `/product/arabian-nights-attar` | Arabian Nights Attar 12 ml \| Royal Fusion | catalogue / ready | index,follow | Exact trusted slug; actual image; `og:type=product` |
| `/discovery-packs/build-your-own-discovery-pack` | Build Your Own Discovery Pack \| Royal Fusion | pack / ready | index,follow | Exact trusted slug; actual image; `og:type=product` |
| `/blogs/how-to-choose-the-perfect-perfume` | How to Choose the Perfect Perfume \| Royal Fusion | sanity / ready | index,follow | Exact trusted article slug; actual Sanity image; `og:type=article` |
| `/shop?best=true` | Shop Perfumes & Fragrance Testers \| Royal Fusion | bundled / ready | noindex,follow | Clean trusted `/shop`; previous entity image cleared |
| `/cart` | Royal Fusion | private / ready | noindex,nofollow | No canonical, description, image or `og:url` |
| `/admin/seo` | Royal Fusion | private / ready | noindex,nofollow | No canonical, description, image or `og:url` |
| `/seo-runtime-unknown-page` | Not found: Page \| Royal Fusion | route / missing | noindex,follow | No canonical, description, image or `og:url` |

Static/filter/private/unknown routes have `og:type=website`. Entity descriptions were actual owning content: Baraan's fresh woody-spicy description; the attar's 12 ml/Santal 33 description; the pack's approved short description; and the published article's actual SEO description.

In-app navigation confirmed stale image/copy cleanup: attar → filtered Shop cleared the attar image, and published article → Cart cleared article description/image/canonical/URL. Admin's rendered head was separately confirmed clean in the existing Owner tab. Pack loading was observed as `loading`, non-indexable, without the preceding perfume canonical/image; it then became the correct published pack. Article loading retained its native trusted route canonical while non-indexable and cleared the previous pack image, then became the published article. Browser inspection reported no captured error/warning logs at completion.

One initial Shop readiness wait timed out during fresh catalogue loading; a follow-up showed the ready catalogue, correct metadata and no captured browser errors. Subsequent checks used actual in-app links and route-specific readiness. This transient observation did not require source/configuration changes or a second backend restart. Missing/unavailable unpublished-entity scenarios were not manufactured against shared data; their prior isolated checks remain documented above.

### Guarded SEO access and empty inventories

- Service-role REST OpenAPI discovery returned **HTTP 200** and advertised both `seo_snapshot_015` and `update_seo_page_015` with POST. The connected writer was **not invoked**; no schema-cache reload was performed.
- The existing Owner session successfully opened the protected SEO workspace and retrieved `GET /api/v1/admin/seo` through the existing frontend proxy. The successful JSON response and backend successful-GET logging confirmed the authenticated runtime contract: **HTTP 200**, `contractVersion:15`, `canonicalOrigin:https://royalfusion.vercel.app`, `writeAccess.enabled:true`, `writeAccess.code:RELEASE_015_READY`.
- All six ordered page identities matched their immutable routes: home, shop, collections, attars, about and contact. Each had empty editable metadata, null protected values/timestamp, and a valid absent revision `{contractVersion:15,pageKey,routePath,state:"absent",token:null}`. Overview displayed six supported/unsaved pages and zero saved/active pages, with no pending edits. No field was edited or saved. The earlier session-access limitation in the adapter's historical checkpoint does not apply to this successful browser session.
- Anonymous GET remained **HTTP 401**, with `Cache-Control:no-store`.
- Connected service-role REST **HEAD** exact counts returned **0 SEO records** and **0 SEO-related audit records**, HTTP 200 both initially and finally. Audit scope: `resource='seo_settings' OR action LIKE 'seo.%' OR permission_key='seo.manage'`. Only counts were retrieved; no SQL or private audit payload extraction was used.

### Preservation and limits

Release 015 SHA-256 remains **`d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1`**. Backend environment, frontend local environment, shared policy controls and the intentional checkout-test fingerprints match the pre-restart values. Policy Studio editing/public delivery remain false; media V2 remains disabled; ordering restrictions remain evidenced in all pack responses. The intentional root `vercel.json` exclusion remains untouched.

No critical runtime verification failed. The runtime GO covers the loaded local DTO, guarded read access and actual client-rendered metadata only. Initial HTML/crawler delivery, deployment HTTP statuses/redirects, sitemap, robots.txt, structured data, production hosting behavior and Google indexing remain outside this checkpoint and are not asserted ready. No SSR or prerendering was introduced. Connected SEO save/activation and the coordinated policy cutover remain unauthorized and pending their own approvals.
