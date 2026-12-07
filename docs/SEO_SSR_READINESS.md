# Phase A — hosting and public SSR contract readiness

**Assessment date: 6 December 2026, Asia/Karachi. Assessment and contract preparation only.**

**Current status — DEFERRED BY OWNER, 6 December 2026.** The Owner removed the SSR capacity assessment and full SSR implementation from the current Royal Fusion launch scope. The benchmark was manually interrupted and has been cleaned up. It was **not completed or accepted as capacity verification**; full SSR was **not implemented**. Phase B is not authorized and must not resume without a new explicit instruction.

The original Phase A technical verdict was NO-GO pending the hosting evidence and contract gates in section 9. Those are retained as historical prerequisites for any future SSR work, not active SSR requirements for the Owner's current launch scope. No conclusion about other launch requirements is implied. Vercel evidence and subsequent Owner-verified Belmo facts below remain useful. Proposed SSR contracts are archived design material, not installed APIs, settings or completed functionality. Existing initial-HTML/rendering limitations have not been solved by this deferral.

No application source, package/configuration, environment, hosting settings, database objects or live content were changed. Backend **21544** remained the sole local listener on port 4177. No service was restarted. Release 015, ordering restrictions, policy CMS/media V2 holds and intentional working-tree exclusions remain intact.

## 1. Evidence and provenance

Read `SEO_RENDERING_ARCHITECTURE.md`, `SEO_METADATA_FOUNDATIONS.md`, `SEO_SETTINGS_ADAPTER.md`, `PROJECT_CONTEXT.md` and the relevant public DTOs, mappers, settings/media/publication controls and deployment files. No separate project handoff or applicable ancestor/repository `AGENTS.md` was found. The old project context describes prototype behavior; the later module documentation and current implementation take precedence. The previous 23-case rendering proof and seven browser observations were **not rerun** in this phase.

Local source checkpoint: branch **`phase2-canonical-variants`**, base commit **`07372c021c5802f02a3836a5ece8afebd64a1b87`**. The working tree contains extensive pre-existing changes. A base Git SHA is not a fingerprint of this full working implementation, and neither is proof of a deployed release.

Evidence categories used here:

- **Dashboard:** rendered, authorized Vercel project/deployment/settings/source/resource/CDN pages. No tokens, cookies, private environment values or internal browser APIs were extracted.
- **HTTP:** fresh anonymous GETs of a small set of existing public endpoints/assets, with no cache purge, synthetic authorization or write request.
- **Repository:** current source/configuration. These establish local intent only unless separately corroborated by deployment evidence.
- **Proposed contract:** requirements for a later implementation; never presented as already enforced.
- **Unknown:** insufficient authorized evidence; requires the Owner material specified below.

Evidence directory outside Git:

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\seo-ssr-readiness-20261206\
  baseline.json
  http-evidence.json
  hosting-evidence.json
  integrity.json
```

The hosting record is a sanitized transcription of observed configuration, not a session/HAR export. No unnecessary database backup or connected database diagnostic was performed. The zero SEO/audit inventories and authenticated Release 015 readiness are retained from the approved checkpoint, not freshly asserted from a database read in Phase A.

## 2. Hosting verification — Vercel

Existing authorized session: [Royal Fusion project](https://vercel.com/royal-fusion/royal_fusion). Dashboard access succeeded. An optional authentication-setup prompt was dismissed without enrolling credentials or changing permissions. No Save, deployment, rollback, routing mutation or cache-purge operation was submitted.

### Confirmed project and deployment evidence

| Item | Actual evidence / qualification |
| --- | --- |
| Project / account tier | `royal_fusion` in Royal Fusion; Hobby shown. No extra plan capacity is assumed. |
| Current production deployment | **`B5Eedhqk2UYLD1LQCDZHzjEcLms6`**, Ready, Production, **Current**, domain `royalfusion.vercel.app`. |
| Active source | Branch **`main`**, commit **`d671e05b0f20431748520421842ff5a4ac78ba13`**, “Harden fulfillment migration CRLF compatibility”. This differs from the local source checkpoint. |
| Deployment URL | `https://royalfusion-8rnn3lsc4-royal-fusion.vercel.app`; branch alias also displayed. |
| Project root | **`frontend`**. “Include files outside the root directory in the Build Step” enabled. Skip unaffected deployments enabled. |
| Framework | **Vite**. |
| Build command | Override **off**; framework-default field shows ``npm run build` or `vite build``. No custom command value. The exact command executed by the current deployment was **not recovered from its build log**; do not replace this uncertainty with a guessed command. Local frontend script is `tsc -b && vite build`. |
| Output directory | Override **off**, preset default **`dist`** displayed. Actual deployment Resources contains **54 static assets**, including hashed JS chunks. |
| Install / development command | Overrides **off**; framework auto-detection / default `vite` shown. Exact deployed install command remains unverified. |
| Node configuration | **24.x** in loaded build settings and Deployment Settings. This is configuration evidence, not an execution-log fingerprint of the Node binary used for the old build. |
| Build resources | **Basic, 2 vCPU, 8 GB memory** shown. These are Vercel **build-machine** resources, not Belmo runtime or SSR capacity. |
| Other deployment settings | On-demand concurrent builds disabled; production-build priority enabled; skew protection **disabled**; deployment checks show none configured; rolling releases disabled. |
| Functions | Deployment Resources shows the static-asset inventory, with no deployed SSR function presented. Function defaults shown elsewhere do not prove an SSR function exists or supplies usable origin capacity. |
| Rollback | Project Overview's **Instant Rollback** control was enabled. No rollback was attempted and no eligible target/restore result was verified. Current settings display 30-day retention for deployment categories; this does not guarantee a particular prior production artifact remains recoverable. |
| Edge overrides | Project **CDN → Routing Rules** shows **0/100**, “No Routing Rules”. No additional project routing rule was observed. This does not replace examination of deployment-generated routing. |
| Cache controls | CDN Caches page exposes purge controls; **none used**. It did not establish the project's effective external-origin cache-mode setting. A purge UI is not evidence of an installed invalidation integration. |

Settings and deployment evidence:

