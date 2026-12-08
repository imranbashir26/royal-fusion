# Banners & Campaigns — initial implementation

## Scope

The dedicated `/admin/banners` module uses `/api/v1/admin/promotions` and the existing `public.promotions` table. Public `/api/v1/public/promotions` is a narrow, uncached projection for `homepage_hero` and `announcement_bar` only. No prototype JSON campaign API, structural migration, uploads, provider deletion or media V2 activation is used.

Names, slugs, type, text, CTA, recorded image identity/URL/alt, display order, activation and inclusive timestamps use existing columns. Editors default Inactive; scheduling never mutates activation. Admin entry/display uses Asia/Karachi (UTC+05:00). Unchanged timestamps and optimistic revision tokens retain their original precision.

The hero uses the first currently live campaign ordered by display order and ID. Announcement campaigns retain deterministic ordering and the existing rotation with settings announcements. Existing local video/poster/product artwork and default content remain fallback behavior. Additional body copy is retained administratively but is not rendered by these two existing templates. Announcement images are references for administration; the bar remains text-only.

## Media safety

Photography must have a matching `product_media` identity and still be referenced by a published active product when first selected. Later edits may retain the same campaign reference after product-side retirement. No ownership is transferred.

The active legacy product-media checker now includes promotion public IDs and URLs. Its replacement, staged cancellation and detach paths defer Cloudinary cleanup, including when a reference query fails or returns negative. A negative read cannot exclude a campaign attachment in flight. Product reference detachment remains supported; automatic provider destruction is intentionally deferred for reconciliation. This is the same conservative lifecycle principle already used in the disabled V2 service, without enabling V2.

## Required deployed database verification

REST confirmed the table/columns during assessment, but does not establish deployed RLS, ACLs, constraints or triggers. `promotions-readonly-verification.sql` is prepared for a separately authorized operator to inspect those objects in a read-only transaction. It has NOT been executed by this implementation.

Before production use, confirm:

- The expected 19 columns/types, primary key, unique slug and case-insensitive unique index.
- Type, date-order and secure-image constraints; supported placement/text/order/CTA/image validation is additionally enforced by the API.
- RLS enabled. Public SELECT must require active AND inclusive start/end validity. Authenticated administrative read policies must use the approved permission resolver.
- No browser-role INSERT/UPDATE/DELETE, TRUNCATE, REFERENCES, TRIGGER or MAINTAIN access, including inherited/column privileges. PUBLIC must not grant a path around these restrictions.
- `service_role` has the approved backend CRUD permissions; preserve ownership and do not broaden grants as part of enabling this module.
- The installed timestamp trigger and its function are expected. API updates also explicitly advance `updated_at` and match its previous value atomically; no browser-supplied revision is truncated.
- `homepage.manage` and existing product-read authority are present in the current authorization model.

If any required object or privilege is absent/unsafe, stop release and seek a separately approved correction. Do not replay historical migration files.

## Focused checks

Run only the focused files, using isolated/query-evaluating fixtures and the existing browser harness that blocks all external traffic:

```
cd backend
node --test server/tests/promotions-v1.test.js
cd ../frontend
node --test tests/promotions.test.mjs
node --test tests/adminPromotionsBrowser.test.mjs
```

No shared campaign records or media are used by these checks. Production build and full regression suites are outside this task. A backend restart is required to load the new routes and active media-reference protection.

Focused results: 6 promotions backend cases, 6 selected existing legacy-media cases, 6 frontend schedule/fallback cases and 2 isolated browser cases passed (20 total). The browser fixture uses DOM-content readiness rather than waiting on every page asset; a cold-page load timeout was resolved by that focused harness adjustment. TypeScript validation reported only the pre-existing unused `Search` import in `frontend/src/admin/AdminCategoryManagement.tsx`; that unrelated file was left unchanged. Scoped Git whitespace validation passed after removing one new trailing space. No production build was performed.

## Files changed by this implementation

Backend:

- `backend/server/index.js`
- `backend/server/routes/promotionsV1.js`
- `backend/server/schemas/promotions.js`
- `backend/server/mappers/promotionMapper.js`
- `backend/server/services/promotionsService.js`
- `backend/server/services/productMediaAdminService.js`
- `backend/server/tests/promotions-v1.test.js`
- `backend/server/tests/admin-media-v1.test.js`

Frontend:

- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/AdminPromotionsPage.tsx`
- `frontend/src/admin/AdminPromotions.css`
- `frontend/src/services/adminPromotionsApi.ts`
- `frontend/src/services/promotionSchedule.ts`
- `frontend/src/services/usePublicPromotions.ts`
- `frontend/src/services/storefrontService.ts`
- `frontend/src/storefront/StorefrontProvider.tsx`
- `frontend/src/types/admin.ts`
- `frontend/src/components/home/HeroSection.tsx`
- `frontend/src/components/layout/AnnouncementBar.tsx`
- `frontend/tests/promotions.test.mjs`
- `frontend/tests/adminPromotionsBrowser.test.mjs`

Documentation:

- `docs/promotions-release-notes.md`
- `docs/promotions-readonly-verification.sql`
