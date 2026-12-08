# Testimonials curation — 3 December 2026

## Verified database prerequisite

The owner confirmed that deployed `public.reviews` verification passed against the
reviewed release baseline: columns, constraints, foreign keys, indexes, updated-at
trigger, RLS policies/effective privileges and `homepage.manage`/`reviews.manage`.
The prepared diagnostic remains `docs/reviews-readonly-verification.sql`.
This implementation does not execute that SQL or change the database/security.
Read-only connected service checks found zero reviews/candidates and all four
dashboard counts zero. No feedback was seeded into the connected database.

## Authority and permissions

`reviews` is the only feedback store. `featured` selects homepage testimonials;
neither curation nor public delivery copies a feedback record. No independent
testimonial table, Sanity schema, avatar upload, manual display order, publication
state, or verified-purchase claim is introduced.

- `GET /api/v1/admin/testimonials`: filtered/paginated curation list and unfiltered summary.
- `GET /api/v1/admin/testimonials/products`: existing searchable product lookup.
- `GET /api/v1/admin/testimonials/:id`: read-only original-feedback preview.
- `PATCH /api/v1/admin/testimonials/:id`: strictly `featured` and mandatory `expectedUpdatedAt`.
- `GET /api/v1/public/testimonials`: minimal eligible public display data, no-store.

Admin routes use the existing session/MFA identity middleware and require
`homepage.manage` (or existing `*`). PATCH also requires the existing exact-Origin
guard and authenticated CSRF. Unknown fields are rejected. Featuring validates
Approved status and an active, Published linked product. Selected reviews that
later become ineligible remain visible to curators and can be unfeatured.
Unselected, ineligible reviews are not exposed through the curation preview.

Customer Reviews retains `reviews.manage` for moderation. Its update contract is
now strictly `status` and mandatory `expectedUpdatedAt`; the service writes only
status. The former Featured switch is replaced by a read-only homepage-selection
explanation. Both operations compare the same database updated-at revision, so
stale curation/moderation cannot overwrite each other. Existing API callers must
send the saved revision and must not send `featured` to moderation endpoints.

Curation audit actions are `testimonial.feature` and `testimonial.unfeature`,
resource `reviews`, permission `homepage.manage`. Existing moderation audit behavior
is retained. Audit insertion remains best effort, following the existing service
architecture, with redacted server diagnostics if its transport fails.

## Dashboard semantics

- Eligible Reviews: Approved feedback for an active, Published existing product,
  with usable original attribution/text and a valid rating.
- Featured Testimonials: all saved featured selections, including excluded ones.
- Not Featured: eligible reviews not selected.
- Currently Displayed: featured and currently publicly eligible at the last read;
  already-open storefronts follow the bounded refresh policy below.

The listing includes eligible or already-selected reviews. Search treats customer,
product and quote text literally. Product, rating, featured, date/rating ordering
and pagination operate after eligibility is resolved. Queries fetch exact counts
and bounded 500-record pages, never silently accept a PostgREST default row cap.
More than 5,000 curation candidates/selected public reviews fails explicitly;
concurrent count drift or duplicate page IDs also fails instead of showing partial
statistics. Product reads are batched. Ordering uses existing date/rating fields
with an ID tie-breaker; there is no invented order column.

The UI reuses Admin styling, product lookup, status badges and pagination. It
provides immutable preview content, confirmations, shared revision feedback,
appropriate loading guards, responsive rows and four summary cards. Focus refresh
is throttled, requests are cancelled/sequenced, and loaded data, filters, page,
unsubmitted search, scroll and previews survive revalidation. Authorization loss
clears private data; operational failures retain the last accepted list with an
error. Action controls recover after success, cancellation or failure.

## Public delivery and freshness

The existing `ReviewsSection.tsx` visual design now consumes an independent
testimonials feed, with current product photography/name/slug returned by the
backend. It does not depend on catalogue load success. It displays only Approved,
featured reviews linked to active, Published products. Product inventory/order
availability is not a new feedback-eligibility rule. Product detail reviews and
rating aggregation still consume all eligible approved reviews independently.

