# Royal Fusion — SEO Settings read-only assessment

Assessment date: **5 December 2026, Asia/Karachi**. Status: **assessment complete; implementation and indexing activation not authorized**.

## 1. Scope, evidence and decision

The existing SEO module is a working, narrowly scoped static-page editor, not an Integration Pending placeholder. Its database, protected API and client metadata adapter can be reused. It is not a complete technical SEO system. Improving the editor alone will not fix initial HTML, HTTP status codes, sitemap delivery, private-route indexing or canonical-domain consistency.

No rendering architecture is selected by this assessment. Keep catalogue metadata in Supabase catalogue records and article metadata in Sanity. Reuse `seo_settings` for supported static pages; keep policy metadata changes coordinated with the separately approved policy-content cutover. Store Settings Release 014 does **not** govern SEO writes.

Evidence classifications used below:

- **Repository:** current source and migration definitions, including uncommitted work. Establishes intended behavior, not deployed database security or deployed application parity.
- **Connected read:** GET/SELECT-only Supabase REST reads, using existing server configuration without printing credentials. Establishes returned data and advertised column shape, not complete PostgreSQL privileges or policies.
- **HTTP:** anonymous GETs against the existing local services, temporary Vercel origin and existing custom-domain site. Establishes those responses at assessment time, not search-engine indexing status.
- **Resolver probe:** isolated invocation of the actual metadata resolver with synthetic in-memory inputs. No business records or files were changed by these probes.

Read project context, Phase 3 SEO documentation, current Blogs integration documentation, policy preparation/security controls, release ACL hardening documents and the latest Store Settings checkpoint. The root project context still describes several old prototype capabilities, including Newsletter; current code and later module documents take precedence. No development handoff or applicable AGENTS file was found in the repository.

### Evidence index

| ID | Primary local evidence |
| --- | --- |
| E1 | [Initial HTML](</D:/Web-Dev-Projects/Royal Fusion/frontend/index.html:1>), [browser entry point](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/main.tsx:1>) |
| E2 | [SeoManager](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/components/layout/SeoManager.tsx:7>), [static/public/blog resolvers](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/services/storefrontSeo.ts:6>) |
| E3 | [Storefront loading and fallbacks](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/services/storefrontService.ts:1>), [Supabase public SEO read](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/services/supabaseStorefrontService.ts:1>), [catalogue mappers](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/services/productionMappers.ts:1>) |
| E4 | [SEO page wrapper](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/admin/AdminSeoPage.tsx:1>), [functional editor](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/admin/AdminPhase3Pages.tsx:78>), [Admin API client](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/services/adminPhase3Api.ts:23>) |
| E5 | [Protected routes](</D:/Web-Dev-Projects/Royal Fusion/backend/server/routes/adminPhase3V1.js:11>), [request schema](</D:/Web-Dev-Projects/Royal Fusion/backend/server/schemas/adminPhase3.js:32>), [SEO service](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/adminPhase3Service.js:146>), [audit implementation](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/adminPhase3Service.js:28>) |
| E6 | [Migration 002 SEO table](</D:/Web-Dev-Projects/Royal Fusion/backend/supabase/migrations/002_launch_schema_foundation.sql:515>), [RLS](</D:/Web-Dev-Projects/Royal Fusion/backend/supabase/migrations/002_launch_schema_foundation.sql:1325>), [release 004 existing-object hardening](</D:/Web-Dev-Projects/Royal Fusion/backend/supabase/release-migrations/004_pre013_legacy_acl_hardening.sql:95>), [release 005 future-table defaults](</D:/Web-Dev-Projects/Royal Fusion/backend/supabase/release-migrations/005_post014_browser_default_acl_hardening.sql:367>) |
| E7 | [Public/Admin routes](</D:/Web-Dev-Projects/Royal Fusion/frontend/src/App.tsx:1>), [Vercel routing file](</D:/Web-Dev-Projects/Royal Fusion/frontend/vercel.json:1>), [Vite development routing](</D:/Web-Dev-Projects/Royal Fusion/frontend/vite.config.ts:1>) |
| E8 | [Blog activation gates](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/blogActivation.js:42>), [public Sanity queries](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/sanityBlogQueries.js:1>), [published client](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/sanityBlogSource.js:1>), [blog schema](</D:/Web-Dev-Projects/Royal Fusion/sanity/schemas/blogPost.ts:1>) |
| E9 | [Prepared HTML metadata renderer](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/blogHtmlRenderer.js:126>), [HTML route/status handling](</D:/Web-Dev-Projects/Royal Fusion/backend/server/routes/blogHtml.js:1>), [blog sitemap implementation](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/blogSitemap.js:1>) |
| E10 | [Canonical administrator authorization](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/adminAuthorizationService.js:1>), [Origin/CSRF middleware](</D:/Web-Dev-Projects/Royal Fusion/backend/server/middleware/authSecurity.js:1>), [server registration/rate limit](</D:/Web-Dev-Projects/Royal Fusion/backend/server/index.js:1>) |
| E11 | [Current media cleanup/reference checks](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/productMediaAdminService.js:423>), [disabled media V2 checks](</D:/Web-Dev-Projects/Royal Fusion/backend/server/services/productMediaV2Service.js:214>) |
| E12 | [Fixed policy identities and release holds](</D:/Web-Dev-Projects/Royal Fusion/shared/policyPages.js:1>), [prepared policy schema](</D:/Web-Dev-Projects/Royal Fusion/sanity/schemas/policyPage.ts:1>), [latest Store Settings checkpoint](</D:/Web-Dev-Projects/Royal Fusion/docs/STORE_SETTINGS_ADAPTER.md:1>), [Blogs checkpoint](</D:/Web-Dev-Projects/Royal Fusion/docs/BLOGS_JOURNAL_INTEGRATION.md:1>) |

## 2. Existing functionality matrix

