# Newsletter application removal

Date: 2 December 2026. Local source changes only; no commit, deployment or shared backend restart performed.

## Removed functionality

- The shared Footer subscription form, promotional heading/copy, validation, state and API calls.
- Newsletter Admin navigation, resource configuration, page, client, legacy dashboard statistic and shared types.
- Public and Admin Newsletter API registrations, routes, service and schemas, including CSV export and subscriber mutations.
- Newsletter homepage editing controls and public content projections. Privacy-policy subscription copy is removed; account, order, contact, cookie and customer-rights protections remain.
- The Footer retains its branding, social links, shopping links, customer-care links and contact CTA, with responsive columns and a balanced copyright/credit row.
- The Admin wildcard redirect uses an absolute dashboard location so visiting the retired URL cannot loop.

## Modified files

Frontend:

- `frontend/src/components/layout/Footer.tsx`
- `frontend/src/pages/PrivacyPolicyPage.tsx`
- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/adminConfig.ts`
- `frontend/src/admin/AdminResourcePage.tsx`
- `frontend/src/admin/AdminSettingsPage.tsx`
- `frontend/src/types/admin.ts`
- `frontend/src/services/publicSettingsMapper.ts`
- `frontend/src/services/sanityContentService.ts`
- `frontend/tests/newsletterIntegration.test.mjs` — now retirement/browser checks.
- `frontend/package.json` — dedicated script renamed to `test:newsletter-removal`.

Backend:

- `backend/server/index.js`
- `backend/server/config/roles.js`
- `backend/server/routes/admin.js`
- `backend/server/utils/schemas.js`
- `backend/server/schemas/settingsV1.js`
- `backend/server/services/settingsV1Service.js`
- `backend/server/tests/newsletter-v1.test.js` — now retirement checks, with the existing schema-protection assertions retained.
- `backend/package.json` — dedicated script renamed to `test:newsletter-removal`.

Sanity/documentation:

- `sanity/schemas/homepage.ts`
- `sanity/queries.md`
- `docs/newsletter-removal.md`

## Deleted files

- `frontend/src/admin/AdminNewsletterPage.tsx`
- `frontend/src/services/adminNewsletterApi.ts`
- `frontend/src/services/newsletterService.ts`
- `frontend/src/services/newsletterResponse.ts`
- `backend/server/routes/newsletterV1.js`
- `backend/server/services/newsletterV1Service.js`
- `backend/server/schemas/newsletterV1.js`

## Intentionally retained

- `public.newsletter_subscribers`, all existing records, permissions, policies, indexes and historical migrations.
- Database verification scripts, ACL fixtures, migration manifests and test-selection baselines. Existing test filenames remain as removal guards so selectors stay valid.
- Historical execution records and documentation describing the old feature or its exclusion from scope.
- Hidden, read-only, deprecated Sanity field definitions for historical Newsletter content. No live projection or editor control uses them; stored Sanity values are not deleted.
- Existing saved JSON homepage keys and legacy data; no data rewrite was performed.
- Shared Contact Messages, authentication, verification/recovery, RBAC, Origin/CSRF, rate limiting, audit and transactional email infrastructure.
- Existing ordering restrictions and all unrelated working-tree changes.

## Focused verification

- Isolated real backend: retired public/Admin/legacy routes return 404 for reads and mutations; export/detail URLs also return 404. Fixture records remain unchanged. Other protected routes remain mounted.
- Browser fixtures: no subscription UI or requests; Footer columns do not overlap at 1440, 1024, 768 or 390 px. Desktop/tablet/mobile screenshots inspected. The retired Admin location redirects to `/admin/dashboard`; Contact Messages remains accessible.
- Focused Contact client, customer-authentication, sign-in/session refresh, verification callback, password-recovery, canonical product/variant, checkout and settings checks pass.
- Frontend TypeScript validation passes. Scoped whitespace/reference validation performed.
- Initial parallel checks hit environment startup timeouts; sequential reruns passed. The removed-URL browser check exposed a relative wildcard redirect loop, corrected in `AdminRoutes.tsx`.
- No SQL, migrations, full regression suites, production builds or shared-database mutations were run.

## Runtime handoff

The existing backend must be restarted to unload the old Newsletter routes. Source removal and 404 behavior were verified using an isolated backend, not by restarting or testing writes against the shared localhost process. Frontend changes use the existing development server's normal reload behavior.
