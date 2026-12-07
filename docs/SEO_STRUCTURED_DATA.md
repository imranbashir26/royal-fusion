# Basic client JSON-LD foundations

Implementation checkpoint: **6 December 2026, Asia/Karachi**. Frontend implementation and isolated verification only. No connected records, Sanity documents, permissions, environment values, hosting configuration, ordering controls or publication holds were changed. No running service was restarted. SSR remains deferred.

## Architecture and eligibility

`frontend/src/services/structuredData.ts` projects the existing public DTOs into one Schema.org graph. It performs no provider request, mutation, SDK client construction or price resolution. `SeoManager` supplies data already loaded by `StorefrontProvider`, `RouteMetadataProvider` and the native `PublicBlogProvider`; the same layout effect updates metadata and the managed JSON-LD script.

The existing shared metadata policy remains the eligibility authority. JSON-LD requires ready, eligible, indexable metadata with a matching trusted canonical identity. Draft/inactive products, draft/unpublished articles, noIndex articles, filtered Shop URLs, UUID/route aliases, private/utility routes, missing/unavailable entities and unknown routes receive no managed graph. The producer also verifies the owning entity's publication identity and current route, so stale pack/article data cannot be reused for another URL. Published out-of-stock products remain eligible.

All entity, publisher, breadcrumb and graph identities derive from the shared `metadataCanonical` / `metadataCanonicalOrigin` authority, currently `https://royalfusion.vercel.app`. No browser origin, request header or new domain setting is introduced. Native Journal listing pagination retains its existing validated canonical; no new indexable filter or category landing route is created. The installed Release 015 and public metadata resolution rules are unchanged.

## Implemented types and authentic sources

| Type | Source and fields | Deliberate omissions |
| --- | --- | --- |
| Organization | Public brand name; trusted homepage identity; validated configured logo or the existing bundled logo; approved public address, email and telephone; configured HTTPS social profiles | No legal registration, tax ID, founding date, opening hours, geocoordinates, company claims or organization ratings |
| Product | Published/active perfume, attar or individual tester DTO, or ready published fixed/configurable pack DTO; actual name, plain-text actual description, up to five validated unique catalogue images, brand and canonical identity | No Offer, price, availability, stock quantity, fabricated SKU, constituent-product monetary totals or configurable fixed price |
| AggregateRating (nested Product only) | Actual matching reviews already obtained from the public **Approved** review projection | No seed/catalogue ratings, inferred reviews, homepage testimonial counts, individual reviewer details or verified-purchase claim |
| BreadcrumbList | Existing Home → supported listing → actual product/article, or Home → supported static page | No individual category/collection URL or invented author landing route; no unnecessary one-item homepage trail |
| Article | Ready native published Sanity detail DTO; actual title, excerpt, author name, publication and modification instants, featured image, canonical, Royal Fusion publisher | No legacy/prototype article authority, invented author identity/type/profile URL, body duplication or publication inferred from a descriptive date |

### Organization

The producer reuses the public contact validation helpers and validates profile hosts against the same supported Instagram, Facebook, TikTok and YouTube families. Empty, placeholder, credentialed or unsupported values are omitted. The address is preserved as approved public text; no city, postal code or country is inferred into a fabricated postal object. Only public settings are used; private Store Settings fields never enter this projection.