| Capability | Existing implementation | Current limitation / evidence |
| --- | --- | --- |
| Static-page SEO editing | Protected six-route editor, six editable metadata fields | No overview, search, effective-source display, live search/social preview, dirty-state protection or modern tabbed interface. E4–E5. |
| Static SEO storage | Supabase `public.seo_settings` | Connected service-role SELECT returned **0 records**, including inactive records. No SEO audit entries currently exist for resource `seo_settings`. |
| Public static SEO | Active-row browser SELECT; fixed ten-path allowlist | Policies are readable but not editable through the six-key API. Their bundled title/description currently override stored values. E2–E3. |
| Product SEO | `products.seo_title` / `seo_description`, mapped to normal product pages | 78 connected products; **73 have both fields populated**. Five tester packs have neither and use a separate detail flow with no pack metadata resolver. |
| Category SEO | Existing catalogue fields/editor and mapper | Four categories, **0 populated SEO titles/descriptions**. Resolver recognizes category query filters on `/shop`, not standalone category pages. |
| Collection SEO | Existing catalogue fields/editor and mapper | Six collections, **6 populated SEO titles/descriptions**. Membership landing links use `/shop?collection=…`; canonical currently collapses to `/shop`. |
| Sanity article SEO | Native published-only adapter, title/description/canonical/noIndex/OG image | Existing local public endpoint returned **1 published article**. No duplicate article editor should be added to SEO Settings. Draft totals were not freshly queried in this assessment. E8. |
| Canonical handling | General CSR resolver plus separately configured blog resolver | Non-blog canonical uses browser origin; blogs use the approved configured origin. No initial canonical in observed Vercel HTML. E2. |
| Robots controls | Static table `robots` and `active`; Sanity article `noIndex` | Static Admin preserves but cannot edit robots/activation. Reserved routes have no shared noindex policy. There is no functional robots.txt on the assessed Vercel origin. |
| Social metadata | CSR OG title/description/image; prepared blog HTML adds richer OG fields | Initial SPA HTML has no OG tags; no implemented Twitter card metadata found. HTML blog renderer remains disabled. E1–E2, E9. |
| Sitemap | Bounded, published-only blog sitemap factory exists | Local flag disabled and endpoint 404 on Express. No general static/product/category/collection/pack sitemap or sitemap index found. E9. |
| Structured data | No applicable JSON-LD generator found | No Product, Organization, BreadcrumbList or Article JSON-LD in the inspected application sources/renderers. OG article tags are not Article structured data. |
| Search Console | No application integration found | No verification file/meta tag or reporting API integration found in the new storefront repository. DNS verification, property ownership and indexing reports remain unverified. |

### Connected metadata inventory

The REST schema advertises all 14 expected SEO columns and their defaults. Anonymous SEO SELECT succeeded and returned an empty array, matching the privileged empty-table read. An empty result **does not prove** that inactive rows would be denied, nor that write privileges are absent.

The five published products without SEO fields are `build-your-own-discovery-pack`, `fresh-essentials-pack`, `floral-elegance-pack`, `dark-signature-pack` and `royal-discovery-pack`. These are Discovery Packs; do not add their metadata to static SEO rows as a workaround.

The local JSON prototype still has two SEO records: `/` (`seo-home`) and `/shop` (`seo-shop`), with prototype titles/descriptions and a relative bundled OG image. These are not Supabase SEO records. The current storefront explicitly assigns its canonical public SEO read to the merge in each data branch, so these prototype entries do not establish the current static SEO source. Bundled `fallbackStorefrontData.seo` is empty.

The existing published article is `/blogs/how-to-choose-the-perfect-perfume`, with SEO title **How to Choose the Perfect Perfume | Royal Fusion**, a populated description, `noIndex: false`, no separate OG override, and canonical `https://royalfusion.vercel.app/blogs/how-to-choose-the-perfect-perfume`. Its validated featured image supplies the OG fallback in the enabled public blog resolver. No article was changed.

## 3. Route and metadata inventory

### Static routes

All six editable routes currently have **no saved Supabase SEO record**. Generic fallback title is `Royal Fusion | Luxury Perfumes in Pakistan`. Without an exact/home SEO record, the general resolver's description is empty on these six routes; initial HTML instead contains the shared prototype description. These are distinct initial/client states, not six separately configured metadata records.

| Public route | Static API key / editing | Metadata source today |
| --- | --- | --- |
| `/` | `home`, editable | Exact active SEO row, otherwise generic resolver fallback; currently fallback |
| `/shop` | `shop`, editable | Category/collection query-selected catalogue SEO when populated; otherwise static exact/home fallback |
| `/collections` | `collections`, editable | Static exact/home fallback; not an individual collection route |
| `/attars` | `attars`, editable | Static exact/home fallback; category metadata is not automatically applied to this route |
| `/about` | `about`, editable | Static exact/home fallback |
| `/contact` | `contact`, editable | Static exact/home fallback; does not derive its description from saved Contact settings |
| `/privacy-policy` | Public metadata allowlist only | Bundled policy title/description take precedence over stored title/description; static policy content remains selected |
| `/terms-and-conditions` | Public metadata allowlist only | Same policy precedence limitation |
| `/shipping-policy` | Public metadata allowlist only | Bundled shipping metadata still says “strictly over PKR 5,000”; coordinated correction remains held |
| `/returns-refunds` | Public metadata allowlist only | Bundled metadata still says “97–98% perfume remaining”; coordinated correction remains held |

The public static allowlist is exactly these ten paths. The API's six keys are fixed independently; arbitrary paths, policy keys and unknown input fields are rejected by the protected writer. The four prepared Sanity policy documents contain route/title/effectiveDate/body, **not a second SEO settings object**. Future policy content activation must not silently transfer metadata ownership to an unsupported schema.

### Dynamic, utility and alias routes

