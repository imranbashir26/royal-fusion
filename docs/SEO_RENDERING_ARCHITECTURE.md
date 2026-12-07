# Technical SEO rendering architecture assessment

**6 December 2026 — assessment and isolated feasibility proof only.**

**Recommendation:** retain React/Vite, Express, Supabase and Sanity; introduce **public-route React SSR/hybrid delivery through Express**, behind the existing Vercel origin, in a separately approved implementation. Keep Admin, account/session state, cart interactions and commerce mutations client-side/protected. Use the existing shared route metadata policy and owning public data services. Do not create a second crawler-only storefront or a duplicate CMS.

**Verdict: feasibility established; production integration NO-GO until the gates below pass.** The fixture proof passes **23 HTTP/content/security checks** and **seven browser-observed outcomes**. It does not establish production hydration, design parity, hosting capacity, cache invalidation or deployment readiness. No production routing, environment, indexing policy or running application was changed.

## 1. Evidence and scope

Read `SEO_SETTINGS_ASSESSMENT.md`, `SEO_METADATA_FOUNDATIONS.md`, `SEO_SETTINGS_ADAPTER.md`, project context, prepared blog HTML/sitemap/activation documentation and their current source. The older context contains prototype assumptions; current code and the verified December checkpoints supersede those assumptions. No applicable repository/ancestor `AGENTS.md` or development handoff was found.

Evidence levels:

- **Source:** current working tree, including intentional uncommitted changes; not proof of deployed parity.
- **Previously verified checkpoint:** Release 015, Owner access, zero SEO/audit inventories and 14 local rendered-route checks. No connected SEO inventory or writer was queried again in this assessment.
- **Fresh anonymous HTTP:** four narrowly scoped deployment reads below; no authenticated hosting dashboard was available or inspected.
- **Proof:** synthetic records, injected Sanity client, disposable Express listener, actual installed React server renderer and actual metadata/blog modules. No live provider data or credentials loaded by the proof.
- **Platform documentation:** current primary vendor guidance; establishes advertised capabilities, not this project's plan, deployment configuration or effective caching behavior.

### Current implementation inventory

| Evidence | Actual behavior and consequence |
| --- | --- |
| `frontend/src/main.tsx`, `frontend/index.html` | `createRoot`, BrowserRouter, empty root and generic prototype head; no hydration/bootstrap snapshot or server entry. Inline scroll-restoration script is a future CSP consideration. |
| `frontend/vite.config.ts`, `frontend/package.json` | Vite 8.1.0, React/React DOM 19.2.8, React Router 7.18.4, Tailwind 4 and Framer Motion. Build is TypeScript plus ordinary `vite build`; no configured SSR/client asset manifest or server build. Development proxies only `/api` and `/uploads`. |
| `frontend/vercel.json` | External `/api/*` rewrite to `https://royal-fusion-3fd8.onbelmo.uk/api/*`, separate blog-sitemap rewrite, then SPA catch-all. This file's use by the deployed Vercel project is **unverified**. Root `vercel.json` remains intentionally deleted. |
| `backend/server/index.js`, `backend/package.json` | Long-running Express process; existing middleware/security, APIs, `/uploads`, health and optional blog delivery. Starts with `node server/index.js`, uses `$PORT` or 4177. It does not currently serve a general public React HTML application or Vite build manifest. |
| `frontend/src/App.tsx` | Lazy public routes, animation/Suspense, public/Admin providers and shared SeoManager. `PublicApp` reads `window.sessionStorage` in its state initializer: the existing whole App cannot simply be server-rendered unchanged. Suspense's initial fallback is not meaningful route content. |
| `StorefrontProvider.tsx`, `storefrontService.ts` | Data arrives after mount; catalogue refresh, cart reconciliation, promotions and request states are browser-oriented. Rendering that provider on the server would initially use fallback/loading data, not the approved live public view. |
| `supabaseStorefrontService.ts`, `normalCatalog.ts`, `productionMappers.ts` | Normal catalogue currently reads published/active products and variants through browser public Supabase access, plus categories, collection memberships, public settings/SEO and approved review aggregates. Normal loader uses `select('*')`; **do not serialize its raw rows** into HTML. Future server adapters must explicitly project and validate public fields. |
| `publicTesterPacksApi.ts`, `testerCatalogService.js` | Separate authoritative pack read DTO, publication/revision fields, components/eligible variants, prices and purchasing constraints. Optional read-only SEO fields already loaded. Pack detail HTML must reuse these definitions, never parent physical stock or a fabricated configurable price. |
| `sanityContentService.ts`, `storefrontService.ts` | Sanity homepage content is merged with active public settings and existing fallbacks. Promotion precedence and schedule validity remain independent; public rendering must preserve the actual merge. Legacy blog loading is suppressed by the enabled native blog integration. |
| `blogActivation.js`, `blogDelivery.js` | Independent API/HTML/sitemap gates. Prepared HTML can be mounted through the existing factory but is not a general storefront renderer. Local blog HTML remains disabled. |
| `sanityBlogSource.js`, `blogRepository.js`, `blogHtmlRenderer.js`, `blogHtmlMedia.js` | Published-only, token-free public reads with bounded deadlines/no retries, native version exclusion, validated DTOs, Portable Text/media rendering and safe standalone HTML. Authenticated editorial client is a separate private authority. |
| `shared/metadataPolicy.js`, `storefrontSeo.ts`, `metadataHead.ts` | Pure shared policy plus frontend catalogue/Sanity adapters and DOM cleanup. Public/private/loading/missing/unavailable semantics and the approved origin are reusable on a server. Metadata policy does **not** load/validate complete DTOs, emit HTTP status or serialize HTML. |
| `shared/policyPages.js`, Release 015 | Policy editing/delivery holds and SEO write security remain separate from rendering. No publication permission follows from an eligible metadata result. |