- [Build and Deployment](https://vercel.com/royal-fusion/royal_fusion/settings/build-and-deployment)
- [Current deployment](https://vercel.com/royal-fusion/royal_fusion/B5Eedhqk2UYLD1LQCDZHzjEcLms6)
- [Deployment Source](https://vercel.com/royal-fusion/royal_fusion/B5Eedhqk2UYLD1LQCDZHzjEcLms6/source)
- [Deployment Resources](https://vercel.com/royal-fusion/royal_fusion/B5Eedhqk2UYLD1LQCDZHzjEcLms6/resources)
- [Project Routing Rules](https://vercel.com/royal-fusion/royal_fusion/cdn/routing)

### Deployed routing versus local routing

The actual deployment Source viewer at the production SHA contains:

```text
frontend/vercel.json:
  /api/:path* -> https://royal-fusion-3fd8.onbelmo.uk/api/:path*
  /(.*)      -> /
```

It has **no blog-sitemap rewrite or explicit response-header block** in that file. The current local `frontend/vercel.json` additionally contains the blog-sitemap rewrite and its rewrite-cache opt-out header. That newer local content is not evidence of current production behavior. The old deployment also contains a repository-root `vercel.json` with a catch-all to `/index.html`; the current intentional local deletion remains untouched. The configured project root is `frontend`; do not restore the root file or assume both files are merged.

### Fresh public HTTP evidence

No cache-busting, host manipulation, write or credential-bearing requests:

| Request | Observed response |
| --- | --- |
| Vercel `/about` | **200**, `text/html`, 1,053-byte empty-root SPA shell; `x-vercel-cache:HIT`, Age 90,675, `Cache-Control:public, max-age=0, must-revalidate`. |
| Vercel `/seo-readiness-missing-route` | **200**, identical shell/hash. Confirmed missing-document status gap. |
| Vercel `/blog-sitemap.xml` | **200 HTML**, identical shell/hash; not XML. Consistent with the production source's absence of that local-only rewrite. |
| Vercel `/api/health` | **200 JSON**, 168 bytes; same response fingerprint as direct Belmo health. `x-vercel-cache:MISS`, no Age. Proves functioning API proxy for this request. |
| Direct Belmo `/api/health` | **200 JSON**. No `Cache-Control` header observed. No runtime/root/resource identity is exposed by this response. |
| Actual deployed `/assets/index-BfOtbJjK.js` | **200 JavaScript**, 665,176 bytes; `x-vercel-cache:HIT`, same public max-age=0 cache directive. Confirms real static-asset delivery. |
| Vercel `/assets/seo-readiness-missing.js` | **200 HTML**, same shell; missing assets also fall through to document content. This must not become a hydration fallback. |

Shell SHA-256: `087761de0da4104dd0012d38ff29608163c1607b9aee87f7c6985aaea6563e13`. The real JS and HTML are separate resource bodies; the shell is not route-specific SSR.

The proxied API preserved observed upstream Helmet CSP, `X-Content-Type-Options:nosniff`, `Referrer-Policy:no-referrer` and HSTS. The direct health response had no cache directive; its Vercel-proxied response gained `public, max-age=0, must-revalidate`. The document/asset samples had no CSP or X-Robots-Tag. **A single MISS does not prove API responses cannot be cached**, nor do these samples prove how a future no-store/404/503 response will pass through every proxy layer. No synthetic HTML/error endpoint was added to test this. Effective external-origin no-store and status/header propagation remain a preview-release gate.

### Remaining Vercel evidence — exact Owner navigation

These are read-only steps; do not edit fields or execute any action:

1. Open the **current deployment link above → Deployment → Build Logs**. Expand the log and capture the command lines showing install, build invocation, Node version if present, output location and completion. Required image **V1: executed build commands**. Redact any sensitive log values; no full environment or HAR export.
2. Open **Project → CDN → View Routing Order**, and **CDN → Routing Rules → History**. Capture current effective ordering and any configuration that changes external-origin cache handling. Required image **V2: routing/cache behavior**. If the project UI does not expose that setting, return that fact instead of guessing.
3. Open **Project → Deployments**, filter Production, select a **previous Ready** production deployment and inspect its available actions without confirming rollback/promotion. Required image **V3: available rollback target**, showing deployment ID/source commit/status and action availability. Keep a read-only record of the current production ID above. If no target is retained, report that recovery prerequisite explicitly.

The other Vercel settings were directly observed; repeated screenshots of them are not required unless they change. An exercised rollback is **not authorized by Phase A**.

## 3. Hosting verification — Belmo

### Subsequent Owner-verified checkpoint — 6 December 2026

The Owner supplied the following verified project/plan evidence after the original dashboard inspection. These facts supersede the corresponding **unknowns**, but do not establish unobserved execution logs or recovery capabilities:

| Item | Newly verified evidence |
| --- | --- |
| Plan / allocation | **Starter Free; 0.5 vCPU and 512 MB RAM per service**. One service allowed, already occupied. |
| Repository / branch | `imranbashir26/royal-fusion`, **main**. |
| Deployed revision | Short SHA **`d671e05`**; consistent with the observed Vercel production revision, but the full Belmo SHA has not been independently recovered. |
| Actual service root | **`backend`**. This differs from the current local Nixpacks repository-root intent; do not treat that local file as the effective deployed build plan. |
| Build / start | **`echo "No build step required"`** / **`npm start`**. No SSR/client-manifest build is established. Exact install command remains unknown. |
| Health / deployment | Health check **`/api/health`**, recent production responses **HTTP 200, 348–379 ms**. Auto-deploy **disabled**. These are existing health observations, not an SSR load profile. |
| Logs | Runtime log retention **30 days**; original startup logs inaccessible. Retention of logs is not retention of deployable artifacts. |
| Solo | **$7/month** unlocks monitoring, with **no CPU/RAM increase**. It is not a capacity remedy. |
| Hobby | **$19/month**, three services, same per-service capacity. Could enable service separation; does not increase one process's budget. |
| Pro | **$35/month**, **1 vCPU / 1 GB RAM per service**. No capacity benefit is asserted without later profiling. |
| Rollback | Instant rollback advertised on Hobby/Pro, **not Starter**. A functioning retained rollback target/manual recovery procedure has not been verified for the current service. |

Prices/capabilities above are attributed to the Owner's verified evidence, not inferred from vendor documentation or a new billing inspection. Exact deployed Node version, provider/request/startup/shutdown timeouts, port mapping, artifact availability/retention and a usable recovery mechanism remain **unverified**. The occupied one-service limit precludes assuming a second Starter origin can be added.

The separately authorized isolated capacity assessment was manually interrupted and then **formally deferred by the Owner**. No `SEO_SSR_CAPACITY_ASSESSMENT.md` report was produced, no production capacity conclusion is accepted, and no partial benchmark result closes a readiness gate. Disposable benchmark code/data were removed after process shutdown. No hosted setting, application dependency, command or deployment was changed to reconcile the local/deployed differences.

### Original direct-access observation

[Dashboard](https://dashboard.belmo.io/) displayed a sign-in/create-account form in the existing Royal Fusion browser profile. No existing authenticated Belmo session was available. No sign-in, account creation, OAuth authorization, password entry or provider API credential extraction was attempted.

### Verified local deployment intent, not deployed configuration

`nixpacks.toml` is important evidence not covered in sufficient detail by the earlier architecture assessment:

| Local file declaration | Consequence |
| --- | --- |
| Base directory comment requires repository root `/` | Dashboard base directory must be corroborated; backend-only root would exclude required shared/workspace files. |
| `providers=["node"]`; `NIXPACKS_NODE_VERSION="22"`; `NODE_ENV="production"` | Node 22 intent. The setup names `nodejs_22` with a pinned Nixpkgs archive and no overlay. A source comment describes 22.23.3, but no live build/runtime output verifies that exact version. |
| Install runtime check | Requires major 22, minor at least 12; root package engine constraint is separately `^22.20.0 || ^24.0.0`. Do not assume the dashboard/runtime honors either merely because files exist. |
| Install | `env -u NPM_CONFIG_PRODUCTION npm ci --workspace @royal-fusion/backend --include-workspace-root=false --omit=dev` |
| Build | Only a Node-version check; **no frontend, client manifest or SSR build**. |
| Start | `npm run start --workspace @royal-fusion/backend` → `node server/index.js`. |
| Precedence warning | Dashboard/CLI/NIXPACKS overrides can take precedence. Their deployed values are unknown. |
| `.dockerignore` | Excludes environment files, local dependencies and `dist`/`dist-ssr` outputs. Local generated output is not a deployment-artifact delivery mechanism. Runtime secrets are meant to remain outside builds. |
| Backend dependencies | Backend does not directly declare React/React DOM and has no build script. The production backend-only install is **not an SSR runtime/build dependency contract**. Do not rely on root development dependencies or incidental transitive installation. |
| Application port | `Number(process.env.PORT || 4177)` in Express. The live provider-assigned port, routing target and process command remain unknown. Local port 4177 is not proof of Belmo's port. |

**Unverified at the original inspection:** actual service identity/source SHA/branch/root, Node binary, effective commands, port, CPU/memory and recovery capabilities. The subsequent Owner checkpoint above resolves the listed allocation/root/build/start/branch/short-SHA facts. Still outstanding: full runtime/install/port evidence, instance count/region, request/idle/startup/shutdown timeouts, restart/OOM behavior, filesystem persistence, artifact retention/access, deployment traffic switching and an operable recovery mechanism. No vendor documentation has been substituted for project evidence.

### Exact Owner evidence procedure

1. Open `https://dashboard.belmo.io/` and sign in personally to the **existing** account. Do not create an account/service or change permissions. Select the existing service whose public endpoint is **`royal-fusion-3fd8.onbelmo.uk`**. Required image **B1: service identity**, showing that endpoint, service name, status and region/instance count if present.
2. In that service's existing source/build configuration view, capture **repository, deployed branch/SHA, base/root directory, builder, Node/runtime selection, install/build/start commands and whether command overrides are set**. Required image **B2: effective commands/source**. Do not click Save or reveal environment values. The authenticated panel labels/sub-URLs are **not verified**; use the matching existing service panel rather than an invented URL. Include its visible navigation labels in the screenshot so follow-up steps can be exact.
3. In the current successful deployment's **build and runtime logs**, capture only sanitized lines proving Node version, resolved build plan/commands, start command and listening/assigned port. Required image **B3: executed runtime evidence**. Do not expose secret-bearing log lines or dump `env`.
4. In the service's resource/network/health configuration, capture **CPU, RAM, instance count, internal port/PORT mapping, request/idle timeout, health/startup timeout and shutdown grace period** wherever exposed. Required image **B4: limits**. If not exposed, obtain a written answer from Belmo support for this exact service; generic plan marketing is insufficient. Do not open a shell or run a command as part of this request.
5. In deployment history, identify the **current** and a **previous successful retained** deployment and available rollback/view-artifact controls, without starting them. Capture how files/build artifacts are retained and whether storage survives restart/redeployment. Required image **B5: recovery/artifacts**. If the UI has no artifact inspection/retention evidence, report the limitation; do not assume persistent disk or usable historical images.

Keep screenshots focused on non-secret configuration. Hide personal email, credentials, tokens, connection strings and environment values. Return missing fields as **unknown**, not inferred values. Until B1–B5 or equivalent authorized evidence exists, the origin/runtime and artifact deployment boundary remains open.

## 4. Proposed public data and request contracts

These are **allowlists**, not permission to query/serialize whole records. Existing owning API/DTO contracts remain authoritative; the proposed SSR adapter is an additional strict read projection, not a writer or replacement commerce service. Unknown fields are never spread into the render model/bootstrap. Malformed required fields fail the owning source; optional absent fields retain existing documented semantics. Existing schema limits, URL validation and safe text constraints apply.

### Snapshot envelope

Proposed `PublicSsrSnapshotV1` has exactly:

```text
schemaVersion: 1
buildId: immutable compatible client/server release identity
route: { pathname, search }                 // validated, bounded route/query identity
assembledAt: ISO UTC instant
outcome: ready | missing | unavailable
metadata: { title, description, canonical, robots,
            ogTitle, ogDescription, ogImage, ogType, state, source, eligible }
layout: PublicLayoutV1
page: one route-discriminated public page payload
```

This is **not** `contractVersion:15`. No SEO/Admin revision, actor, request credentials, audit record or private settings snapshot belongs here. `assembledAt` means request assembly time, not an atomic cross-provider database snapshot. Keep provider/pricing timestamps where the public contract requires them. A ready entity requires matching path/slug and explicit published/active evidence before metadata eligibility; stock/purchasing alone cannot establish publication.

### Exact nested allowlists

| Model / ownership | Allowed fields; all other fields excluded |
| --- | --- |
| Layout settings / active public projection | `brandName, logo, favicon, currency, whatsappNumber, phoneNumber, emailAddress, businessAddress, instagramLink, facebookLink, tiktokLink, youtubeLink, footerDescription, copyrightText, announcementEnabled, announcementText, announcementCtaLabel, announcementCtaUrl, googleMapsUrl`. Preserve actual consumers and bundled branding; do not activate ignored settings or use private `site_settings`. |
| Resolved homepage hero | `enabled, eyebrow, heading, subtitle, image, imageAlt, primaryCta:{label,url}, secondaryCta:{label,url}` as a proposed **resolved view model**. Resolve existing canonical/legacy hero aliases, Sanity projection, active public settings, campaign precedence and bundled fallbacks once through the existing semantics. Do not forward raw homepage JSON. Preserve existing local video/mobile poster and rendering controls as bundled presentation, not a new writable CMS field. |
| Other homepage public inputs | Only existing projected `collectionTitle, collectionText, collectionCopy, giftTitle, giftCopy, promotionalBannerText, featuredProductIds, bestSellerProductIds, featuredCategoryIds, featuredProductSlugs, featuredCategorySlugs` when actually consumed; IDs/slugs validated. Unused fields may be omitted, but no new behavior inferred from them. Existing static section content/design stays bundled. |
| Public promotion | Exactly `id, title, subtitle, image, imageAlt, ctaText, ctaLink, position, enabled, startDate, endDate, displayOrder` from the existing public mapper. Only active, currently valid entries at the public read; deterministic ordering. No internal campaign body/name/Cloudinary ownership identifier is needed. Honor announcement/hero placement behavior and existing precedence. |
| Shipping display | Either `{available:false}` or `{available:true, source:'shipping_methods', defaultShippingFee, freeShippingAbove}` from the validated authoritative display read. Preserve the neutral checkout-confirmation fallback. Do not use the protected Admin shipping endpoint, historical display projection, hardcoded stale charges or a checkout quote as a cacheable public claim. |
| Payment display | `id, name, active`, limited to existing COD/Bank Transfer public display semantics, if needed by the rendered public view. No bank-account details, instructions, receipts or payment-session data. Unknown configuration must not be represented as newly enabled purchasing. |
| Product / catalogue | `id, slug, name, status, active, commerceKind, seoTitle, seoDescription, category, collection, gender, price, oldPrice, rating, reviewCount, image, gallery, videos, badge, description, shortDescription, notes, scentFamily, fragranceProfile, longevity, sillage, occasion, sizeOptions, variants, variantIdentityScope, stock, isBestSeller, isFeatured, isAttar, isNewArrival, isPremium, cardImage, cardHoverImage, cardBackgroundColor`. Existing optionality/types remain; `commerceKind` is `standard`/`tester` here, not a pack. Only fields needed by that route are bootstrapped. `notes` is exactly `top, middle, base` string arrays; `sizeOptions` exactly `label, value, price`; no new interpretation of inventory or prices. |
| Variant / catalogue | `id, productId, optionName, optionValue, sku, regularPrice, salePrice, effectivePrice, saleActive, pricingAt, validUntil, stockQuantity, active, available, displayOrder`. Preserve canonical variant IDs and monetary types/rounding. Browser monotonic expiry/state fields are reconstructed by the existing client refresh rules, not serialized from the server's clock. |
| Product video | `id, url, posterUrl, altText, displayOrder`, existing approved public media only. No upload signatures, source credentials or ownership transfer. Media V2 remains disabled. |
| Pack / existing PublicTesterPack | `id, packId, commerceKind, name, slug, sku, image, gallery, videos, description, shortDescription, seoTitle, seoDescription, scentFamily, categoryId, status, active, catalogRevision, definitionRevision, mode, minimumUnits, maximumUnits, fixedRegularPrice, fixedSalePrice, regularPrice, salePrice, effectivePrice, saleActive, manualAvailable, available, availablePackCount, stockAvailable, orderingEnabled, purchasable, components, allowedVariants`. Public pack definition/revision values are existing public commerce data; they are not Admin SEO write revisions. Preserve the published, active, `tester_pack` identity and current fixed/configurable semantics. |
| Pack tester option | `testerVariantId, productId, name, sku, image, volumeMl, regularPrice, salePrice, effectivePrice, saleActive, stockQuantity, quantityPerPack, active, displayOrder`. Never replace canonical tester variant IDs with parent product IDs. Do not reimplement component feasibility or fabricate parent stock. |
| Category / catalogue | `id, name, slug, description, icon, seoTitle, seoDescription`; require source-proven public visibility. No invented standalone landing route or transferred SEO ownership. |
| Collection / catalogue | `id, name, slug, description, heroCopy, featuredProductSlug, bannerImage, displayOrder, featured, active, productIds, seoTitle, seoDescription`; preserve membership order and intentional multiple memberships. Only public active collection data; no catalogue mutation. |
| Finder / current public projection | `key, label, descriptors, copy, iconKey, productId, displayOrder`; retain fixed types, eligible owning product and all current mapping/activation semantics. No additional assignments or AI behavior. |
| Approved review display | `id, productId, name, city, rating, product, text`, only when supported by the existing public review projection and linked published product. Approved aggregation remains unchanged. No customer/account identifier, email, moderation notes or invented verified-purchase flag. |
| Curated testimonial display | Exactly `id, name, city, rating, text, createdAt, product, productSlug, productImage, imageCover` from the current public endpoint. Preserve approved/featured/public-product checks; never bootstrap hidden/deleted review snapshots as testimonials. |
| Public static metadata input | Existing mapped fields `active, slug, seoTitle, metaDescription, canonicalUrl, robots, ogTitle, ogDescription, ogImage`; active public rows for the fixed route allowlist only. Bundled defaults remain read-time values, never persisted. No protected `seo_snapshot_015` call or writer in public rendering. |
| Sanity article/listing | Existing `BlogSummary`/`BlogArticle` and pagination contracts in `shared/contracts/blogV1.ts`: `id, slug, title, excerpt, publishedAt, updatedAt, readTime, author, category, featuredImage, tags, seo`, plus `body` only for an article. Author: `id,name,bio`; category: `id,title,slug,description`; image: `asset:{_type,_ref,url,width,height},alt,crop,hotspot,caption`; crop/hotspot fixed numeric properties. SEO: `title,description,canonicalUrl,noIndex,ogImage`. Body only existing block/span/link/image unions. Pagination: `page,pageSize,total,totalPages`. No raw document, draft/version ID, author email, token, source map or private editorial metadata. |

Raw `products.select('*')`, `Record<string,unknown>` homepage/settings blobs and generic `StorefrontData` spreads are **not** accepted serialization boundaries. Existing normal catalogue loading must be wrapped/extracted into an explicit public server projection in Phase B. Do not import `backend/server/index.js` or browser startup modules to gain service access; those contain lifecycle/authentication effects and application startup.

### Request isolation and freshness

- One new immutable public render context per request: validated route, trusted configured origin, abort signal/deadline, owning source results and captured pricing/publication evidence. No module-global cart, customer, Admin/session, selected preference or response object. Parallel requests must not share mutable page state.
- Public data reads use existing public authority/RLS or an already approved public service projection. Never pass browser cookies, bearer tokens or Owner identity into the public data loader; never use the authenticated Sanity editorial client. No `Set-Cookie` or personalized HTML/bootstrap in the public renderer.
- Load only route-relevant data: About need not load all products; a detail needs its owning published identity/variants; Shop must retain the complete data semantics its current client filters require. Bounded pagination must detect completeness; do not silently slice the current catalogue to satisfy a size limit. If safe bounds cannot hold, stop that route's implementation for a reviewed pagination design.
- Sanity remains published perspective, draft/version excluded, `useCdn:false` for the request-time public server read, bounded timeout and no automatic retries. Public homepage content follows existing ownership/merge semantics; no Viewer-token draft read is substituted.
- Public page prices/availability use the owning authoritative result. Do not repeat pack calculations in SSR. Do not treat manual/global restrictions as inventory depletion. Assembly must reject an already-expired required pricing result; post-hydration revalidation and checkout remain authoritative. `assembledAt` does not promise a distributed transaction across Supabase/Sanity.
- Optional decorations may be omitted with neutral/fallback presentation according to existing behavior; essential entity/publication failures produce 503, never a fabricated published fallback or a missing-resource verdict. Do not revive old prototype products/articles or saved inactive announcements during failures.

## 5. Proposed route, status and error contract

The pure metadata resolver supplies head semantics; a separate validated route outcome supplies HTTP status. No metadata `eligible` flag alone authorizes indexing activation. No routing or HTTP behavior below was installed in Phase A.

| Route/outcome | HTTP | HTML / indexing contract |
| --- | --- | --- |
| Six canonical static routes `/`, `/shop`, `/collections`, `/attars`, `/about`, `/contact`, ready | 200 | Meaningful actual content and trusted canonical; existing active static override/default policy. Catalogue-dependent pages require ready data. |
| `/product/:slug`, Published/active standard or tester | 200 | Owning descriptions/media/variants; out-of-stock remains a published page. Existing stock/purchasing behavior unchanged. |
| `/discovery-packs`, ready | 200 | Real published list; explicit valid empty state if source genuinely empty, never sample packs. |
| Published canonical `/discovery-packs/:slug` | 200 | Fixed/configurable owning definition and actual purchasing labels; no invented fixed configurable price. |
| `/blogs`, valid supported pagination; `/blogs/:slug`, native published | 200 | Existing native SEO/noIndex/canonical/Portable Text authority. Empty first listing follows existing noindex behavior. |
| Confirmed missing/unpublished/deleted product, pack or article; unknown route; valid listing beyond end | 404 | Noindex, no stale entity canonical/image/body. Generic not-found content. |
| Essential provider timeout/failure, malformed owning DTO, missing compatible renderer artifact | 503 | Noindex, generic unavailable document, no leaked provider error/canonical/entity snapshot, `Retry-After:60`; no successful partial HTML. |
| Malformed encoding, invalid identity/query shape, unsupported structural parameters | 400 | Noindex; bounded invalid-request document. Valid existing Shop filters are preserved, not rejected merely for being non-indexable. |
| Valid Shop filter/search/sort combinations | 200 | Useful existing results; noindex,follow; clean `/shop` canonical and existing catalogue metadata ownership. No invented landing pages. |
| Recognized tracking-only parameters | 200 | Same ready public identity/canonical with tracking stripped, per the shared policy. |
| Existing four canonical policy pages | 200 when held static content available | Unchanged static content/metadata and established routes; no CMS cutover or rewrite of the held copy. |
| Approved fixed aliases / validated pack UUID alias | Future 308 after reviewed normalization decision | Trusted fixed target, no open redirect; verify owning pack slug before redirect. Preserve query semantics only where supported. Current client aliases stay unchanged until routing approval. |
| `/cart`, `/checkout/*`, `/wishlist`, private/account/auth families | Existing client shell/status semantics | Noindex,nofollow head/header, no public canonical or private bootstrap payload. Preserve auth/checkout success/recovery behavior. Do not apply a blanket 401 to every utility path. |
| `/admin/*` client document | Preserve existing login/protected client routing | Noindex,nofollow, no public data snapshot. Protected APIs independently retain actual 401/403. SSR does not grant an Admin session or rewrite the authorization model. |
| Unsupported document mutation method | 405 | Allow GET/HEAD and explicitly supported OPTIONS; no source mutation/body parsing through a rendering route. Never intercept API POST/PUT/PATCH/DELETE. |
| Renderer admission overload | 503 | No-store, noindex, short Retry-After; do not overload checkout/API processing to satisfy render work. Existing API rate limits remain independent. |
| `/api/*` | Existing endpoint contract | Registered before document matching; auth, Origin/CSRF, rate limits and error schemas unchanged. Never return SPA HTML for an API failure. |
| Known immutable JS/CSS/font/image asset | 200 / normal conditional semantics | Exact correct MIME/content, no document renderer. Missing asset **404**, no-store, never SPA 200. |

GET/HEAD status/header parity; HEAD has no body. No bot-specific output. Buffer and bound the complete response before committing status; do not stream a 200 shell and discover a missing/unavailable entity afterward. Error documents contain no raw exception, stack, SQL, credential, customer message or previous route data. Keep correlation IDs non-secret and diagnostics redacted; no subscriber/customer/credential payloads in render logs.

## 6. Proposed build, manifest and hydration contract

### Release artifact identity

One controlled build produces a **matching client/server pair**, not unrelated Vercel and Belmo rebuilds. Proposed release metadata:

```text
PublicRenderReleaseV1:
  schemaVersion: 1
  buildId
  sourceCommit
  approvedSourceTreeSha256
  lockfileSha256
  nodeVersion
  snapshotSchemaVersion: 1
  canonicalOrigin: https://royalfusion.vercel.app
  clientManifestSha256
  serverBundleSha256
  assetBase
  files: [{relativePath, publicUrl, mimeType, bytes, sha256}]
```

The approved source-tree digest must include the actual selected release source, since this dirty working tree is not represented by the base SHA. Exclude secrets, test artifacts, `.env`, local data/uploads and intentional exclusions from build input according to the approved packaging plan; never silently restore excluded files. No generated artifact is a database or token backup.

Require a Vite client manifest mapping entry chunks, imports/dynamic imports, CSS and assets, with matching server route-module information/preloads where used. Entrypoints/paths must be allowlisted, relative, traversal-free and resolve only under the immutable release directory. Never guess hashed filenames, evaluate a remote manifest or accept a request-supplied build path. Verify hashes/compatibility before a release becomes ready; keep manifests/server files non-public.

Proposed public asset namespace: **`/assets/releases/<buildId>/…`**, with exact URLs recorded in the manifest. This is a contract proposal, not an existing Vite base or routing setting. Retain all referenced chunks/CSS/fonts for the active pair and designated rollback pair(s). An old open page must still retrieve its matching lazy chunks after cutover. Current Vercel static deployments and `.dockerignore` do **not** establish a multi-version artifact retention mechanism. Select and verify the actual artifact-store/image/static-serving mechanism from the hosting evidence before Phase B; do not assume persistent Belmo disk, cross-deployment Vercel asset retention or cache residency.

The present Nixpacks production install/build must not be reused unchanged for SSR: it installs only backend production dependencies, omits build tools and builds no frontend/server artifacts. A future reviewed multi-stage build must make compiler/frontend tools available in its build stage and directly declare required SSR runtime dependencies in the runtime package. No package/configuration change is made here. Align the actual Node runtime used by the compatible pair; do not rely on Node 24 build settings proving compatibility with an unverified Node 22 origin.

### Hydration and private application separation

The public server entry must take a request-scoped validated snapshot and render the same public layout/page tree that its matched client entry initially uses. Use a static server location and no browser-only providers. Hydrate public content with the **same snapshot, build ID, route and deterministic initial values**, not a second fresh source read during first render. Preserve Framer Motion/hero/video behavior after hydration without initially hiding content or putting a preloader over it.

Cart, wishlist, customer auth/session, account modal, review/contact submissions, pack controls and other interactions remain client controllers/islands. Their initial shell state must match the server and then restore browser state; do not share Zustand singletons between server requests or reconcile/write browser persistence on the server. Published catalogue and pack data can render before controls are active; the existing backend remains the purchasing authority. Disabled purchasing stays disabled.

Keep the Admin/private application on its existing separate client entry/shell and guards. A public navigation into Admin must remove public metadata and must not transfer its bootstrap data into an authenticated context. Retain the existing navigation/scroll and unsaved-change protections; public hydration work must not rebase SEO drafts or remount protected editors unnecessarily.

Treat hydration recoveries as failures to fix, not warnings to suppress. Reject a mismatched/unknown snapshot or release before hydrating; retain a safe existing server document and explicit reload/recovery feedback rather than silently replacing it with an unrelated CSR tree. Client refresh begins after successful hydration and respects the request's original pricing timestamps and current route; ignore stale/late route responses. No default metadata is copied into saved fields or persisted.

## 7. Proposed CSP, serialization, timeouts and caching

### Route-specific security boundary

| Response class | Required approach |
| --- | --- |
| Public hydrated document | Explicit script/style/media/connect policy for its actual dependencies, nonce/hash-based executable scripts, `script-src-attr 'none'`, `object-src 'none'`, restrictive base/frame policy. No `unsafe-eval`, wildcard network origins or arbitrary HTML. |
| Private/Admin shell | Existing authenticated/client security boundary; no shared public bootstrap/cache. Review only its actual assets/connect needs; do not loosen API security to reuse a public document policy. |
| Static error document | Script-free, restrictive default sources, no remote connection or private payload; safe self stylesheet if used. |
| Existing JSON APIs | Preserve existing middleware/CSP/security behavior. Do not globally change Helmet for hydration. |
| Assets | Correct MIME/nosniff; immutable policy only for verified content-addressed/versioned URLs. Never apply long-lived caching to an error/shell. |

The observed API CSP (`img-src 'self' data:`, `script-src 'self'`, etc.) is not a tested public storefront policy: it would not authorize all current product/editorial media. Candidate **explicitly validated** public sources include self, the configured Supabase public origin, the configured public Sanity API/CDN and `cdn.sanity.io/images/6n1y88j4/production/`, plus existing Cloudinary cloud media. Restrict to exact configured hosts/namespaces and safe existing assets; no server-side fetch/probe of arbitrary media URLs. CSP `connect-src` must cover only actually retained browser clients, not the server's private credentialed clients.

Existing React/Framer inline style attributes and current HTML inline scroll script need specific treatment: preserve safe style behavior with a documented `style-src-attr` exception if required, nonce/hash permitted style elements, and a nonce/hash or external-module treatment for executable inline script. A nonce does **not** automatically authorize inline style attributes. Validate controlled style values and URLs separately; do not remove design behavior to make an untested CSP pass. This policy must be fixture/preview-tested before production and is **not enabled here**.

Bootstrap is inert JSON projected from the exact public allowlists, never raw HTML/JSON concatenation. Encode `<`, `>`, `&`, U+2028 and U+2029 safely before embedding; parse JSON rather than evaluate it. Use React's context escaping for text/attributes and the existing validated Portable Text/media components for editorial body content. No customer/session/token fields in data attributes, inline scripts, comments, logs or preload URLs. Prevent `</script>` breakout and unsafe CTA/media schemes. Do not serialize Sanity source maps, drafts or privileged configuration.

### Candidate initial admission and budget contract

These are conservative **proposed implementation limits for fixtures/preview**, not measured hosting guarantees or configuration changes:

- Total render-request deadline **8 seconds**, including queue time and provider work; cancel outstanding provider work on deadline/client disconnect. Essential upstream reads **at most 5 seconds** and no automatic retry. Preserve the existing Sanity timeout validation (50–10,000 ms configuration range, 5,000 ms default), but enforce the smaller remaining render budget. Do not silently change existing global API timeouts.
- At most **4 active public renders per process**, at most **16 waiting**, at most **250 ms queue wait**; admission failure returns 503/Retry-After instead of blocking the API indefinitely. At most **4 in-flight provider operations per admitted render**, shared underlying client/pool capacity bounded process-wide. Deduplicate repeated reads within one request; no cross-user mutable response sharing. Actual limits need adjustment only after resource evidence and isolated capacity checks.
- At most **1 MiB UTF-8 bootstrap** and **2 MiB completed HTML** initially; enforce owning body/node/text/collection limits before expensive work. Preserve existing blog work/span/text bounds. Do not truncate content, variants, memberships or catalogue completeness to claim success; unsupported size produces a safe failure and an explicit implementation prerequisite.
- Request-specific timers do not preempt synchronous React CPU work. Bound input complexity/work and concurrency, and profile render/event-loop time before selecting production capacity. The deadline is not a claim that an unbounded component can be safely interrupted.

### Initial cache behavior

Public dynamic HTML/bootstrap-bearing responses, private shells/previews and all errors: **`Cache-Control:no-store`**. Proposed proxy-facing `CDN-Cache-Control:no-store` / `Vercel-CDN-Cache-Control:no-store` where supported; verify end-to-end, not only origin headers. No public response ETag/304 optimization or cross-request HTML cache in the initial implementation; use request-local read deduplication. No stale-if-error or automatic replay. Existing API cache contracts remain unchanged outside directly reviewed requirements.

Only verified immutable versioned assets may use public long-lived caching. Test a cold and repeated response through the actual preview Vercel route: status, MIME, CSP, robots, no-store, no unexpected Age/HIT reuse and no Set-Cookie/private vary behavior. A cache purge is not a substitute for correct response headers. Future caching must account for unpublish/deletion, pricing/campaign boundaries, settings and genuine review changes; it is a separately approved optimization, not Phase B's starting dependency.

## 8. Resource, deployment and recovery design

### Evidence-bounded resource assessment

The existing Vercel build machine has 2 vCPU/8 GB **build** resources; the subsequent Owner checkpoint establishes Belmo's **0.5 vCPU / 512 MB** Starter allocation, but not SSR headroom. The old deployed entry JS is approximately **650 KiB uncompressed**; that is a current client artifact size, not an SSR memory estimate. The previous proof's small HTML/loopback timings are not representative of production catalogue load or throughput. Later isolated measurements are documented separately and do not verify production capacity.

A single local Windows observation of unchanged API PID 21544 was approximately **69.8 MiB working set / 111.8 MiB private memory** before SSR. It is not a production baseline or additional-SSR estimate. The backend currently has no direct React/React DOM runtime dependency. Extra runtime memory, CPU, render latency and provider request costs are **unquantified** until actual service limits and a matched public-view fixture profile are available.

At the proposed four-render ceiling, 1 MiB bootstrap plus 2 MiB HTML per request allows up to **12 MiB of encoded output alone** simultaneously, before DTOs, UTF-16 strings, React trees, body rendering, SDKs and API heap. This arithmetic is not a sufficient RAM allocation. The release must also retain at least active and rollback client/server artifact sets. No safe RAM/vCPU plan, storage size or monthly price is inferred from vendor documentation. Co-locating SSR on the API origin must not degrade checkout/authentication; separate capacity may be required if the actual limits cannot safely support bounded render work.

### Proposed deployment sequence

1. Resolve the missing hosting evidence; approve the exact release tree, build process, public DTO schemas, asset-retention mechanism, routing ownership and rollback targets. Snapshot only non-secret configuration and approved artifacts/hashes; do not copy credentials into artifacts.
2. Build the compatible client/server pair once in an isolated controlled build; verify the release manifest, dependency/runtime compatibility and file hashes. No hosted build/deployment is authorized by this document.
3. Make the immutable new assets and required previous assets available **before** any document references them. Verify MIME, missing-asset 404, hash and accessible stable versioned URLs. Do not count on old files surviving only in an edge cache.
4. Stage the new origin release without routing production documents to it; preserve current API/health and old document paths. Verify startup, request-scoped behavior, header/status forwarding, dependency timeouts, hydration/design parity and direct/through-Vercel paths on an approved preview. No connected data mutation is needed to test fixtures.
5. Verify Vercel route order: assets and `/api/*` retain explicit handling; eligible public documents route to their compatible renderer; private shells preserve guards; missing assets/routes terminate appropriately. Same trusted canonical origin, no Host-derived authority and no proxy recursion. Later robots/sitemap work stays outside generic document catch-all.
6. Cut over only after separate approval, with no-store and existing ordering/policy/media restrictions. Compare returned build ID/asset manifest/route metadata to the approved release. Do not make frontend/backend mismatches safe by retrying commerce mutations or altering CSRF/session controls.

### Rollback

Record the current Vercel deployment ID/commit and the verified **actual Belmo current/rollback IDs** before a rollout. Retain compatible server/client pairs and the approved route map; verify that the existing user can restore them. Rollback must select a matching renderer/assets pair and preserve API compatibility/security. If documents revert to the prior SPA map, explicitly acknowledge the initial-HTML SEO regression while preserving existing commerce behavior.

Do not assume Vercel's enabled Instant Rollback control restores Belmo or files outside its artifact, or that 30-day retention guarantees an older target. Do not assume Belmo rollbacks restore settings/secrets or durable disk. Confirm actual provider behavior and safe artifact retention before installation. Never restore withdrawn/unpublished content from stale HTML/data or change database records to make an old application version run. No rollback rehearsal was performed in Phase A.

## 9. Readiness gates and final decision

| Gate | Current disposition |
| --- | --- |
| Approved architecture and reusable metadata/publication policy | **Ready as design input**; existing proof/checkpoints retained. |
| Vercel root, preset, active branch/SHA and production source/API rewrite | **Verified**, with current production/local drift documented. |
| Exact executed Vercel build/install commands and complete effective route/cache behavior | **Partial**; V1/V2 evidence outstanding. No-store/status forwarding remains a future preview check. |
| Belmo actual service/source/root/runtime/commands/port and limits | **Partially resolved by Owner evidence**: main/d671e05, backend root, build/start, health check and 0.5 vCPU/512 MB verified. Exact Node/install/port/timeouts and remaining resource/runtime behavior still require B2–B4-equivalent evidence. |
| Artifact availability, immutable versioned assets and matched rollback targets across both hosts | **Blocked**; B5/V3 and an agreed delivery mechanism required. |
| DTO, route/error, hydration, CSP/bootstrap and admission/cache contracts | **Prepared**, awaiting review/acceptance before implementation. Not code or enforcement yet. |
| Quantified origin headroom and API isolation | **Deferred; production headroom remains unverified**. Interrupted partial fixture measurements are not a capacity verdict. |
| Preservation checks | Existing local listener PID 21544 and frontend 9080 preserved; no configuration/writer/deployment action. |

**Current disposition: SSR deferred by Owner decision; no Phase B implementation authorized.** The historical Phase A exit gate was not met. If the Owner later reauthorizes SSR, its hosting/artifact/security prerequisites must be reassessed rather than treated as passed by the interrupted benchmark. This deferral is not a failed Release 015 installation or a completed rendering release. No database migration or permission broadening is indicated by this archived assessment.

Only this readiness document was added to the repository. Source/configuration/Release 015 fingerprints and working-tree status were checked without modifying them; root `vercel.json` remains absent. No SSR implementation, tests/builds, connected writer/SQL, metadata save/activation, service restart, commit, push or deployment was performed.

## 10. Owner cancellation and controlled cleanup — 6 December 2026

The interrupted capacity task changed this document to record the useful Owner-verified hosting evidence in section 3. It also created only disposable benchmark scripts, transpiled copies of render-safe components, synthetic data/measurement logs and a pre-task integrity baseline under:

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\seo-ssr-capacity-20261206\
```

No application SSR integration or capacity report was created. Preliminary and interrupted runs do not establish API coexistence, production capacity, sustained resource behavior or a hosting recommendation. No benchmark was resumed during cleanup.

Cleanup identified the actual temporary chain by PID, executable, command path and parent relationship: benchmark command wrapper **12824**, load driver **21508**, native job host **22212** and fixture service **15084** (port **61714**). The verified driver was explicitly stopped. A subsequent host-identity check raced with teardown, so no forced host/worker termination followed that mismatch; fresh read-only inspection confirmed the host, worker and wrapper had exited. Earlier temporary run PIDs **7208/22492** and **3136/10172**, and ports **61501/61660**, were also absent. No unidentified process was terminated. The benchmark's process-scoped resource limits ended with its job host; existing application processes were not assigned to that job.

The file inventory was checked against the task's known filenames and run directories, with hashes and no reparse points. **54 confirmed disposable files**, four empty run directories and the resulting empty benchmark root were removed. Files included `prepare.mjs`, `run.mjs`, `service.mjs`, `job-host.ps1`, transpiled `SectionHeading.mjs`, `RatingStars.mjs`, `cn.mjs`, and the incomplete synthetic run outputs. An initial combined recursive-removal command was rejected by automatic approval review before execution with only “blocked by policy”; cleanup instead removed the verified files individually and then the empty directories, without recursive deletion.

Useful hosting evidence remains in this document and the existing read-only hosting evidence directory. The integrity baseline and hash-only removal/process records were retained outside the disposable directory:

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\seo-ssr-readiness-20261206\
  capacity-deferral-original-baseline.json
  capacity-deferral-removed-manifest.json
  capacity-deferral-processes.json
  capacity-deferral-integrity.json
```

All **11 recorded pre-benchmark source/configuration fingerprints** matched before cleanup, including both environment files, package/lockfile, local routing/Nixpacks files, Release 015, policy controls, original render-safe components and the intentionally modified checkout test. Git working-tree status matched the pre-benchmark inventory; the intended hosting-evidence/deferral edits are confined to this already-untracked readiness document. The deleted root `vercel.json` remains absent. A content fingerprint was not recorded for every previously dirty file, so the cryptographic comparison is limited to those 11 recorded files; no broader whole-tree byte-for-byte baseline is claimed.

Final local service health and preservation evidence are recorded in `capacity-deferral-integrity.json`: backend `/api/health` **HTTP 200**, `status:ok`, Supabase connectivity **healthy**; frontend `/` **HTTP 200** with the Vite application shell. The only application listeners remain backend PID **21544** on 4177 and frontend PID **9080** on 5173, preserved without restart. No benchmark process/listener remains. No hosting settings, connected data, metadata, permissions, feature flags or Release 015 objects were changed by cleanup. SSR remains out of the current launch scope by Owner decision.