| Route / family | Existing behavior | Required SEO decision, not an implemented change |
| --- | --- | --- |
| `/product/:slug` | Matches normal catalogue product; uses its SEO fields and image after fetch. Unknown/unpublished/missing product gets generic metadata with index,follow. | Use actual publication/availability state; distinguish missing/loading/unavailable; true 404/noindex where appropriate. Do not infer indexability solely from stock. |
| `/shop?category=…` | Category name or slug lookup can supply title/description; query removed from canonical. | Decide approved indexable category landings versus ordinary filters. Avoid generating duplicate static records for catalogue categories. |
| `/shop?collection=…` | Collection SEO applied; legacy `royal-collection` alias maps to `royal-fusion-originals`; canonical removes query. | Decide stable collection landing identity before sitemap inclusion. Current Admin illustrative `/collections/{slug}` URL is not a registered public detail route. |
| Other shop filters/search/sort | Resolver ignores these values and strips them from canonical. | Preserve useful discovery; define noindex/canonical rules for internal search and filter combinations. No blanket indexable URL enumeration. |
| `/discovery-packs`, `/discovery-packs/:slugOrId` | Separate pack API/page; no corresponding general SEO resolver branch or static API key | Catalogue-owned pack SEO, canonical slug rather than UUID where supported, and unavailable/not-found behavior need integration. |
| `/tester-packs`, `/tester-packs/:slugOrId` | React Navigate aliases to Discovery Packs | Client navigation is not an HTTP 301/308. Plan server redirects, preserving valid targets, only in a separately approved deployment change. |
| `/blogs` | Enabled Sanity resolver has listing title/description and explicit ready/error indexability. Supported page/pageSize affect canonical. | Preserve valid pagination identities and error behavior; extend sitemap scope only under a reviewed eligibility plan. |
| `/blogs/:slug` | Enabled adapter uses Sanity SEO, native published state and validated origin/image. Invalid/not-found/unavailable states are noindex and suppress canonical. | Reuse this authority. Missing article HTTP status is still SPA 200 when served through static catch-all rather than prepared HTML router. |
| `/cart`, `/checkout`, `/checkout/success`, `/wishlist` | General resolver currently emits index,follow and a self canonical; no static SEO edit keys | Reserved utility routes need enforced noindex behavior outside editable per-page settings. No ordering changes are necessary. |
| `/admin/login`, `/admin/*` | Protected Admin tree is outside PublicApp/SeoManager | Authentication is present, but no Admin HTML indexing policy was found; raw shell has no robots header/meta. Client navigation can retain previous public head tags. |
| Customer account UI | Account/sign-in/order information is a modal/panel, not a distinct account route in current App | Keep private content authorization. Handle any future auth callback/recovery/account route as non-indexable; do not invent an existing `/account` route. Unknown `/account` currently follows public not-found handling. |
| `/terms`, `/terms-of-service` | React redirects to `/terms-and-conditions` | Coordinate actual server redirects/canonicals; do not publish alias sitemap entries. |
| `/return-policy` | React redirect to `/returns-refunds` | Same alias protection |
| Unknown route, invalid product/pack slug | UI not-found/error handling, but static host catches route with HTTP 200 and general SEO may remain index,follow | Correct routing/status/noindex independently from content editing; preserve valid routes and SPA navigation. |

### Exact metadata precedence and gaps

General resolver, E2:

1. `exact` is the first SEO row for the pathname; `base` is that row, otherwise `/`.
2. Title/description: matched product/blog/collection/category SEO → bundled policy title/description → exact/home static fields → generic title / empty description.
3. OG title/description: domain SEO → base OG field → resolved title/description. Thus page OG overrides do **not** override a populated catalogue SEO title/description.
4. OG image: product image → legacy blog image → base OG image. Category and collection image fields are not used here. Relative images are rejected; unsupported/missing image removes the OG image tag.
5. Canonical: accepts an exact stored HTTPS URL only when it matches the **current browser origin**, exact pathname and no query/hash. Otherwise emits browser-origin pathname without query/hash. It does not apply the separately approved production origin to all routes.
6. Robots: exact row or `index,follow`; no route-class protection, publication-aware product rule or default noindex for failed normal catalogue routes. `active: false` excludes a row from public delivery; it is not an instruction to noindex the route.

The enabled blog resolver is separate: trusted configured origin, native publication semantics, noIndex from Sanity, safe OG image projection, valid pagination canonical handling, and suppressed canonicals for invalid/error responses. Do not weaken it while consolidating shared technical utilities. The older direct browser Sanity loader excludes draft/version IDs but uses CDN and projects fewer SEO fields; it is a historical alternate when the approved blog integration is disabled, not the authoritative enabled editorial flow.

## 4. Database and security assessment

### Table shape and expected repository baseline

`public.seo_settings` (Migration 002):

| Columns | Definition / default |
| --- | --- |
| `id` | UUID primary key, `gen_random_uuid()` |
| `page_key` | NOT NULL text, unique; additional unique lower(page_key) index |
| `route_path` | NOT NULL text, must begin `/`; unique lower(route_path) index |
| `title`, `description`, `canonical_url`, `og_title`, `og_description` | NOT NULL text, default empty |
| `robots` | NOT NULL text, default `index,follow` |
| `og_image_cloudinary_public_id`, `og_image_secure_url` | NOT NULL text, default empty; URL check allows empty or prefix `https://` |
| `active` | NOT NULL boolean, default true |
| `created_at`, `updated_at` | NOT NULL timestamptz, default now() |

No foreign keys, publication enum, draft/revision table or SEO-specific transactional RPC were found. Application validates six route identities and field lengths; the table itself does not bind page_key to its expected route, enumerate allowed routes/robots directives, or enforce the application's title/description/URL limits. Cloudinary identity is plain text, not an ownership FK.

Migration 002 enables RLS and creates:

- `rf_seo_public_read`: SELECT to anon/authenticated, `USING (active)`.
- `rf_seo_admin`: ALL to authenticated, `USING/WITH CHECK public.has_permission('seo.manage')`.
- Public/authenticated SELECT grants; explicit browser-role INSERT/UPDATE/DELETE revocation on SEO and other protected relations. A permissive ALL policy does not itself grant browser writes.
- `seo_settings_set_updated_at` BEFORE UPDATE trigger using the shared `public.set_updated_at()` function.
- Service-role ALL table privileges in the historical foundation. Later table-specific CRUD normalization must not be assumed to apply globally to this pre-existing table.