### Fresh deployed HTTP observations

Normal anonymous GETs; no bot user-agent switching, cache purge or query-busting:

| URL | Observed result |
| --- | --- |
| `https://royalfusion.vercel.app/about` | 200 HTML, empty root, no initial canonical; `x-vercel-cache:HIT`, `Age:89091`, `Cache-Control:public, max-age=0, must-revalidate`. |
| `https://royalfusion.vercel.app/product/baraan` | Same status, headers and empty-root HTML; **identical body hash** to About. |
| `https://royal-fusion-3fd8.onbelmo.uk/api/health` | 200 JSON. Establishes HTTP reachability, not deployed SSR resources or parity with the local backend. |
| `https://royal-fusion-3fd8.onbelmo.uk/blogs` | 404 HTML. Prepared blog document delivery is not available on this observed path. |

The two Vercel document bodies have SHA-256 `087761de0da4104dd0012d38ff29608163c1607b9aee87f7c6985aaea6563e13`. This independently confirms the initial-HTML gap remains despite the correct local browser metadata checkpoint. It does not establish whether the local routing file is deployed, which Vercel root directory is selected, or whether content was indexed.

## 2. Options compared

| Dimension | Static prerender + controlled regeneration | Selective Express HTML templates | Public React SSR / hybrid on Express |
| --- | --- | --- | --- |
| Initial effort | Medium: route enumeration, content snapshot, artifact generation and deletion/regeneration workflow | Lowest for existing blogs; medium/high for general catalogue and storefront presentation | Highest initial effort: public render boundary, server/client entries, request-scoped data and matching hydration |
| Hosting | Vercel static artifacts fit; dynamic regeneration needs an approved job/build/publish mechanism | Fits an ordinary Node HTTP service; Vercel document rewrites required | Same Node origin pattern, plus server build and matching Vite asset deployment |
| Freshness | Snapshot remains stale until regenerated; unpublish/deletion must retire artifacts promptly | Request-time content; freshness bounded by upstream/cache rules | Request-time validated snapshot; same freshness controls as HTML templates |
| Design consistency | Strong only when generated from the same public React views; browser snapshotting can capture loaders/private state | Existing blog document is a different standalone design; parallel templates drift across products/packs | Best long-term reuse of existing public components and design tokens after separating browser behavior |
| Performance | Low document TTFB and origin work; generation cost grows with catalogue/routes | Low rendering cost, but provider latency still applies | More CPU/bundle work; request parallelism, bounded data and later measured caching needed |
| Security | Build credentials/artifact privacy and stale unpublished content need controls | Existing safe blog limits/CSP reusable; every new template and URL/body context adds validation burden | Public DTO boundary and serialization/hydration safety are essential; must exclude singleton session/cart/Admin state |
| Caching | Versioned artifacts with atomic promotion; invalidation is part of publication correctness | Start no-store; add only reviewed public caches | Start no-store; add only reviewed public caches with the same eligibility boundary |
| Operational cost | CDN efficient; rebuild/regeneration orchestration and provider reads add cost | Reuses HTTP origin; no second runtime assumed, but more origin reads/availability dependency | Reuses HTTP origin in principle; more CPU/memory and CI/artifact coordination; plan capacity and actual spend unverified |
| Recovery | Restore approved artifact set, but avoid resurrecting withdrawn content | Restore prior route mapping/renderer release and purge affected cache | Restore matching client/server bundle pair and approved routing; keep API/security releases independent |

