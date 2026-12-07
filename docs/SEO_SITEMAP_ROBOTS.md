# Sitemap and robots foundations — 6 December 2026

## Delivery status

**Implemented, fixture-verified and locally runtime-verified; publication disabled.** The Owner-authorized backend restart and read-only checks are recorded below. No connected business data, SEO record, environment value or hosting setting was changed. SSR remains deferred by Owner decision. These documents do not fix initial HTML, HTTP status or social-crawler limitations of the existing SPA.

`shared/seoDiscoveryRelease.js` deliberately sets both `sitemap` and `robots` to `false`. The new router responds with a no-store 404 while each hold is disabled, before source reads or Sanity client construction. Request parameters, Admin controls and environment variables cannot enable these new holds. Test injection enables isolated fixtures only. The existing prepared `/blog-sitemap.xml` and its independent activation contract remain unchanged.

The backend now mounts the held exact document routes after the existing security middleware and global rate limiter. The separately authorized local restart loaded them as PID **22012**. Both GET and HEAD return the expected no-store 404 on the backend while publication remains disabled. Production routing/delivery is unverified and unchanged. Frontend Technical SEO remains a conservative local-foundation assessment; it was not edited during this restart.

## Owner-authorized local runtime checkpoint — 6 December 2026

**Verdict: GO for the local restart and held-discovery runtime checkpoint. Publication/deployment remain held and are not approved by this result.**

### Process and sustained health

- Verified previous process **21544** was `C:\Program Files\nodejs\node.exe server/index.js`, the sole listener on 4177. Previous successful launch evidence established working directory `D:\Web-Dev-Projects\Royal Fusion\backend`.
- An isolated console helper verified that only the target backend and helper shared the console, sent CTRL+C, and confirmed the old process exited. No forced termination or unrelated process stop was used. The application has no custom request-draining shutdown handler; this used its existing console-interrupt behavior.
- Started a persistent replacement independently of the verification checker, using the same executable, `server/index.js`, working directory and existing configuration. New PID **22012**, exactly **one backend process and one listener** on port **4177**. Frontend PID **9080** on 5173 was retained without restart.
- Startup log confirms `Royal Fusion API running on http://127.0.0.1:4177`. Startup stderr is **0 bytes**; no startup/configuration, address-in-use, module or discovery failure diagnostic was found.

| Health check, 6 December 2026 (PKT) | HTTP | Application | Supabase | Authentication |
| --- | --- | --- | --- | --- |
| 02:36:50 | 200 | ok | healthy/configured | configured |
| 02:36:56 | 200 | ok | healthy/configured | configured |
| 02:37:01 | 200 | ok | healthy/configured | configured |

Checks were spaced five seconds after each response. Supabase health is established by the existing live read probe, not the historical `databaseProvider` label.

### Held document routes and provider-read guard

| Backend route | GET | HEAD | Caching |
| --- | --- | --- | --- |
| `/sitemap.xml` | 404; `Not found.\n` | 404; empty body | browser/CDN/Vercel-CDN all `no-store` |
| `/robots.txt` | 404; `Not found.\n` | 404; empty body | browser/CDN/Vercel-CDN all `no-store` |

All four responses are `text/plain; charset=utf-8`, advertise content length 11 and set `X-Content-Type-Options: nosniff`. HEAD receives zero body bytes. Neither a sitemap nor launch robots content is publicly enabled.

Both frozen publication holds remain false. Loaded-code inspection confirms the disabled-hold return precedes canonical checks, `loadSnapshot` and lazy configured-loader/client construction. The existing focused isolated test `immutable default holds return 404 with zero source reads and no robots activation` passed (**1 passed, 0 failed**) using a source-call spy with **0 reads**. Together with actual backend GET/HEAD responses and unchanged source fingerprints, this verifies the short-circuit. No provider network tracing or production instrumentation was added; the zero-read count is the isolated spy result, not an invented runtime telemetry metric. Health/catalogue/blog checks below intentionally perform separate authorized read-only provider reads.

### Existing public services and anonymous authorization

| Read-only check | Result |
| --- | --- |
| Existing anonymous frontend Supabase client → `/rest/v1/products`, published/active normal/tester sample | 200; Ameeriat, Ameeriat Attar and Ameeriat Tester returned |
| `/api/v2/public/catalog/variant-prices?ids=<existing-variant>` | 200; one canonical variant price, PKR |
| `/api/v2/public/tester-packs?page=1&pageSize=25` | 200; **5** published packs, fixed and configurable modes |
| `/api/v2/public/tester-packs/<existing-pack>` | 200; Build Your Own Discovery Pack, Published/active/configurable |
| `/api/v1/public/blogs?page=1&pageSize=10` | 200; **1** published native article |
| `/api/v1/public/blogs/how-to-choose-the-perfect-perfume` | 200; matching published identity and nonempty article body |
| Anonymous GET `/api/v1/admin/seo` | **401**, `INVALID_CREDENTIALS`; no session, token or cookie supplied |