The latest applicable baseline is **not Migration 002 alone**. Release 004 explicitly removes TRUNCATE/REFERENCES/TRIGGER/MAINTAIN from browser roles on existing SEO and other legacy tables, without changing intended DML/RLS. Release 005 removes the corresponding schema-specific future-table default grants; it does not repair existing SEO ACLs. Release 014 implements Store Settings functions and is not an SEO writer, privilege change or audit guarantee.

Expected migration ownership is the migration owner (normally postgres in the reviewed environment). Deployed owner, RLS FORCE status, full policies, explicit column grants, role inheritance, effective DML/maintenance permissions and exact trigger/function definitions were **not established by REST** in this assessment. No SQL was executed.

### API, authorization and write integrity

| Area | Confirmed source behavior | Assessment |
| --- | --- | --- |
| Endpoints | GET `/api/v1/admin/seo`; PUT `/api/v1/admin/seo/:key` | Correctly separated from Store Settings. No supported delete or bulk publish endpoint. |
| Identity/RBAC | Existing cookie identity/session/MFA boundary plus `seo.manage` or `*`; trusted server actor/request ID | Reuse. Canonical resolver currently only admits active Admin role with `*`; capability checks do not establish a deployed restricted Content Editor role. The older colon-style prototype role map is separate. |
| Browser transport | credentials included; authenticated CSRF header for mutation | Reuse; do not introduce token copying or browser service keys. |
| Origin/CSRF/payload | Allowed Origin, authenticated CSRF, strict schema, no write query parameters, 16 KiB JSON limit | Existing controls are functional. Server global rate limit applies (400 requests / 15 minutes); no SEO-specific mutation limiter found. |
| Field validation | Plain text rejects markup/control characters; title/OG title ≤70, description/OG description ≤160, URLs ≤2048; URL fields can be empty | Preserve safe bounds; character limits are application constraints, not guaranteed Google display widths. Blank title/description are accepted. |
| Canonical validation | HTTPS, no credentials/whitespace/markup, route match, no query/hash; origin must be in general allowedOrigins | Useful safety; CORS allowed origins are not a complete canonical release policy. Unify approved canonical configuration separately. |
| OG URL | HTTPS, credential-free string; arbitrary HTTPS host accepted | No server-side fetch in this save, so it is not itself an SSRF request. No image-content/dimension/ownership validation or safe selector is implemented. |
| Updates | Reads target; updates six allowed fields using `id` + original `updated_at` comparison | Single database UPDATE is atomic and preserves unrelated columns/other rows. Lost-update protection depends on a functioning updated_at trigger; concurrent deletion/update returns conflict rather than silent retry. |
| Creates | Requires no expected timestamp; inserts fixed key/path | Unique indexes arbitrate concurrent creation; duplicate becomes 409. New rows default active/index,follow; there is no Draft state. |
| Audit | Separate INSERT after settings write; catches/logs failure; metadata `{}` | **Not transactionally atomic or mandatory.** No before/after values or revision chain. A successful SEO change can exist without its audit record. Release 014 guarantees cannot be claimed. |
| Protected data | Fixed DTO; no secrets/settings projections returned; private responses no-store; sanitized errors | Reuse. No SEO record data or credentials were exposed during this assessment. |

The six fields are submitted together, not as an intentional-field patch. Unrelated database metadata is preserved, but the UI must retain its original baseline and avoid overwriting concurrent changes within that editable unit. A failed save retains the current draft; explicit Reload or page selection can discard it without confirmation. There is no automatic conflict retry in the current client.

The SEO page itself has no focus/visibility revalidation listener. Its load effect uses a cleanup flag to ignore superseded responses; manual Reload sets the full loading/unloaded state and replaces rows, which resets the selected draft. The shared Admin session provider checks session state periodically and must remain enforced. There is no evidence that the specific Banners focus-reload defect is reproduced here, but SEO lacks the newer retained-data/edit-baseline refresh design and unsaved-change guard.

### Media integrity and prototype boundaries

The current SEO DTO omits `og_image_cloudinary_public_id`, and the writer does not update it when changing `og_image_secure_url`. An existing identity could therefore become inconsistent with its URL. No image uploader/ownership workflow should be invented in the redesign.

The **active legacy** media reference checker covers products, collections, categories and promotions, but does not explicitly inspect SEO references. Its current provider-cleanup path defers deletion even after a negative reference read, which preserves assets; do not claim a demonstrated live deletion bug. The disabled V2 checker explicitly includes `seo_settings`, but disabled V2 cannot be treated as the current protection. Any new SEO asset reuse/removal controls require a focused active-path review; never transfer ownership or delete shared assets on reference removal.

Legacy `/api/admin/resources/seo` CRUD remains in the JSON prototype router, protected by legacy bearer authentication and colon-style permission checks. It writes the prototype JSON, not Supabase SEO, and is not used by the modern SEO page. Treat this as a separate obsolete surface/source-of-truth risk; review its retirement separately without converting it into a second production writer.

### Required read-only database evidence before mutation work

Obtain one manual Supabase SQL Editor diagnostic, under separately authorized read-only execution if needed, reporting:

1. SEO table owner, relrowsecurity/relforcerowsecurity, columns/defaults/not-null flags, all checks/unique indexes, all row triggers, full policy expressions/roles/commands.
2. Explicit table and column ACLs, PUBLIC grants, inherited memberships, and effective SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN for anon/authenticated/service_role.
3. Exact `set_updated_at()` and `has_permission(text)` definitions, owner, security mode/search_path/EXECUTE grants; confirm trigger enabled and updated_at genuinely advances.
4. `seo.manage` definition and relevant role-permission relationships without administrator names, emails or tokens. Existing audit table INSERT privileges, immutability protections and RLS/function dependencies if mandatory audit is proposed.
5. Compare to the latest reviewed releases 004/005 and applicable subsequent changes, not schema file dates or the unrelated Release 014 settings contract.

REST evidence here confirms table/columns/defaults, empty data, successful public SELECT and a `seo.manage` permission record. It cannot substitute for those catalogue-level security checks. No denied write was probed because that would risk a mutation if permissions were wrong.