While the public storefront snapshot is loading/unavailable, the graph can identify the already established Royal Fusion brand on an otherwise eligible static/article/pack route, but omits snapshot contact/social enrichment. The current approved bundled logo is reused through its actual Vite asset URL when that URL is valid for public delivery. A development `/src/...` asset URL is not turned into a fictitious production logo URL; if no valid configured/public asset exists, logo is omitted. This is compatible with basic Organization markup; required/recommended search features still need independent public validation. [Google Organization guidance](https://developers.google.com/search/docs/appearance/structured-data/organization)

### Products, ratings and purchasing restrictions

Perfumes, attars and testers use their owning catalogue data, without static SEO copies or fallback products. The producer ignores seeded `rating` and `reviewCount` values. Matching approved public review records must have distinct nonempty IDs, genuine nonempty name/text and integer ratings from 1–5. Duplicate or malformed matching reviews withhold the aggregate. Other products' reviews are excluded. The mean is rounded to two decimal places, reviewCount is the actual number of matched records, and scale is 1–5. The existing public backend filters Approved reviews and visible products; this implementation does not change moderation or invent another approval flag. An empty/unavailable public review result produces no aggregate.

The existing product page displays these approved reviews and ratings. Pack pages do not currently display equivalent approved reviews, so packs do not receive an aggregate merely because an arbitrary review was passed. Individual customer names, text, city, email and identifiers are not serialized as review entities.

Aggregation inherits the existing public review endpoint's snapshot, refresh and enumeration behavior; it is not a new independent database-wide count or moderation audit. Review-service scale/completeness must remain part of any future rich-result release review.

**No Offer markup is emitted in this phase**, even if an isolated DTO sets `available` or `purchasable` true. The current client does not provide a complete trusted global purchasing-admission contract for normal products, and actual ordering remains restricted. Enabling ordering in the future must not silently create Offers without a separately reviewed implementation. Fixed packs' saved prices are not treated as permission to purchase; configurable packs receive neither a fixed price nor an invented minimum/aggregate offer.

Basic Product markup without Offer, review or AggregateRating is not eligible for Google's product-snippet enhancement. Genuine aggregates may satisfy that particular property requirement but do not guarantee eligibility or appearance. Merchant/price/availability enhancements are not claimed. JavaScript-generated markup retains crawl/rendering limitations. [Google Product snippet requirements](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)

### Breadcrumbs and Article

Product trails use `/shop`, or `/attars` when the existing catalogue `isAttar` classification applies. Packs use `/discovery-packs`; articles use `/blogs`. Other trails use the existing six static identities, four current policy routes and public listings. Positions are contiguous and every item has an actual trusted canonical URL. Category/collection query filters never acquire invented landing routes. [Google breadcrumb guidance](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb)

Article metadata comes only from the already validated native public detail result. Draft/release identifiers, stale slugs, noIndex, invalid dates, mismatched canonicals, empty bodies or invalid image data withhold the graph. Existing image projection/building retains the configured Sanity project/dataset, asset identity, crop and hotspot. Only the representative featured image is used; no new image rendition upload or provider request is made.

The current author schema exposes a name/photo/bio, but no authoritative Person-versus-Organization discriminator or public author profile URL. The graph therefore preserves `author.name` without asserting a guessed `@type`, creating a profile URL or copying the publisher into the author field. This is a deliberately minimal author node, not complete author disambiguation. Google recommends type and identity links where known; those remain a possible future content-model review, not a schema change here. Actual ISO publication/modification dates are retained, never replaced with build time. [Google Article and author guidance](https://developers.google.com/search/docs/appearance/structured-data/article)

The policy pages receive only their existing navigation identity/common Organization graph. Policy content, descriptions, effective dates, Studio/CMS release controls and the planned coordinated policy cutover are untouched. The sitemap's separate CMS-aware policy adapter remains tracked for that publication phase.

## Safe script lifecycle

One managed `<script type="application/ld+json" id="rf-route-structured-data" data-rf-structured-data="route">` holds the graph. The producer explicitly allowlists fields; it never serializes an entire settings/product/article response. JSON serialization escapes `<`, `>`, `&`, U+2028 and U+2029; the DOM adapter writes `textContent`, never HTML. A 65,536-character serialization budget limits this small document. Serialization failure removes the old managed script rather than preserving stale data.

Navigation replaces the managed graph, removes owned duplicates and clears it when eligibility is lost or the manager unmounts. Unrelated scripts remain untouched. Current frontend source has no other JSON-LD owner. Metadata and structured data update together in a layout effect before browser paint; existing pack/blog route-key and sequence guards remain authoritative. React StrictMode/re-renders do not add scripts or provider calls. Existing entity requests, cache/refresh semantics and commerce rendering are unchanged.

## Focused verification

- `node --test tests/structuredData.test.mjs tests/metadataFoundations.test.mjs tests/seoAdapter.test.mjs` from frontend: **34 passed, 0 failed**.
- `RF_BROWSER_CHANNEL=msedge; node --test --test-concurrency=1 tests/metadataFoundationsBrowser.test.mjs tests/structuredDataBlogBrowser.test.mjs` from frontend: **5 passed, 0 failed**.
- After updating the read-only readiness copy, the targeted `technical readiness` test: **1 passed, 0 failed**.
- Frontend `npx tsc -b --pretty false`: **passed**.
- `npm run build --workspace frontend`: **passed**. Vite's existing large-chunk warning remains (main/Admin bundles exceed 500 kB); no bundling configuration was changed.
- Scoped tracked `git diff --check` and explicit whitespace/conflict checks on all eight scoped tracked/untracked files: **passed**. Git's LF/CRLF notice is informational.
- All **12** pre-implementation preservation fingerprints match: local environment files, Release 015, shared metadata/discovery/policy controls, intentional checkout-test changes, existing frontend routing, backend entry point and package/lock files. The deleted root `vercel.json` remains absent. Release 015 retains `d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1`.
- Read-only listener check: backend **22012** on 4177 and frontend **9080** on 5173 are unchanged. Both discovery holds, ordering restrictions and policy CMS/media V2 restrictions were preserved. No connected runtime structured-data/Google verification was performed.

The new unit tests validate strict local shapes for the four implemented Schema.org node types and the optional aggregate; URI consistency; published identities; missing/unavailable/noindex withdrawal; authentic fields and review calculations; both pack modes; offer absence; escaping/size limits; private-field exclusion; article dates/images/author; and existing route identities. These are local structural/semantic checks, **not** a Google Rich Results Test or a complete Schema.org validator/crawler result.

The actual App browser fixtures verify all six static pages, product → utility/Admin cleanup, owned-duplicate removal, out-of-stock publication versus unavailable catalogue, filter suppression, pack result races/UUID aliases, unchanged existing pack-request count, native Article output, noindex/missing withdrawal and stable rerender counts. All provider content is isolated/intercepted fixture data; no live testimonials/reviews, orders or Sanity documents are created.

The first browser run, concurrent with other checks, timed out in navigation and Edge startup. The final serial run passed without increasing timeouts or weakening assertions. An initial unit fixture was corrected to unwrap the existing versioned blog response envelope; no application contract changed.

## Changed files

New:

- `frontend/src/services/structuredData.ts` — pure projection, safe serializer and managed DOM adapter.
- `frontend/tests/structuredData.test.mjs` — isolated shape/source/eligibility/serialization tests.
- `frontend/tests/structuredDataBlogBrowser.test.mjs` — native Article lifecycle fixture.
- `docs/SEO_STRUCTURED_DATA.md` — this implementation/release record.

Updated narrowly:

- `frontend/src/components/layout/SeoManager.tsx` — consume already-loaded public data; apply/clear the managed graph with existing metadata.
- `frontend/src/services/seoWorkspace.ts` — client structured-data foundation and current held sitemap/robots runtime evidence, separate from production verification.
- `frontend/tests/metadataFoundationsBrowser.test.mjs` — JSON-LD assertions within existing route/navigation fixtures.
- `frontend/tests/seoAdapter.test.mjs` — honest technical readiness status assertions.

## Limitations and subsequent release checks

This is client-rendered markup, not initial document HTML. No SSR/prerendering, structured-data server endpoint, HTTP status/indexing change, sitemap/robots activation, Search Console integration or external SEO service was implemented. Shared metadata eligibility remains conservative but does not prove a deployed crawler observes the same DOM. Canonical-host deployment, crawlability of actual images, rendered markup and Google eligibility remain unverified. Rich-result appearance is never guaranteed.

No backend restart is required. Before any separately authorized deployment, review representative actual rendered public pages without altering connected records, validate the deployed markup and image access with approved external tools, and keep unsupported Offer/author identity claims withheld. No new Admin control exists. A future official-domain migration continues to require the already documented coordinated canonical configuration change.