All returned packs retain `orderingEnabled: false` and `purchasable: false`. Policy Studio editing and public CMS delivery remain false; media V2 remains disabled. No checkout, SEO writer, metadata save or other business mutation was performed. This checks representative public operation rather than a comprehensive inventory, price or business-record audit.

### Preservation evidence and limitations

All **12** pre-restart file fingerprints match afterward: backend/local frontend environment files, Release 015, discovery holds, policy holds, metadata policy, backend entry/router, intentional checkout-test changes, existing frontend routing, root package and lock files. Release 015 retains approved SHA-256 `d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1`. The intentionally deleted root `vercel.json` remains absent. No application code, configuration, permissions or routing was edited during this checkpoint; only this documentation and access-controlled runtime evidence/helpers outside Git were written.

Evidence directory (restricted to the local user and SYSTEM):

```text
C:\Users\DCS\AppData\Local\RoyalFusion\runtime\sitemap-runtime-20261205T213543Z\
```

Contains baseline/preservation fingerprints, `restart.json`, `stop-result.json`, three checks in `health.json`, sanitized `readonly-verification.json`, startup stdout/stderr and the isolated stop/read-only verification helpers. Its directory timestamp is UTC; the checkpoint date above is PKT. No credentials or subscriber/customer information is stored in the verification report.

Remaining limits: connected generated XML/launch robots content is intentionally **not** exercised with holds enabled; full connected sitemap enumeration, Vercel edge/MIME/cache behavior and production routing remain unverified. The routing proposal remains unapplied. The CMS-aware policy adapter is now implemented locally in the policy-preparation phase described below; its serving-process verification remains pending. Current CSR/initial-HTML limitations remain, and SSR is still deferred. No further restart was required for the historical held-route checkpoint.

## Sources and eligibility

The generator reuses `shared/metadataPolicy.js`, including its canonical constructor and route eligibility. The canonical origin is inherited from `shared/seoSettings.js`; no host/request/browser origin is accepted. Current trusted configuration is `https://royalfusion.vercel.app`. Production composition additionally requires the primary server `CLIENT_ORIGIN` to agree and `ENABLE_SANITY_BLOG_API` to be exactly `true`. Configuration disagreement or unavailable native public blog delivery fails with 503, rather than manufacturing an alternative domain or incomplete inventory. No existing flag was changed.