## 5. Technical SEO findings and verified HTTP behavior

### Initial HTML versus client metadata

`frontend/index.html` contains one generic title, a description explicitly calling the site a **prototype**, and a keywords meta tag. It has no canonical, robots, Open Graph, Twitter or structured-data output. React uses createRoot rather than hydrateRoot; SeoManager updates the browser document in useEffect after loading.

Anonymous GETs on the current Vercel origin returned the same HTML body fingerprint for `/`, `/shop`, `/blogs`, `/admin/seo`, `/cart`, the missing-page probe and the three robots/sitemap URLs. Additional product, Discovery Pack, article, checkout, wishlist, policy/alias and query-filter requests also returned an empty-root shell and generic title. No browser-hydrated production metadata or search-engine rendering was inferred from these raw responses.

Google can process JavaScript metadata during rendering, but that introduces a rendering dependency and does not establish crawler-visible initial HTML. Initial noindex can also prevent rendering, so a global initial noindex followed by client-side removal is not an acceptable public-page strategy. See [Google JavaScript SEO guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics). Reliable social cards need route-specific metadata in the HTML delivered to the crawler; none was present in these observed SPA responses.

A fresh anonymous Edge context also inspected the actual local browser DOM, with all non-GET/HEAD/OPTIONS requests blocked to prevent mutations:

| Local rendered route | Observed browser metadata |
| --- | --- |
| `/shop` | Generic Royal Fusion title, empty description, index,follow, `http://localhost:5173/shop` canonical |
| `/cart` | Generic title, empty description, index,follow, `http://localhost:5173/cart` canonical |
| `/blogs/how-to-choose-the-perfect-perfume` | Actual Sanity SEO title/description, index,follow, approved Vercel article canonical, transformed Sanity OG image |
| `/product/baraan` | Generic title/empty description/index,follow and localhost product canonical **during a catalogue-unavailable state**, not a successful catalogue metadata verification |

The product follow-up found `net::ERR_CONNECTION_RESET` on browser Supabase reads, including products, categories, collections, public settings and SEO. It displayed “Unable to load the product catalog” and an unavailable-product message. Some local public auxiliary endpoints also returned 5xx during that probe. Earlier Node REST reads succeeded, so this is an observed browser/runtime connectivity limitation, not proof of bad saved catalogue SEO or a deployed production outage. Do not attribute it to a specific network/security layer without further evidence. No restart or repair was attempted. It additionally demonstrates why unavailable normal-product pages need explicit metadata state handling rather than inherited index,follow.

### HTTP observation matrix

| Target | Observed response on 5 December 2026 | Meaning |
| --- | --- | --- |
| `http://localhost:5173/`, `/shop`, `/admin/seo`, unknown path | 200 text/html, same generic empty-root shell, no initial canonical/OG/X-Robots-Tag | Development SPA fallback works; not route-specific server rendering |
| Local `/robots.txt`, `/sitemap.xml`, `/blog-sitemap.xml` | 200 text/html, same shell | Not valid robots/XML delivery |
| `http://127.0.0.1:4177/api/v1/admin/seo` anonymous | **401**, JSON, Cache-Control no-store | Protected read denied without session |
| Local `/api/v1/public/blogs` | **200**, validated JSON, no-store; one published article | Existing published-content source works |
| Local Express `/blogs`, `/blog-sitemap.xml` | **404** | Prepared HTML/sitemap flags are currently off; these are not active renderers |
| `https://royalfusion.vercel.app/`, `/shop`, `/blogs`, `/product/baraan`, `/discovery-packs/build-your-own-discovery-pack`, existing article | **200**, generic shell; no initial canonical, OG or X-Robots-Tag | Deep-link delivery works for these samples; SEO HTML is missing |
| Vercel `/admin/seo`, `/cart`, `/checkout`, `/wishlist` | **200**, same shell; no initial robots meta/X-Robots-Tag | Missing crawler directives; this is not evidence that private data is exposed or URLs are actually indexed |
| Vercel `/robots.txt`, `/sitemap.xml`, `/blog-sitemap.xml` | **200 text/html**, same shell | These are not functional robots/sitemap endpoints despite their successful status |
| Vercel `/seo-assessment-missing-page` | **200**, generic shell | Confirmed HTTP soft-404 risk; no valid resource was created |
| Vercel `/terms` | **200**, no Location header with redirects disabled | Alias is not a server redirect; client Navigate is separate |
| `https://royal-fusion.com/` | **200**, a different populated HTML site with self-canonical and 13 OG tags | Custom domain is already serving a separate legacy storefront, not redirected to the temporary Vercel site |
| Custom-domain `/robots.txt` | **200 text/plain**, actual crawler directives | Distinct existing site's behavior; do not copy its policies to the new deployment |

Vercel requests were normal anonymous requests, not Googlebot/Facebook crawler emulation. Edge behavior for other agents, regions or deployment versions remains unverified. The effective deployed rewrite configuration cannot be proven from the local routing file alone.

### Direct routes, SPA fallback and status codes

The current frontend Vercel file rewrites `/api/*` to the existing external Express host and `/blog-sitemap.xml` to that host, followed by a global SPA rewrite. The deployed `/blog-sitemap.xml` response is nevertheless HTML; this proves a delivery gap, **not** whether its cause is an unapplied file, platform project-root configuration or upstream behavior. The root `vercel.json` remains intentionally deleted and was not restored.