Static generation is feasible for stable pages later, but is not the initial catalogue/blog strategy: publication, price, campaign schedules and future content saves do not currently have a reliable regeneration/invalidation pipeline. No native Vite ISR is assumed. Selective templates are a useful reference/proof and a possible isolated journal delivery, but making them the permanent general storefront would duplicate layout and interactive behavior. Whole-App SSR or a framework migration would expand this task unnecessarily.

[Vite's SSR guide](https://vite.dev/guide/ssr.html) describes separate client/server entries, production builds and a low-level integration; it also describes prerendering when routes/data are known. Ordinary Vite output is not automatically SSR or incremental regeneration. The recommended hybrid is an architectural inference from this application's boundaries, not a claim that Vite supplies the missing application integration.

## 3. Recommended architecture

Use **one public React view model and shared presentational components**, rendered on Express for approved public document routes and hydrated on the client where interactions require it. Private/utility routes retain their existing protected client application with server-supplied non-indexing headers/head; do not prefetch private data for SEO. Serve the same public HTML to people and crawlers.

```text
Vercel canonical origin
  /assets/* and approved static files -> matching immutable Vite client artifact
  /api/*                             -> existing protected/public APIs
  approved public documents          -> Express public route loader -> validated public snapshot
                                      -> shared metadata policy + HTTP outcome
                                      -> public React view -> complete HTML
  private/utility documents          -> safe client shell, no private bootstrap data, noindex
  unknown document paths             -> explicit 404, noindex
```

This diagram is a **future routing proposal**, not a configuration applied here. Route precedence must preserve assets/APIs and the existing Admin shell; no recursive proxying back to the canonical origin. Public loaders should call owning services/injected public repositories, not loop back through the Vercel website or use an Owner request as a data source.

### Required application boundaries

1. Extract render-safe public page/layout components from effects/controllers. Supply validated route data before render. Keep existing typography, hero video/poster, layout, product imagery and motion design; ensure content is visible before animation hydration. Do not put server-rendered text behind the introductory preloader.
2. Introduce an immutable **per-request public snapshot**, not a module-global React/store cache. Do not render AdminAuthProvider, cart persistence/reconciliation, customer session state or checkout intent on the public server path. Reuse stores only client-side or explicitly instantiate isolated per-request public stores.
3. Separate `entry-server` from the existing browser entry. Use a static location/router and the selected public view; do not polyfill `window` or import the full current App to conceal browser dependencies. Window use inside effects is not itself a render failure, but state initializers, portals and first-render divergence require review.
4. Load the same public snapshot into the matching client view. Use `hydrateRoot` only with matching server markup; keep cart/account controls neutral until client state is restored, without replacing the page with a loader. [React requires matching initial markup and treats hydration mismatches as bugs](https://react.dev/reference/react-dom/client/hydrateRoot). The current `createRoot` entry cannot simply be pointed at server-filled HTML.
5. Resolve source availability, publication and request validity before committing status/headers. Start with buffered/bounded responses for reliable 404/503 behavior; defer streaming until late-error behavior is designed. Include meaningful page/entity content, not only head injection or a hidden text duplicate.
6. Build client assets and server bundle as a compatible release pair. Use an explicit Vite manifest and stable asset base; never guess hashed filenames. A future JSON snapshot must whitelist fields, bound size and escape `<`, `>`, `&`, U+2028/U+2029 when embedded. Never serialize raw Supabase rows, tokens, revisions/audits, private settings or arbitrary Sanity documents.

### Reuse of prepared blog delivery

Reuse the published service/repository, timeout and no-retry behavior, schema validators, image namespace/geometry logic, Portable Text allowlist, work/output limits, status/error handling and bounded sitemap enumeration. Preserve native Publish/Unpublish/noIndex semantics and the separation from authenticated editorial reads.

The standalone blog renderer emits its own document, stylesheet, navigation, footer and script-denying CSP. It **cannot be enabled as the complete hybrid solution by toggling one flag**. Its full document must not be inserted into a React root or served as a different bot-only site. During a future integration, reuse its validated body/media primitives (or the existing React Portable Text components under equivalent validation), and compose one head from the shared metadata/native editorial adapter. Reconcile the renderer's metadata serialization with the shared policy rather than maintaining divergent precedence. The proof intentionally exercises the existing standalone renderer unchanged to establish its safety/value; it does not claim this final composition is implemented.

## 4. Isolated proof and actual results

Only repository addition in this task: this assessment document. Proof code/evidence are outside Git:

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\seo-rendering-20261206\
  baseline.json
  proof.mjs
  proof-results.json
  response-*.html
  browser-evidence.json
  cleanup.json
```

Reproduce without opening a persistent listener:

```powershell
node 'C:\Users\DCS\AppData\Local\RoyalFusion\runtime\seo-rendering-20261206\proof.mjs'
```

The script imports installed React 19.2.8/`react-dom/server`, Express, parse5, the **actual** shared metadata policy, existing blog router/service and raw Sanity GROQ fixtures. It creates a listener on loopback port 0, performs its own bounded HTTP/content assertions and closes it in `finally`. It imports no application entry point and loads no environment file or live SDK client. Socket/fetch guards reject non-loopback provider traffic. A fixture-only CSP blocks scripts and remote image loads in browser inspection.

### Required cases

| Fixture | HTTP / directives | Initial HTML and browser outcome |
| --- | --- | --- |
| Static `/about` | 200, index,follow; trusted About canonical | Route-specific title/description/OG and visible story paragraph before JavaScript |
| Published perfume | 200, index,follow; exact public slug canonical | Entity heading/description/reference price; quotes/ampersands escaped, literal `<em>` in name is text, not markup |
| Published configurable Discovery Pack | 200, index,follow; exact pack canonical | Name/short description, minimum two units and dynamic pricing explanation; no invented fixed price or parent inventory; purchasing unavailable |
| Published Sanity article | 200, index,follow; exact article canonical | Existing native publication service and Portable Text renderer produce visible article, author/category, headings, lists and dates |
| Missing/unpublished product; missing pack; draft-only article | 404, noindex,follow; no canonical/entity image | Explicit missing content without unpublished names or fabricated fallback entity |
| Product/pack/blog provider failure | 503, noindex,follow; Retry-After 60, no canonical | Generic temporary-unavailability HTML; no stale entity, provider exception or private payload |
| Utility `/cart`; anonymous private `/admin/seo` | 200 / 401 respectively; noindex,nofollow; no canonical | Safe shell text, no customer/cart/Admin payload and no public provider read for these requests |

**Final result: 23 passed, 0 failed.** Additional cases cover a published out-of-stock product remaining eligible; filtered Shop noindex/clean canonical; malicious Host/Origin/forwarded-host headers not establishing canonical authority; malformed provider DTO failing to 503; native Sanity noIndex; HEAD status/length parity; mutation method rejection; and independent concurrent product/Cart responses. Every checked HTML document has meaningful `<main>`/`<h1>`, zero scripts and no executable event attributes. Synthetic private fields/tokens/costs deliberately present in fixture inputs never appear in HTML. The three Sanity reads used published perspective and CDN bypass; no live provider requests occurred.

The production Admin shell's existing status/auth behavior was not changed or tested by the fixture's minimal anonymous 401 boundary. Similarly, the reduced product projector demonstrates explicit allowlisting; it is **not** a replacement production catalogue service or a security audit of every live public field.

Browser inspection used a new temporary Chrome tab on the isolated first listener (**59302**, PID **16480**) and confirmed all seven required outcomes, actual main content, trusted/missing canonicals, expected robots and zero script tags. Script execution was denied by CSP; no JavaScript enable/disable setting or user session was altered. Provider images were intentionally blocked, so this is not proof of final photography/layout parity. The tab was closed.

After browser inspection, the execution channel's stdin was unavailable for the planned graceful input shutdown. The exact proof command/PID was verified and only that temporary process was stopped. The harness was refined to handle input EOF and measure actual private-route read deltas; the pack fixture uses the existing DTO's `minimumUnits` naming. A final normal run again passed all **23** checks on temporary port **59457**, PID **18544**, then closed automatically. Both temporary listeners/processes were confirmed absent. Existing backend **21544** and frontend **9080** were not restarted.

Final synthetic responses were **734–2,762 bytes**; loopback request/render checks took **2.78–53.97 ms**. These numbers are local fixture observations, **not** production latency, throughput, provider cost or Core Web Vitals. No full frontend build, regression suite or connected mutation was run.

### What this proves and does not prove

It proves the installed Node/React/Express toolchain can deliver semantic initial HTML with shared metadata and correct failure/private boundaries, and that the prepared Sanity renderer can be reused with native fixture data. It proves bounded public projection and context escaping in this reduced proof.

It does **not** prove whole-App SSR compatibility, production hydration, design/animation parity, multi-instance cache correctness, full DTO coverage, pricing/stock calculations, production RBAC, Vercel proxy status/CSP/header forwarding, Belmo capacity or real unpublish-to-cache latency. Those are explicit subsequent gates, not successful tests inferred from this proof. The proof does not replace SSR engineering with hand-written permanent templates.

## 5. Coherent technical delivery plan

### Initial HTML, social metadata and HTTP outcomes

- Use the same public route policy for server HTML and client navigation. Preserve saved-active → route-specific bundled defaults for static pages; inactive/absent rows do not override. Catalogue and Sanity retain ownership. Policies retain their held static source/wording until the coordinated content cutover.
- Return 200 for ready published public content, including out-of-stock products; 404 for confirmed missing/unpublished identities; 503 plus Retry-After for essential provider failures. Keep optional decoration failure separate from essential route data. Never turn a provider outage into a 404 or populated prototype 200.
- Supply canonical/robots/OG title/description/type/URL and validated actual image in initial HTML; use equivalent `X-Robots-Tag` for private/error states. No arbitrary request header supplies canonical origin. Public `noindex` is a content/release decision, not a global shell tag later removed by JavaScript. [Google's JavaScript SEO guidance explains rendering dependencies and cautions around initial noindex](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).
- Match client and server route normalization. Filters remain usable but noindex, with clean owning canonical; do not turn query combinations into landing pages. Do not reuse stale head/body data when navigating between entity/private/error routes.
- Alias redirects require a separately approved fixed mapping: terms aliases, return-policy, tester-packs and validated pack-ID → owning slug. Propose 308 for approved permanent GET/HEAD redirects; do not redirect APIs/mutations or guess an entity from invalid input. Reject malformed/unsafe paths; true unknown routes return 404 rather than redirecting to Home. Status-preserving behavior must be tested through the actual hosting layer.

### Sitemap and robots.txt

Build a bounded sitemap/index from the **same eligible identities and owning publication rules** as rendering: six static pages, canonical published product/pack slugs, valid published/noIndex-false articles and approved policy routes at their current release state. Include public listings only when their readiness is established; omit Admin/auth/utility/search/filter URLs, aliases, draft/unpublished and missing/unavailable entities. Do not infer category/collection detail URLs from SEO fields. Use real modification timestamps, not generation time for every URL.

Reuse the blog sitemap's validation, duplicate detection, source/output bounds and XML escaping. Plan complete pagination/chunking with no silent truncation, an atomic generation view and withdrawal/invalidation handling; a failed source must not produce a falsely complete empty sitemap. Whether to serve a previous sitemap during transient failure requires an explicit maximum-age/withdrawal policy.

Serve actual `text/plain` robots and XML MIME sitemap responses ahead of document routing. A reviewed robots file can reference the trusted sitemap origin and manage crawl budget, but is **not** authentication or a reliable noindex substitute. Avoid disallow rules that prevent crawlers from observing required noindex responses. Preview/staging indexing controls must be explicit; do not apply a universal initial noindex to the intended public production release. No robots/sitemap file or indexing setting was created here.

### Structured data

Generate future JSON-LD from the same validated visible snapshot: Organization from approved public business settings, BreadcrumbList from established routes, Article from the published Sanity article, Product only from authentic catalogue/variant data. Include real approved review aggregates only when supported; no fabricated ratings, claims or stock status. A configurable pack has no independent fixed price; omit an unsupported Offer rather than invent one. Manual purchasing/global restrictions must be accurately represented, not equated with stock. Review eligibility before advertising an Offer while ordering is disabled. Escape script-context JSON safely and validate output; schema presence is not a rich-result guarantee. No structured data was implemented by the proof.

### Freshness and cache invalidation

Start with `Cache-Control:no-store` for public dynamic HTML and all private/error/preview responses, matching the prepared blog safety approach. Query current published authority and bound provider deadlines/work/response size. Do not use stale-if-error for withdrawn content or a default sample catalogue on outages.

Later caching is an optional measured phase, requiring a public-only key (canonical route, normalized meaningful query, compatible build/content version; never cookies/actor), single-flight request handling, bounded TTL and authenticated invalidation after committed changes. Address product publication/media/SEO/pricing, stock/purchasing, collection/category membership, public settings, genuine reviews, Sanity publish/unpublish and scheduled promotions. A public snapshot must expire **before the next known promotion/pricing boundary**; a publication event must invalidate HTML and sitemap consistently. Do not add webhook-triggered privileged writes or a public purge endpoint without authentication/replay/rate-limit review. No existing complete cross-provider invalidation pipeline was found.

Vercel external-origin rewrites are documented, but caching defaults vary with project age/settings. The vendor's [2026 cache-default change](https://vercel.com/changelog/vercels-cdn-now-respects-cache-control-headers-from-external-origins-by-default) says new projects honor origin caching headers while existing projects can opt in; path-level opt-out remains available. Consequently, neither a rewrite nor one local header proves effective cache behavior. Confirm deployed `Cache-Control`, CDN-specific headers, cache status, Age, private-path bypass and actual expiry/purge across Vercel and Belmo before release. Do not assume general Vercel ISR or tag purge is already configured.

### Eventual official-domain migration

Keep `https://royalfusion.vercel.app` authoritative now. A later approved move must coordinate domain ownership/DNS/TLS, existing legacy-site retirement, route-by-route permanent redirects, Vercel/Belmo routing, shared canonical constant, server primary origin, Sanity native canonicals, public client configuration, sitemap/robots, structured data, auth/CSRF callbacks and approved static overrides. Release 015 database/server/shared validation pins the currently trusted origin: a future domain change requires a separately reviewed compatible database/application release, **not just an environment edit**. Preserve legacy path/query intent, avoid redirect chains/open redirects, snapshot approved configuration/content and verify rollback constraints. Keep the legacy site's policy content out of the new source until its coordinated cutover. No custom-domain change is part of this task.

## 6. Hosting prerequisites and operational risks

[Belmo documents long-running Node/Express services, monorepo root/build/start configuration and `$PORT` routing](https://belmo.io/docs/deploy-an-api). That makes the proposed origin compatible in principle. It does **not** verify this service's plan, resources, persistent storage, deploy root, shutdown behavior, asset access or rollout controls. No dashboard configuration or billing information was available. Budgeting must include render CPU/memory, provider reads, origin availability and Vercel transfer/requests; no price estimate or free-capacity assumption is justified here.

Before integration/release, obtain and record:

1. **Vercel project evidence:** effective root/build/output configuration, active deployment/branch, actual API/document/XML rewrite precedence, header/status/redirect forwarding, caching mode and access to restore the previous approved route map. Do not restore the intentionally deleted root file as a shortcut.
2. **Belmo service evidence:** actual repository root, Node version, install/build/start commands, `$PORT`, resource/time limits, deployment artifact layout and rollback access. Establish whether the API service can safely host SSR load or requires isolated capacity. Confirm logs are redacted and requests are drained on termination; vendor documentation is not an exercised project rollback.
3. **Artifact contract:** server bundle and exact client manifest/assets from the same release; deploy ordering, asset retention, failure recovery and cleanup. Avoid tying the API's working release to a partially uploaded frontend build. Current root and backend build/start scripts do not establish this pairing.
4. **Data/security boundary:** explicitly allowlisted public catalogue/settings DTOs, published-only Sanity client, no Owner/Viewer-token draft client in public loads, request-scoped state, safe URLs/Portable Text/serialization and route-specific CSP. Existing script-free blog CSP cannot be loosened globally to make React hydration work. Review only the required scripts/fonts/images/video/connect origins and inline-script nonce/hash strategy.
5. **Functional/design parity:** real route data fixture coverage, matching hydration without recovery errors, responsive visual checks, retained hero/video/animations, filters, pack builder, cart restore and protected auth behavior. Compare initial HTML with hydrated content; prevent duplicate trees and initial content hiding. Keep authoritative checkout/pricing revalidation untouched.
6. **Availability/load checks:** bounded provider failures, 404 versus 503, time budgets before headers, concurrency isolation and realistic provider latency. Fixture timings are insufficient for a capacity/SLA decision.
7. **Release approvals:** public content/indexing approval, policy cutover coordination, deployed configuration/security evidence and rollback rehearsal. SEO save/publication, policy CMS, ordering and media V2 remain independently restricted.

## 7. Phased implementation and rollback proposal

| Phase | Work after separate authorization | Exit gate |
| --- | --- | --- |
| A — Hosting and contract readiness | Obtain the hosting evidence above; define public DTOs, route/status and artifact contracts; snapshot approved route/configuration versions | No unknown delivery boundary or credential exposure path |
| B — Universal public views | Extract public presentation, request-scoped loaders and matching client/server entries; use existing services/metadata; keep private/commerce code outside SSR | Fixture initial HTML + hydration + security + responsive parity; no live content writes |
| C — Controlled document pilot | Pilot approved public routes on an isolated approved preview; align native blog body/head composition, alias/status/error handling and CSP | Actual same-origin proxy HTML/status/header/assets verified; no bot-specific content |
| D — Technical delivery | Add reviewed sitemap/robots/social/structured-data generators from the same eligibility snapshot; start no-store | Correct MIME/status, truthful data, withdrawal and fallback checks; separate indexing approval |
| E — Production rollout and later optimization | Deploy compatible artifact pair and approved route map; measure performance; only then consider caching or stable-page prerendering | Rehearsed rollback, real freshness bounds, owner content/indexing authorization |

Rollback should first stop forwarding affected documents to the new renderer using the **previous approved route map**, and restore the matching client/server artifacts together. Keep APIs/authentication/security and business data unchanged. Restore safe private/error headers; do not assume a successful rollback to the existing SPA also preserves the new SEO capability. Record that initial-HTML SEO would regress if the old shell is selected. Purge only affected caches and never restore withdrawn/unpublished content from stale artifacts. Retain approved content/configuration hashes and the versioned release pair; no database rollback is required for this rendering proposal. Actual hosting rollback permissions and behavior remain to be demonstrated.

## 8. Preservation and outstanding blockers

No application source, configuration, package/lockfile, routing file, database object, live document, environment, permission or feature flag was changed. No services on **4177/5173** were restarted; no indexing, policy CMS, media V2 or ordering activation occurred. Release 015 remains SHA-256 **`d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1`**. Environment/policy-control/intentional checkout-test/frontend routing fingerprints match the pre-task baseline; root `vercel.json` remains absent. The pre-existing working-tree changes are preserved.

The rendering approach is recommended, not activated. **Outstanding blockers:** effective hosting/project settings, compatible build/artifact deployment, public server loader/DTO implementation, render-safe component extraction, hydration/design parity, public CSP, actual resource capacity, cache/withdrawal guarantees and owner-approved release/indexing procedure. There is no demonstrated need for a database migration, new CMS, framework migration or privilege change merely to implement rendering. Any later requirement for such a change needs separate review.

Only the isolated proof and scoped document/source-integrity checks were run. No full tests, production build, connected SQL/writer, save, service restart, commit, push or deployment occurred. This assessment does not claim Google indexing, social crawler cache freshness or production initial-HTML correctness is already solved.