| Population | Source and rule | URL |
| --- | --- | --- |
| Six static pages | Shared route identities and eligibility; active saved robots directives apply, inactive overrides ignored | `/`, `/shop`, `/collections`, `/attars`, `/about`, `/contact` |
| Perfumes, attars, individual testers | Existing `products`: `status = Published`, `active = true`, `commerce_kind` standard/tester, validated identity | `/product/:slug` |
| Fixed/configurable Discovery Packs | Same published/active products with `commerce_kind = tester_pack`; corresponding existing `tester_packs` definition required | `/discovery-packs/:slug` |
| Pack listing | Complete successful pack/catalogue discovery, including a genuinely empty collection | `/discovery-packs` |
| Sanity articles | Existing native published-only query semantics, valid published references and canonical, noIndex honored | `/blogs/:slug` |
| Journal listing | Same native listing rule: eligible when published summaries are nonempty; empty listing is noindex | `/blogs` |
| Four current policies | Current shared static-policy eligibility; coordinated CMS/content cutover remains disabled | `/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, `/returns-refunds` |

Inventory, manual purchasing availability and global ordering do not determine publication. Published out-of-stock products and purchasing-disabled packs remain eligible. No inventory/pricing hydration or checkout calculation is used. No category/collection detail route is invented; their existing metadata ownership is preserved. Private/utility routes, unknown routes, UUID aliases, policy aliases, search, filters and query URLs are never enumerated. Product/publication changes are observed on the next successful request, without a persistent sitemap cache.

Current public policy wording, policy SEO and effective dates are untouched. The CMS-aware adapter now preserves static-policy eligibility while delivery is disabled. When subsequently authorized, enabled delivery requires one validated published-only snapshot of all four fixed policies; missing, draft-only, invalid or unavailable documents fail the whole sitemap rather than falling back to static content. Both sitemap and robots publication holds remain false.

### Minimal public reads

`siteDiscoverySource.js` uses the existing server Supabase client with explicit read-only projections:

- `products`: id, slug, name, status, active, commerce_kind, updated_at.
- Active relevant `seo_settings`: route_path, robots, active, updated_at.
- `tester_packs`: product_id, mode, updated_at, restricted to discovered pack identities.

Only validated public identities and timestamps leave the source. There is no privileged endpoint exposure, RPC/writer invocation, mutation, media operation or audit insertion. All started provider operations are settled before releasing the loader operation. No partial population is returned on a provider error.

Sanity adds one body-free complete summary snapshot through the existing public source/repository/service chain. It reuses published fragments and public DTO validation, explicitly excludes `drafts.**` and `versions.**`, uses `perspective: published`, bypasses CDN, and never uses the server Viewer token. It counts and reads the same bounded population in one GROQ query. Invalid/ambiguous identities, private or unresolved references and mismatched canonical URLs fail safely.

The existing prepared blog-only sitemap still performs its full-body/HTML validation. The new site-wide sitemap uses validated public **summaries** to stay lightweight; it does not render or audit article bodies. The fixture comparison confirms matching eligible article URLs for valid content. This does not certify that every connected article body or storefront response is healthy.

## XML, bounds and freshness

Output is UTF-8 sitemap XML with the sitemap namespace, trusted canonical `<loc>` values and deterministic URL ordering. Existing XML escaping rejects illegal XML 1.0 characters and escapes all five entities. Duplicate IDs, slugs, canonical entries or SEO identities fail generation rather than selecting an arbitrary winner. Namespace-aware parsing is tested using the already-installed `saxes` parser; no dependency was added.

Bounds are explicit: 1,000 catalogue products including packs, 50 published articles, 1,100 total URLs, 2 MiB validated source snapshot, 256 KiB output. Supabase exact counts must match the full returned array; provider row caps, overflows and missing counts fail. A catalogue at the 1,000-record limit is tested. Sanity counts the entire published population before slicing; more than 50 fails even when some articles are noIndex. Bounds are safety limits, **not pagination truncation**. Growth beyond them needs a separately reviewed enumeration/index strategy.

`lastmod` uses actual validated `products.updated_at`, the later pack product/definition timestamp, `seo_settings.updated_at` for active saved static overrides, native article `_updatedAt`, or native published policy `_updatedAt` after authorized CMS cutover. Missing optional timestamps are omitted; CMS policy revisions/timestamps must be valid. No build time, request time, fabricated list timestamp, effective-date substitution or held-policy modification date is emitted. Pack dates do not independently discover component changes unless the owning product/definition timestamp was updated. The protocol requires escaping and actual modification times, not the sitemap generation date. [Sitemap protocol](https://www.sitemaps.org/protocol.html)

Supabase and Sanity reads are not a distributed transactional snapshot; concurrent publication changes across providers may become visible in successive requests. No-store avoids a stored response extending that interval, but cannot recall an already-downloaded crawler copy or guarantee instantaneous withdrawal. Direct route eligibility/noindex remains independently necessary.

## HTTP and robots contract

| Route | Approved future GET/HEAD response | Hold disabled |
| --- | --- | --- |
| `/sitemap.xml` | 200 `application/xml; charset=utf-8` | 404 text, no-store |
| `/robots.txt` | 200 `text/plain; charset=utf-8` | 404 text, no-store |

Successful/error responses set no-store for browser, CDN and Vercel CDN, nosniff and exact content length. HEAD validates the same operation and returns no body. No ETag/conditional 304 is generated. Exact paths only: query strings return 400; trailing/subpaths pass through to the application's existing not-found handling. OPTIONS is read-only 204; unsupported methods return 405 with Allow. Existing CORS, security middleware and the global limiter remain authoritative.

Essential provider failure, incomplete/invalid data, XML overflow, canonical failure or timeout produces sanitized text 503 with `Retry-After: 60`, never an empty/partial 200 XML. Diagnostics contain fixed event/status only. An eight-second request deadline aborts Supabase reads; Sanity retains its existing independently bounded SDK/read deadline. Only one sitemap operation may be in flight per router, with no queue; excess work receives 503. The lease remains held until the operation settles, even after the response times out. There is no cache, stale fallback, mutation retry or provider error detail in the response.

The held **proposed launch** robots document is:

```text
User-agent: *
Allow: /
```

It appends `Sitemap: <trusted canonical origin>/sitemap.xml` only when the sitemap publication hold is also approved/enabled. No blanket API disallow is applied: Royal Fusion retains client-side rendering, and public API-dependent content and required rendering resources must remain crawlable. Private pages are not disallowed here so crawlers can observe their page noindex. Existing authentication, authorization and metadata noindex controls remain unchanged; allowing crawling grants no API access rights. Robots is not an authentication boundary or a substitute for noindex, and disallowed URLs can still be indexed. [Google robots guidance](https://developers.google.com/search/docs/crawling-indexing/robots/intro)

This permissive launch draft is **not served by default**. The Owner must approve publication after reviewing current SPA initial-HTML/noindex limitations and actual public route delivery. This task neither promises indexing prevention by robots nor enables indexing.

## Routing, release and domain migration

The existing checked-in `frontend/vercel.json` has API and prepared blog-sitemap rewrites followed by an SPA catch-all. It does not deliver the new documents. Effective deployed hosting behavior has not been inspected or changed in this task. The intentionally deleted root `vercel.json` remains absent.

See [separate routing proposal](SEO_DISCOVERY_ROUTING_PROPOSAL.md). It is review material only, not effective configuration.

Future release sequence, requiring separate authorization:

1. Review the no-indexing/publication holds and approve the launch robots rules; verify current public product/pack/blog/policy route behavior. Address any blocking initial-HTML/noindex issue independently; this phase does not authorize SSR.
2. Verify canonical configuration agreement across shared policy, server origin, frontend blog adapter and hosting. Verify bounded complete public inventories and native blog delivery using read-only operations. Do not invoke Release 015 writers or populate SEO rows.
3. Approve/change the explicit publication holds in a release. Restart/deploy the prepared backend only when separately authorized. While holds remain false, a restart alone still yields 404 for both new documents.
4. Verify actual backend GET/HEAD XML/text and failure behavior before applying approved exact frontend-host rewrites ahead of the SPA catch-all. Keep document responses no-store and inspect actual edge/cache/MIME behavior; do not assume a proposal proves it.
5. Verify canonical-host document delivery and content, then separately approve any Search Console submission. Search Console integration is outside this phase.
6. For rollback, disable the holds and revert only the approved routing additions through the established deployment process. Do not change catalogue records, metadata, media or database objects. Prior crawler copies may remain.

Official-domain migration must be coordinated: update the trusted canonical configuration in its existing authority, primary server origin, native blog/frontend configuration and deployment routing together; review stored Sanity canonicals and all existing metadata contracts. The sitemap then derives every URL and its own robots reference from that authority. This implementation contains no independently hardcoded product URLs or duplicate canonical-domain setting. Domain migration/redirect implementation is not authorized here.

## Focused verification

Historical focused robots correction: removed the blanket API disallow so public API-dependent content and rendering resources remain crawlable. Both publication holds remained disabled. The policy adapter was pending at that checkpoint and is now prepared as described below.

- `node --test --test-name-pattern="robots|holds|GET/HEAD" backend/server/tests/site-discovery.test.js`: **3 passed, 0 failed**. Covers held delivery, GET/HEAD behavior and robots rules with/without an approved sitemap reference.
- Scoped diff and whitespace/conflict validation: **passed**. No broader tests, TypeScript/build rerun, restart, routing change or activation was performed for this correction.

Earlier foundations-phase results:

- `node --test backend/server/tests/site-discovery.test.js backend/server/tests/blog-sitemap.test.js backend/server/tests/sanity-blog-v1.test.js`: **77 passed, 0 failed**.
- From frontend: `node --test tests/metadataFoundations.test.mjs tests/seoAdapter.test.mjs tests/blogIntegration.test.mjs`: **44 passed, 0 failed**.
- From frontend: `npx tsc -b --pretty false`: **passed**.
- `npm run build --workspace frontend`: **passed**, Vite large-chunk warning only (Admin/main bundles over 500 kB); no build configuration was changed.
- Scoped `git diff --check` for changed tracked files and explicit whitespace/conflict checks for scoped untracked files: **passed**. Git emitted LF/CRLF conversion notices only.
- Baseline SHA-256 comparisons: **all nine preserved files unchanged**, including both local environment files, shared metadata/policy release rules, Release 015, the intentionally modified checkout test, frontend routing and root package/lock files. Release 015 remains `d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1`. The deleted root `vercel.json` remains absent.
- Read-only listener check: existing backend **21544** on 4177 and frontend **9080** on 5173 remain running. No restart or connected document/API health claim is made by these isolated tests.

Backend fixtures block outbound network except their temporary loopback listeners, which close after each test. They cover publication/withdrawal, inactive/noindex, zero stock, native publication, body-free summary privacy, existing blog-sitemap parity, duplicate identities, canonical mismatch, XML parsing/escaping, accurate/missing dates, bounds/count mismatch/row caps, invalid definitions, provider errors, exact HTTP methods/paths, no-store, host spoofing, publication holds, concurrency/timeout recovery and fresh withdrawal visibility. Frontend checks preserve metadata eligibility, protected adapter behavior and honest Technical SEO status. No connected inventory enumeration, writer, database mutation, real deployment verification or benchmark was performed.

## Modified files

New:

- `shared/seoDiscoveryRelease.js`
- `backend/server/services/siteDiscovery.js`
- `backend/server/services/siteDiscoverySource.js`
- `backend/server/routes/siteDiscovery.js`
- `backend/server/tests/site-discovery.test.js`
- `docs/SEO_SITEMAP_ROBOTS.md`
- `docs/SEO_DISCOVERY_ROUTING_PROPOSAL.md`

Updated narrowly:

- `backend/server/index.js` — held document router composition.
- `backend/server/services/sanityBlogQueries.js` — body-free complete public summary query.
- `backend/server/services/sanityBlogSource.js`, `blogRepository.js`, `blogV1Service.js` — validated read-only summary snapshot.
- `shared/contracts/blogV1.ts` — optional public snapshot read interfaces.
- `backend/server/tests/sanity-blog-v1.test.js` — read-only method allowlist and summary privacy coverage.
- `frontend/src/services/seoWorkspace.ts`, `frontend/src/admin/AdminSeoSettingsPage.tsx` — local/deployed distinction and SSR deferral.
- `frontend/tests/seoAdapter.test.mjs` — Technical SEO status assertion.

**Historical held-route implementation/restart checkpoint complete. Publication/deployment remain held.** PID **22012** was the backend at that checkpoint, not a claim about the current listener. No activation or hosting change occurred.

## CMS-aware policy preparation — 6 December 2026

`createPolicyPublicService().snapshotPublished()` reuses the existing fixed GROQ
query, token-free published client, native draft/release exclusions and full policy
validator. A single bounded snapshot must contain all four exact identities,
matching routes, valid effective dates, revision/timestamp metadata and safe
Portable Text. Unknown identities, duplicates, missing or invalid policies and
provider failures reject generation. Effective dates remain unassigned in the
local proposals; dates in tests are synthetic fixtures only.

`createSiteDiscoveryLoader` reads policies only when the compiled policy delivery
control is enabled. Disabled delivery performs zero policy reads and preserves
the previous static XML byte-for-byte. Enabled generation revalidates the CMS
source, fixed keys/IDs, trusted canonicals and complete bodies, then uses existing
robots/noindex eligibility. XML contains URLs and genuine modification dates only,
never draft bodies or private editorial data. There is no partial XML, CMS-to-static
fallback, new cache, writer or additional provider configuration. Existing request
bounds, no-store responses and sanitized 503 behavior remain in force.

Files: `policySource.js`, `siteDiscoverySource.js`, `siteDiscovery.js` under
`backend/server/services/`, and the new
`backend/server/tests/policy-publication-preparation.test.js`.

The FAQ/98% volume, shipping/after-discount inclusive threshold, returns SEO and
legacy seven-day projection corrections remain **prepared, not applied** in
`docs/policy-content-review/revised/coordinated-content-corrections.proposed.json`.
Current source hashes now include `shared/metadataPolicy.js`, where policy SEO
resides, the product details card's separate seven-day claim and the frontend
legacy-settings projection. Apply only in the separately authorized coordinated policy cutover,
preserving historical legacy records and approved recovery snapshots.

Focused results: 28 backend policy/discovery checks, 12 frontend metadata/source
presentation checks, five final browser scenarios and one Studio hold/workflow
check passed. The six new preparation regressions passed again after the final
proposal refresh. TypeScript, frontend build and scoped diff/whitespace checks
passed; the build retained its existing large-chunk warning. The initial browser
permission-message timeout passed on isolated retry and full rerun without an
application or assertion change. See the policy preparation README for commands.
No connected provider/data read, activation, existing-service restart or deployment
was performed in this phase. A separately authorized backend reload/runtime check
must load the adapter before CMS delivery is enabled; sitemap/robots activation and
effective host routing remain separate approvals.
