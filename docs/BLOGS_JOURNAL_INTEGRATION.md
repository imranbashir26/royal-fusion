# Blogs & Scent Journal integration

Sanity project `6n1y88j4`, dataset `production`, API version `2025-01-01` remain
unchanged. Studio remains the only editor and publishing authority. No documents,
schemas, media, permissions or Supabase tables are changed by this implementation.

## Admin reads

`/admin/blogs` uses protected `GET /api/v1/admin/blogs`. It reuses the existing
authenticated editorial read capability, server-only `SANITY_API_TOKEN`, session
and MFA enforcement, and administrator permission checks (`*` or `blogs.manage`).
The current single-admin authorization model remains unchanged; adding a new
staff role/permission assignment is outside this integration. Responses and errors
are private/no-store; arbitrary queries, perspectives and write methods are denied.

The service fetches one bounded, projected metadata/count snapshot, reconciles
native draft/published versions, then searches, filters, deterministically sorts
and paginates unique articles. At most 1,000 native versions are supported; larger
catalogues fail explicitly without returning partial figures. Bodies and privileged
SDK metadata are not returned. Filter facets come from assigned authors/categories.

Summary meanings:

- Total Articles: unique canonical document IDs.
- Published Articles: published versions, including articles with unpublished changes.
- Drafts: draft-only articles with no public version.
- Unpublished Changes: published articles that also have a native draft.

Listing metadata uses the draft version when one exists; View Article always links
to the saved published slug, never draft content. No public preview is offered for
draft-only articles. Read connection status includes its last successful check.
Failed revalidation retains data with a warning; authentication/authorization loss
clears private data. Request cancellation, sequence guards and focus throttling
preserve filters, unsubmitted search, pagination, counts and scroll.

`SANITY_STUDIO_URL` is server-side nonsecret configuration, defaulting to
`http://127.0.0.1:3333`. HTTPS hosted Studio URLs (including base paths) are supported;
HTTP is restricted to loopback. Credentials/query strings/fragments are rejected.
Native `/intent/edit/id=...;type=blogPost` and `/intent/create/type=blogPost` links
retain Sanity authentication and editorial permissions. Creation is never clicked
as a verification step because it can create a draft.

## Local public delivery

Only ignored local files were configured. `backend/.env`:

```env
CLIENT_ORIGIN=https://royalfusion.vercel.app,http://localhost:5173
ENABLE_SANITY_BLOG_API=true
SANITY_STUDIO_URL=http://127.0.0.1:3333
```

The existing Viewer token remains unchanged. Other existing backend configuration
is retained. The HTTPS first origin supplies the existing canonical-origin contract;
localhost remains allowed for Admin/CORS. `frontend/.env.development.local`:

```env
VITE_ENABLE_SANITY_BLOGS=true
VITE_BLOG_CANONICAL_ORIGIN=https://royalfusion.vercel.app
```

These frontend flags are scoped to development mode, not a later production build.
The existing native public adapter, React Journal, Portable Text, image helpers and
SEO integration are reused. The public client remains token-free, published-only
and uncached. Legacy direct Sanity blog queries now use native publication exclusion
instead of the removed custom status field. Enabled routes never fall back to JSON
prototype articles or bundled stories on failure.

HTML document delivery/sitemap flags remain disabled. Local delivery uses the
existing React design and versioned JSON adapter. Production hosting variables,
rewrites and deployments are untouched. The temporary canonical domain is configuration,
not a component constant. Future custom-domain setup remains separately authorized.

Backend changes require restarting the existing backend; Vite reloads local env
changes automatically. Keep Studio running separately on port 3333.

## Focused verification

- Isolated backend source/HTTP checks cover authentication, permission denial,
  sanitized errors, native state grouping, counts, literal title search, filters,
  deterministic sorting, bounded pagination and Studio destination validation.
- Isolated Admin browser fixtures cover states, links, filters, responsive layouts
  at 1440/768/390px, three retained-data focus refreshes, duplicate-event coalescing,
  unsubmitted search/scroll retention, service failure and permission revocation.
- Existing public adapter, activation, frontend contract and browser fixtures cover
  published-only visibility, missing/invalid/error states, rich-text/images,
  canonical/SEO behavior, navigation cancellation and legacy-fallback isolation.
- Use installed Edge via `RF_BROWSER_CHANNEL=msedge` where Chrome debugging cannot
  launch. This changes only the test process; no browser security settings change.
- Read-only live checks confirm the actual article and metadata. Manual sign-in is
  required when no controllable authenticated Admin browser session is available.

No full regression suite, production build, migration, live content mutation,
commit, push or deployment is part of these checks.

## Completed verification, 3 December 2026

Live authenticated Admin verification completed after manual sign-in. Counts were
1 total, 1 published, 0 draft-only and 0 unpublished changes. The actual thumbnail,
author, category, slug and timestamps matched Sanity. Title search, draft-only
empty results, author/category filtering and Reset Filters worked. A live refresh
retained the row, all four counts, unsubmitted search and scroll position without
showing initial loading UI. Three focus refreshes, authorization loss and responsive
1440/768/390px layouts passed in isolated browser fixtures.

The real Studio edit intent opened the existing document URL and displayed native
Sanity sign-in in the separate in-app browser. Existing Chrome Studio authentication
was preserved. No creation or publishing action was invoked. Public listing/details,
photography, Portable Text and the temporary canonical/SEO metadata were verified
against the actual running localhost frontend. Anonymous Admin reads returned 401;
missing public articles returned 404 and invalid slugs returned 400.

Focused results: 70 backend checks across the targeted source/API/activation files,
19 frontend contract checks, 15 public Journal browser checks and 3 Admin browser
checks passed. Frontend TypeScript and scoped whitespace/credential checks passed.
Chrome debugging/launch attempts timed out; installed Edge ran the isolated browser
checks successfully without changing browser security settings.

The local backend was restarted once to load the implementation (PID 7640).
Vite reloaded development environment changes; Studio PID 15664 stayed running.
No further restart is required for these completed local checks.

## Modified files for this integration

- `backend/.env` (ignored local configuration)
- `frontend/.env.development.local` (ignored, development-only configuration)
- `backend/.env.example`
- `backend/server/index.js`
- `backend/server/routes/adminBlogsV1.js`
- `backend/server/services/sanityEditorialSource.js`
- `backend/server/tests/admin-blogs-v1.test.js`
- `backend/server/tests/sanity-editorial-read.test.js`
- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/AdminBlogsPage.tsx`
- `frontend/src/admin/AdminBlogs.css`
- `frontend/src/services/adminBlogsApi.ts`
- `frontend/src/services/sanityContentService.ts`
- `frontend/tests/adminBlogsBrowser.test.mjs`
- `frontend/tests/support/blogBrowserHarness.mjs`
- `docs/SANITY_AUTHENTICATED_READS.md`
- `docs/BLOGS_JOURNAL_INTEGRATION.md`