Public DTO: `id`, `name`, `city`, `rating`, `text`, `createdAt`, `product`,
`productSlug`, `productImage`, `imageCover`. It omits customer IDs, product IDs,
revision values, moderation/curation flags and audit data. Original strings render
as React text, never HTML. Public review IDs remain stable rendering keys.

The entire section is absent for empty, failed or expired data, including its
heading, placeholder and whitespace. Visible pages poll every 30 seconds and
revalidate on focus/visibility and navigation. Requests have an 8-second abort
timeout. A separately armed 60-second maximum-age timer clears accepted feedback
even if the next fetch does not finish. A returned failure clears the section
immediately. Resuming a suspended tab also checks age before revalidation.
There is no localStorage cache, bundled fallback or push-based instant revocation.
Changes are reflected on the next eligible read, subject to that bounded policy.

Legacy `/api/public/storefront` retains its `testimonials` field as an empty array;
all unrelated response fields remain. Stored prototype JSON is preserved and is
not a public testimonial source. Bundled prototype feedback is never rendered.

## Focused verification

Completed checks include:

- 17 backend review/testimonial checks: security/permission separation, strict
  fields, Origin/CSRF, feature/unfeature, ineligible removal, immutable feedback,
  audit attempts, simultaneous revision conflicts, exact counts beyond 1,000 rows,
  bounded overflow, public minimization and moderation/product exclusion.
- Three frontend contract checks preserving genuine product rating aggregation
  and separating homepage curation from ordinary product reviews.
- 14 browser fixtures across Customer Reviews and Testimonials: populated/empty
  views, read-only preview, selection actions, 1440/1024/768/390px responsiveness,
  three focus-refresh cycles, retained state, permission revocation, independent
  homepage refresh despite catalogue failure, withdrawals, error hiding and expiry.
  The additional curation conflict/error-recovery check passed after an isolated
  Edge startup timeout on its first attempt. Conflict feedback persists after the
  list refresh, save errors are visible inside the preview, and controls recover.
- Connected Supabase read-only service result: eligible/featured/not-featured/
  displayed all zero, with zero returned public rows.
- Running localhost browser: authenticated Testimonials dashboard shows four zero
  cards and the informative empty state, without creation controls or page overflow.
  Loaded real homepage has no testimonial section/cards while other sections load.
- Running backend and Vite proxy: public testimonials HTTP 200 with `[]`, anonymous
  Admin access HTTP 401, and legacy storefront testimonials `[]`.
- Final frontend TypeScript validation (`tsc --noEmit`) and scoped diff/whitespace
  checks passed. Provider credential scanning found no live keys in the 22 changed
  source/test/documentation files. The existing working-tree exclusions are retained.

The existing backend was restarted after isolated security checks, with its exact
running environment captured in memory and preserved. It is listening on port
4177 (PID 13716). No environment files, feature flags or ordering settings changed.
No further backend restart is required for the loaded implementation.

No connected review mutation, new media, SQL execution, schema/RLS/grant change,
full regression suite, production build, commit, push or deployment was performed.

## Files changed

- `backend/server/index.js`
- `backend/server/routes/testimonialsV1.js`
- `backend/server/routes/public.js`
- `backend/server/schemas/reviewsV1.js`
- `backend/server/services/testimonialsService.js`
- `backend/server/services/reviewsV1Service.js`
- `backend/server/tests/testimonials-v1.test.js`
- `backend/server/tests/reviews-v1.test.js`
- `backend/server/tests/support/testimonialFixture.js`
- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/AdminTestimonialsPage.tsx`
- `frontend/src/admin/AdminTestimonials.css`
- `frontend/src/admin/AdminReviewsPage.tsx`
- `frontend/src/services/adminTestimonialsApi.ts`
- `frontend/src/services/adminReviewsApi.ts`
- `frontend/src/services/publicTestimonials.ts`
- `frontend/src/services/usePublicTestimonials.ts`
- `frontend/src/components/home/ReviewsSection.tsx`
- `frontend/tests/testimonialsBrowser.test.mjs`
- `frontend/tests/adminReviewsBrowser.test.mjs`
- `frontend/tests/reviewsIntegration.test.mjs`
- `docs/TESTIMONIALS_CURATION.md`