Local Vite proxies only `/api` and `/uploads`, so its document and XML paths are handled by the SPA fallback. Deep links in sampled deployment paths return HTML, but missing content also returns 200. The prepared blog HTML router can supply explicit 400/404/405/503, safe escaped HTML, robots headers and no-store responses; it is disabled and uses a standalone journal document rather than the full hydrated storefront. Turning it on requires routing/design/deployment review, not an SEO Admin switch. [Vercel's Vite documentation](https://vercel.com/docs/frameworks/frontend/vite) confirms that SPA routing and server rendering are separate deployment concerns.

### Canonical domains and duplicates

- Approved temporary origin remains `https://royalfusion.vercel.app`. Current local backend canonical origin and enabled frontend blog canonical configuration agree with it. No domain was changed.
- Non-blog CSR metadata uses window.location.origin instead of that approved origin. Localhost and any reachable alternate/preview host self-canonicalize, while a saved approved-host canonical is rejected on a different current host. This is an architectural inconsistency, not a reason to change the owner-approved origin.
- The existing custom-domain storefront self-canonicalizes. A future move needs an inventory of existing URLs, route mapping, redirects, canonical/sitemap consistency and owner-controlled Search Console checks; do not replace the live domain blindly.
- Admin product/category/collection illustrative search previews hardcode `royal-fusion.com`. The collection example also implies a detail path that the router does not implement. These previews must eventually use actual route/origin rules and be labelled illustrative.
- General SEO removes all query/hash components. That limits ordinary filter duplicates but also merges catalogue collection/category landings into `/shop` despite different titles. Decide which are intentional indexable destinations before creating a sitemap.
- Blog pagination already has explicit canonical handling. Do not replace it with a blanket first-page canonical: Google's [pagination guidance](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading) treats paginated pages as distinct URLs. Policy/pack aliases and trailing-slash/case variants require a coordinated redirect/normalization policy; no comprehensive server policy was found.

### robots.txt, indexing and private routes

There is no robots.txt implementation in the new storefront repository. The deployed HTML fallback at that URL is not a robots configuration. No site-wide indexing activation is authorized, and an absent noindex does not prove that indexing has occurred.

Authentication protects Admin/customer data, but is not a crawler directive. Reserved Admin/auth/account/utility routes need a centrally enforced noindex policy in the actual HTTP/HTML delivery path and must be absent from sitemaps. The resolver probes confirmed index,follow for cart, checkout, unknown routes and missing normal products. Admin is outside SeoManager and can keep the previous public document head when reached in-app.

Do not block a route in robots.txt and assume its noindex will be seen. Robots is crawl guidance, not access control; blocked URLs can still be known to search engines. Keep real authentication and use appropriate HTTP headers/meta for index exclusion. See [Google robots guidance](https://developers.google.com/search/docs/crawling-indexing/robots/intro) and [noindex guidance](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Protected policy preview/API endpoints must remain private/no-store; no public preview URL or SEO control should override Owner-only access.

### Sitemaps and eligibility

The prepared blog sitemap reuses the published service, validates the full bounded snapshot and servable article metadata, excludes noIndex articles, escapes XML and uses real updatedAt values. It supports **50 published articles before filtering**, failing explicitly above that bound rather than silently truncating. Its activation flag is currently unset and its local endpoint is not mounted. No root sitemap/index or product/static/collection/pack sitemap generator exists.

A future manifest should include only canonical, public, indexable, successfully servable destinations: approved static pages, published eligible catalogue detail pages, and published non-noIndex articles. Exclude aliases, internal search, arbitrary filter combinations, private/utility routes and error responses. Product stock or purchasing disablement alone must not be converted into a noindex rule; publication and content usefulness require an explicit policy. Collection/category entries require real approved landing identities first. Preserve draft/version exclusion and use actual modification dates. This follows [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap); a sitemap is discovery assistance, not an indexing guarantee.

### Structured data and social sharing

No Product, Organization, BreadcrumbList or Article JSON-LD implementation was found in the current frontend or prepared blog HTML renderer. No tests or current schema fields establish those features merely because review ratings, product prices or OG tags exist.

Future structured data should be generated from validated existing sources, never editable arbitrary JSON/HTML: catalogue identity, canonical variants, genuine approved review aggregates, real availability/purchasing restrictions, current business contact data and published Sanity article/byline/dates. Configurable pack pricing cannot be represented as an invented fixed price. Do not fabricate reviews, shipping promises or product availability; omit unsupported claims. Escape JSON safely for HTML and prevent cross-request/private-data leakage. Validate against the selected schema and actual page output. Product rich-result eligibility is separate from schema presence; see [Google product guidance](https://developers.google.com/search/docs/appearance/structured-data/product-snippet).

CSR currently sets only OG title, description and image. There is no og:url/type/image-alt/size or Twitter card support there. The prepared blog HTML renderer has og:url/type, image dimensions/alt and article timestamps but no JSON-LD/Twitter implementation. Route-specific initial HTML, correct absolute imagery, content type and cache invalidation need verification before social-preview claims. No social debugger cache was purged or live share posted.

### Search Console

No credentialed Search Console API client, ownership workflow, verification file/meta tag, sitemap submission job or performance dashboard exists in the inspected new application. No authenticated property was accessed. DNS verification could exist outside the repository and is unverified; an existing bookmark or the custom domain's older site does not prove access for the temporary origin. Start with an external owner-operated Search Console link and explicit “not connected/unchecked” diagnostics; do not display invented impressions, rankings or SEO scores.

## 6. Gaps and severity

Severity describes release risk, not authorization to implement a repair. No connected mutation or security bypass was demonstrated.

| Priority | Finding | Evidence / consequence |
| --- | --- | --- |
| High — release gate | Initial HTML lacks route-specific content/metadata; social metadata absent | Raw local/Vercel HTTP responses and E1–E2. UI saves alone cannot guarantee SEO delivery. |
| High — release gate | Missing reserved-route noindex and HTTP soft-404 handling | Vercel Admin/cart/checkout/wishlist responses; isolated resolver results for unknown/missing products. Authentication still protects data. |
| High — release gate | Robots/sitemap endpoints return HTML; global sitemap missing | Direct HTTP and E7–E9. Invalid discovery endpoints must not be reported as healthy by status alone. |
| High — release gate | Canonical policy differs between general storefront and enabled blogs; custom domain serves another site | E2/E8, nonsecret local configuration and custom-domain HTTP. Needs approved origin/cutover plan, not an immediate domain change. |
| High — mutation prerequisite | Deployed SEO policy/grant/trigger catalogue remains unverified | REST cannot verify inherited privileges or functional timestamp trigger. Do not enable expanded mutations based solely on empty SELECT success. |
| Medium — integrity | SEO audit is best effort and outside metadata transaction | E5. Not equivalent to Release 014 atomic audit/revision behavior. Decide required audit guarantee before redesigning writer. |
| Medium — correctness | Policy defaults override stored title/description; no policy keys in editor | E2/E5, isolated override probe. Keep corrections behind coordinated policy release. |
| Medium — coverage | Packs have no metadata resolver; categories blank; collection query canonicals lose landing identity | Connected inventory, E2/E7. Preserve catalogue ownership. |
| Medium — usability/data retention | Page change/reload discards unsaved form; no source/preview diagnostics | E4. No stable baseline refresh/dirty-state design comparable to later modules. |
| Medium — media | URL-only SEO editing can leave Cloudinary identity stale; active reference lookup omits SEO | E5/E11. Current deferred provider cleanup prevents claiming a demonstrated deletion; new media controls remain gated. |
| Medium — architecture hygiene | Legacy JSON SEO CRUD and prototype SEO data remain | Separate bearer/colon-permission source, not modern Supabase editor. Review retirement without creating a compatibility writer. |
| Medium — enhancement | No structured data or complete social-card output | Source search and initial HTML. Implement only from authentic supported data after rendering decision. |
| Low — presentation | Admin SEO form lacks current design, counters/source labels/previews; other illustrative previews use future domain/path | E4 and catalogue editors. No misleading “SEO score” should replace actionable diagnostics. |

## 7. Proposed Admin interface and validation

Reuse current Royal Fusion cards, responsive tables, controlled modal/tab patterns, accessible controls and retained-data refresh behavior. Four sections are feasible without changing content ownership:

| Section | Actionable controls | Read-only/source indicators and safeguards |
| --- | --- | --- |
| **SEO Overview** | Search/filter supported static pages; links to owning catalogue/Sanity editors | Configured versus default-only counts, active stored records, clearly scoped coverage, connection/read timestamp and concrete warnings. Show **6 currently editable static routes, 10 public static metadata paths, 0 stored SEO rows** distinctly; do not label all catalogue entities “managed static pages”. |
| **Page SEO** | Edit supported static title/description/canonical using existing allowed routes; per-page Save/Cancel/Reload | Effective title/description, exact/home/bundled/catalogue/Sanity source, route identity, current saved revision and private pending preview. Product/category/collection/article pages link to their own editors. Policy rows remain read-only/held until cutover. |
| **Social Sharing** | Existing static OG title/description/URL controls; safe reference-only imagery only after media review | Absolute URL/actual source, read-only identity when known, fallback order, image availability/dimensions where safely established, illustrative large-card preview. No independent uploads, ownership transfer or automatic deletion. Twitter behavior shown unsupported until implemented. |
| **Technical SEO** | Read-only diagnostics and external tools links initially | Configured canonical source, raw versus client metadata availability, actual status/content-type of fixed same-origin robots/sitemap paths, rendering mode, reserved-route protections, sitemap coverage/limits, structured-data presence and Search Console “unverified”. No arbitrary URL fetching, global indexing switch, raw robots editor or unsupported redirect controls. |

Existing robots and active fields may be displayed, but are **not writable through the current contract**. If future controls are approved, validate a narrow directive set and enforce protected-route rules server-side rather than trusting a toggle. Explain that inactive SEO means fallback metadata, not an unpublished website page. Do not add a Draft selector unsupported by this table.

Validation foundations proposed for separate approval:

- Preserve strict keys, plain text, URL length/protocol/credential checks and original revision. Treat 50–60 title / 150–160 description characters as helpful preview guidance, not a search-engine pass/fail score; retain existing server bounds unless explicitly revised.
- Bind canonical to the approved configured origin and actual supported route identity, never a UI-entered hostname, request Host header or CORS list alone. Handle aliases/filter/pagination policy explicitly. No domain migration in this phase.
- Show effective fallbacks when values are cleared, and label when a field cannot affect output because another owner/source wins. Avoid duplicate policy or catalogue sources.
- Dirty-field baseline, unsaved navigation/page-change confirmation, retained errors/edits on 409/503, no automatic rebase/retry; consistent response validation. Background GET must not blank data or reset an active editing baseline. Auth loss must still clear protected state.
- Fixed source-aware previews only. Any future server media URL inspection must be allowlisted/bounded and protected from SSRF; never add an arbitrary URL fetcher. Store only supported authorized references and preserve shared assets.

## 8. Rendering approaches to compare — no selection or activation

The reusable architecture is the **metadata/data ownership layer**, not a new CMS: one route-aware metadata policy consuming current static, catalogue and published Sanity adapters; a safe serializer; route eligibility/status decisions; and renderer-neutral DTOs. The UI can expose honest diagnostics before a deployment approach is chosen.

| Approach | Fit with React/Vite + Vercel + Express | Trade-offs / prerequisites |
| --- | --- | --- |
| Keep CSR and improve editor/head updates | Smallest application change; preserves current layout | Does not solve observed initial HTML/social cards/HTTP missing-page status. Useful foundation, not a complete release answer. |
| Prerender approved public routes (build-time or controlled regeneration) | Retains Vite frontend and can serve static route HTML through Vercel | Requires complete eligible-route enumeration, matching client hydration/content, explicit invalidation/rebuild after metadata/content changes, draft exclusion and retirement of stale artifacts. Build-only snapshots cannot promise instant CMS/catalogue updates. Keep prices/availability honest and checkout authoritative. |
| Extend/reuse prepared Express HTML delivery selectively | Existing safe blog HTML/status/sitemap factories can be reviewed rather than rebuilt | Blog-only today, disabled and standalone presentation. Requires same-origin document/assets/XML routing, availability/timeouts/cache behavior, design parity and canonical consistency. Not a full storefront SSR solution by flipping flags. |
| Public-route React SSR/hybrid rendering on an approved runtime | Can deliver current metadata/content/statuses per request while retaining private interactions client-side | Requires server/client entry points, browser-only window/storage isolation, request-scoped data/auth boundaries, safe serialization/hydration, runtime deployment/caching and operational review. Whole existing App cannot simply be rendered unchanged on a server. |

[Vite's SSR guide](https://vite.dev/guide/ssr.html) describes SSR as a separate server-render/hydration integration and its API as low level. Existing Vercel SPA rewrites alone do not provide it. A framework migration, bot-specific rendering service or wholesale Next.js conversion is not approved or necessary to assume. Compare route coverage, update latency, design reuse, safe public data, hosting constraints and recovery costs in a short decision record before selecting a path.

## 9. Prioritized development and release plan

1. **Read-only security/deployment baseline:** obtain SEO-specific SQL catalogue verification and actual Vercel project-root/rewrites/environment evidence; confirm existing custom-domain ownership/content and Search Console access. Preserve current holds. No live write smoke test until separately approved.
2. **Source/route contract decision:** agree six-route initial editing scope, effective defaults, reserved-route exclusions, catalogue landing/pack identity and canonical policy. Keep four policy rows held for their coordinated cutover. Decide whether mandatory transactional audit is required for SEO.
3. **Guarded application foundations:** reuse auth/RBAC/Origin/CSRF/rate limiting, compare-and-swap baseline and strict DTOs; fix confirmed source precedence/default/pack-state gaps within an approved implementation scope. Add intentional-field submission and safe media identity handling as needed. No settings RPC reuse or legacy/direct-write fallback.
4. **Admin redesign:** implement the four source-aware sections, previews, dirty-state protection, retained background data and clear connection/error states using existing design components. Technical controls remain read-only where no supported writer exists.
5. **Rendering decision and isolated proof:** compare prerender/selective HTML/SSR with fixtures for static routes, real catalogue shapes, published/draft blog states, missing/error routes and private-route exclusion. Choose only after review; do not deploy a hidden alternate site for crawlers.
6. **Approved technical delivery:** implement the chosen HTML/status strategy, complete social output and authentic structured data, then robots/sitemap delivery from the same canonical eligibility rules. Ensure unpublished/deleted/noIndex content leaves caches/sitemaps promptly; avoid serving stale price/availability claims.
7. **Controlled release:** obtain content/indexing/domain approvals, snapshot approved metadata/configuration, verify source HTML + rendered behavior + response headers/statuses and public-draft exclusion, then use owner-authorized Search Console checks. Coordinate policy/SEO activation separately. Roll back rendering/routing/content coherently without changing commerce or deleting business data.

### Database changes, only if genuinely required

- **No structural table change is needed** for the initial six-page UI, source indicators, previews, existing six-field editing, CAS revision handling or read-only diagnostics. Current table already stores robots/active/OG metadata.
- Guaranteed **atomic audit plus SEO mutation** would require a separately reviewed transactional database function or equivalent supported single transaction; existing sequential REST calls cannot provide it. This could reuse existing SEO/audit tables without a new content database. It is a conditional migration proposal, not a prepared or approved migration.
- Draft/publication history, multi-route bulk transactions or richer global configuration are not existing capabilities. Do not add columns/tables or repurpose `site_settings` merely to make speculative controls appear functional.
- Any privilege or trigger discrepancy must be diagnosed against the deployed baseline and repaired through a separately approved release, never by weakening permissions or silently changing historical migrations.

### Deployment/configuration changes that would require approval

Correct robots/XML/document route handling, route-aware 404/noindex headers, one canonical authority, chosen HTML rendering/caching strategy and eventual custom-domain redirect mapping require explicit deployment review. Production environment values and feature flags are not inferred from local development configuration. No indexing activation, domain switch, Vercel rewrite change, backend restart or flag change occurred here.

## 10. Focused verification and limitations

Completed in this assessment:

- Read-only current repository/service/schema/UI inspection; no application test suites or builds run.
- Supabase service-role SELECT and advertised REST schema: 0 SEO records, 0 SEO-resource audit entries, 78 product SEO field pairs inspected, four categories and six collections inspected; public SELECT returned empty data; permission definition `seo.manage` exists. No customer/order data read or printed.
- Anonymous protected SEO GET returned 401/no-store. Authenticated Owner GET and denied-role/CSRF/write behavior were inspected in code, **not newly exercised with an authenticated session or mutations**.
- Published blog GET succeeded with one article and its real published SEO metadata. Native draft exclusion is supported by current source filters/perspective; no draft was created or exposed, and no fresh authenticated draft inventory was necessary for this assessment.
- Raw HTTP samples for local/Vercel/custom-domain behavior as listed above; no broad crawl, indexing submission, social post or cache purge.
- Read-only actual local Edge DOM inspection of shop/product/cart/article. No Owner credentials or persistent profile were used. The article metadata path succeeded; browser-side catalogue connection resets limit successful normal-product runtime verification. No mutation request was permitted.
- Seven isolated resolver scenarios confirmed utility/missing/pack defaults, collection-query canonical collapse and bundled policy override. They are behavior probes of the real resolver, not a claim of a full regression run or production hydration test.

Not verified: deployed PostgreSQL policies/effective privileges/trigger definitions; actual mutation atomicity under a live trigger; live audit failure behavior; protected Owner browser UI after login; successful normal-product metadata rendering in the browser with healthy catalogue connectivity; current Vercel project configuration/production flags; hydrated production metadata; actual Google-selected canonical or indexing; Search Console ownership/performance; crawler-specific/social debugger behavior; exhaustive production routes, CDN regions, trailing slash/case variants or DNS/redirect migration details. Source searches found no app JSON-LD, robots implementation or GSC integration, but do not establish the absence of external DNS/platform services.

Only this assessment file was created. Existing working-tree changes and intentional exclusions remain intact. No SQL, connected mutations, migrations, restarts, configuration changes, automated test suites/builds, commits, pushes or deployments were performed. Ordering restrictions, hard-disabled policy editing/delivery and disabled media V2 remain unchanged. **Backend/frontend restart required: none for this documentation-only assessment.**
