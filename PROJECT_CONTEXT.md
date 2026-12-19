# Royal Fusion Project Context

## WhatsApp order-confirmation local candidate — 19 December 2026

Implemented locally on `main` at `eaf406a`; no commit/push/deployment, production
SQL, real pairing/message or ordering/dispatch activation. The prior uncommitted
Release 018 closure remains intact; its recorded deployment outcomes were not
independently reverified during this task. Root vercel.json deletion and excluded
checkoutIntegration.test.mjs bytes are preserved.

Optional unchecked transactional consent is frozen with checkout retries. Proposed
additive Release 019 atomically delegates to unchanged checkout RPCs and records one
notification from saved order/item/component snapshots. Release 017 encrypted email
outbox/claim/Resend semantics remain intact. The separate Baileys 7.2.4 Node workspace
adds encrypted PostgreSQL auth, exclusive session ownership, bounded reconnect and
durable attempt fencing. Ambiguous sends require review, never blind resending;
delivered needs matching provider evidence. Owner Admin page includes private QR,
connection/worker status, fixed self-test, enable/pause, history/counts and eligible
bounded retries using existing auth/CSRF/Origin/recent-auth controls.

Final feature/regression evidence: native PostgreSQL 17.11 **17 PASS**, focused
backend/gateway **163 PASS**, frontend contracts **44 PASS**, Chrome browser **3 PASS**;
all zero failures/skips/cancellations. TypeScript/production build, lint (existing
warnings), exhaustive inventories and protected-source checks pass. Native commerce
schema is reconstructed from actual migrations with synthetic auth/data; browser and
transport use isolated fixtures. No live Supabase/WhatsApp delivery acceptance claimed.

Deploy only after independent review and separately authorized 019 PRE/install/POST,
dedicated session login/secret/backup/HTTPS hosting setup, authorized real QR pairing
and delivery acceptance. Automatic integration, worker and SQL control default off.
New explicit-consent checkout requires 019 before application rollout. Existing
ordering gates remain unchanged. See `docs/WHATSAPP_ORDER_CONFIRMATIONS_RELEASE019.md`,
`WHATSAPP_RELEASE019_VERIFICATION.md` and `WHATSAPP_RELEASE019_REVIEW.md` for operations,
exact inventory/results, initial fixture/setup failures and the one reviewed source
fingerprint change. No historical migration was edited or rerun in production.

## Request a Fragrance browser verification completed — 16 December 2026

**PASS — ready for separately authorized deployment.** The three outstanding browser
cases passed (3/3, zero failures/skips) using installed Google Chrome after bundled
Chromium launch remained unreliable. Isolated Vite HTML/module readiness was checked
before navigation. Customer submission/back retention, homepage desktop/mobile links,
responsive form/focus, and Admin detail/filter/page/modal interaction passed with
unchanged assertions/timeouts. Previously passed tests were not selected. The
earlier fresh-browser verification gap below is resolved; no application fix needed.
See FRAGRANCE_REQUESTS_RELEASE018.md for the exact evidence directory and initial
external readiness-helper ordering correction. Synthetic disposable database only;
verified process cleanup, no migration execution or connected writes. Application,
release restrictions and intentional exclusions unchanged. No commit/push/deployment.

## Integrated Request a Fragrance release checkpoint — 16 December 2026

Local `main`: `39795a74363e5376fd9b0103f51b4c34476c3cc9`. Request a Fragrance
application files and Migration 018 match the previously accepted `52a630c`
implementation; the merged CMS policy delivery/authenticated Sanity retrieval is
preserved. No application changes were required during this checkpoint.

Fresh targeted checks: two isolated database-backed application tests PASS
(submission/normalization/retry/conflict and Admin listing/search/filter/page/detail/
statistics/PII). The selected run totaled 2 PASS, 1 navigation-timeout failure before
browser form assertions, and 2 fail-fast skips. Chromium initialization/click smoke
passed. Fresh browser acceptance is incomplete; do not report this run as fully
passing. Prior unchanged-code evidence remains valid: 13/13 database checks,
10/10 application checks, three smoke checks, TypeScript and production build PASS.
No migration or full acceptance suite was rerun. Evidence and the outstanding
focused browser confirmation are detailed in FRAGRANCE_REQUESTS_RELEASE018.md.

Read-only production CMS checks: all four policy APIs HTTP 200, approved full content
and effective date 2026-12-15, including the fragrance-request Privacy amendments.
Older pending Privacy publication statements below are historical and superseded.
No connected records were changed. The synthetic cluster was stopped with verified
process cleanup. Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.

Deployment verdict is qualified by the fresh browser verification gap; no confirmed
application blocker was identified. Ordering/security/release controls, environment
files and intentional exclusions remain unchanged. Only these two documentation
files changed; no commit, push or deployment was performed.

## Request a Fragrance privacy/retention finalized — 13 December 2026

**PRIVACY AND RETENTION REQUIREMENTS DOCUMENTED.** Owner-approved classification:
customer fragrance inquiries/product demand research. Name/email required, WhatsApp
optional; use limited to request evaluation/relevant communication and demand research,
without automatic marketing consent. Authorized Admin access only. Retain two years
from submission (not resolution), subject to documented legitimate exceptions;
Owner-controlled manual reviews, no automatic deletion.

The revised local Privacy Markdown and matching Portable Text proposal include the
provisions; other policy bodies and existing public Privacy source are unchanged.
README/runbook record fresh local fingerprints and the need to reconcile the saved
Privacy draft through the fixed-identity/native-revision workflow during the
separately controlled publication window. No Sanity documents were accessed or
published. Effective dates and all release controls remain unchanged.

Release 018 notes now specify secure manual inventory/identity verification, scoped
holds, separate Owner authorization and privileged execution, count/transaction
checks, minimal protected evidence and backup/restore reconciliation. Service_role
has SELECT/INSERT only: no deletion UI/RPC exists and no privileges may be broadened.
The schema-only recovery archive cannot recover deleted customer rows; provider
backup/PITR remains unverified. No deletion, SQL, new feature or retention job was
implemented. Actual review dates/operator and coordinated policy publication remain
operational release steps; no unapproved privacy content decision remains.

Local application acceptance is unchanged: 10 tests PASS, 0 FAIL, 0 skipped plus
3 smoke checks and previous build/typecheck PASS. No acceptance suite was repeated.
No production access, database/security/configuration change, restart, commit, push
or deployment. Intentional exclusions retained. Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
Historical unresolved-privacy references below are superseded by this checkpoint.

## Request a Fragrance final focused local acceptance — 13 December 2026

**REQUEST A FRAGRANCE — APPLICATION ACCEPTANCE PASSED**. Final isolated run:
10 tests PASS, 0 FAIL, 0 skipped (five API, five browser); three preliminary
browser/control smoke checks PASS. Installed Chromium 151.0.7922.34 / Playwright
1.62.1 / Node 24.19.0. Customer and Admin viewport checks: 320/375/768/1440px.

The previously applied table `top:0` and confirmation-button fixes were verified
without further application changes. Passed all-row normal clicks, modal details,
Escape, Tab/Shift+Tab trapping and trigger focus restoration, search/filter/page/
reset, horizontal scrolling, customer workflow, lost-response retry/idempotency,
PII boundaries and actual canonical Admin authorization against synthetic DB state.
Previous passing TypeScript/build/syntax evidence was reused, not repeated.

Old launch failures stalled inside the shared browser before hook. Current direct,
synchronous-parent and real Vite-harness smoke checks all passed; the retained logs
cannot prove the earlier OS-level trigger. Do not invent a missing-dependency or
permission cause. Confirmed local runner defects fixed outside Git: buffered-only
coarse supervision replaced with existing owned-native-command containment/logging;
timestamped evidence avoids overwritten runs. No timeouts increased. After setup,
one run exposed a fixture's exact-label selector mismatch (8 pass/1 fail/1 skipped).
The actual combobox is correctly named Product type; using its semantic role/name
fixed the external test locator while retaining the 11-row Attar assertion. The
subsequent complete suite passed. No application accessibility defect was identified.

Final evidence: AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/
application-infra-2026-12-13T12-57-24-890Z/tests.log and result.json. Supervision
reports containmentVerified/cleanupComplete true; native PostgreSQL PID file absent
and port 55882 has no listener. All data was synthetic; no production access.
Migration 018 was neither changed nor rerun; SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
Only this handoff and the Release 018 doc changed in Git; local test-support edits
are outside Git. No new dependency, release-control/configuration change, commit,
push or deployment. Intentional exclusions remain preserved.

Limits: fixture query/session transport rather than live Supabase/auth; Chromium
only, no physical-device or full accessibility certification. The original transient
launch trigger remains unproven, but current smoke and complete acceptance passed.
Privacy/retention classification and separately approved production release remain
public rollout prerequisites. Earlier blocked verdicts below are historical.

## Request a Fragrance Admin table correction — 13 December 2026

Minimal scoped CSS correction applied at AdminFragranceRequests.css:3: header `top`
changed from the outer Admin-header offset to `0`. The x-overflow wrapper also
computes vertical overflow to auto, so sticky positioning is local to that wrapper;
the old 76px inset displaced the Actions heading over the first row. Sticky
positioning, horizontal scrolling, widths and visual design are retained. No global
style, pointer-events workaround, forced click or timeout increase was introduced.

Frontend TypeScript and production build PASS. Complete focused acceptance was
resumed with 10 cases including expanded all-row pointer/keyboard/modal/responsive
assertions. Both bundled-Chromium attempts failed at the unchanged browser-launch
hook: 10 hook failures each, 0 passes, no application assertions executed. The
installed Chrome-channel attempt also failed during setup and reached the existing
240-second outer runner bound; no completed acceptance result was obtained.
Verdict: **CHANGES REQUIRED**, due to blocked browser revalidation, not an additional
confirmed application defect. Do not claim the CSS correction or expanded Admin
accessibility checks are browser-verified. Earlier results below are historical.

Migration 018 was neither changed nor rerun. Its SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
No production access occurred. Temporary owned processes exited, PostgreSQL PID file
is absent and its port 55882 has no listener. Existing development services,
intentional Git exclusions and all release controls are preserved. Only the scoped
CSS, this handoff and docs/FRAGRANCE_REQUESTS_RELEASE018.md changed. No commit, push
or deployment. Detailed logs and outstanding checks are recorded in the release doc.

## Request a Fragrance acceptance resumed — 13 December 2026

Authorized fix applied only at RequestFragrancePage.tsx:72: `buttonClasses({})`
passes the helper's required options object and retains default styling. Frontend
TypeScript plus production build PASS; three feature backend JavaScript syntax
checks PASS. Focused application acceptance: **9 tests, 8 PASS, 1 FAIL, 0 skipped**.

Five API groups passed against actual routers/services/canonical Admin admission
and an owned PostgreSQL 17.11 fixture: persisted submission/retry/conflict behavior,
validation/Origin/payload bounds/sanitized errors, rate limits, concurrent HTTP
idempotency, authorization/customer isolation and Admin read/search/filter/page/
detail/statistics/PII boundaries. Three Chromium groups passed: full customer flow
and confirmation, Perfume/manual and Attar suggestions, back-value retention,
network-loss retry and duplicate-click protection, homepage/desktop/mobile Shop
navigation, labels/focus and customer widths 320/375/768/1440 px.

Stopped on a new genuine defect without correcting it: Admin View Details clicks
are intercepted by the sticky Actions header (scoped CSS lines 1-3 combines an
x-overflow container and 76px sticky-header offset). Playwright timed out without
force clicks or relaxed assertions. Admin modal/keyboard/UI pagination/filtering
and responsive acceptance remain blocked; verdict **CHANGES REQUIRED**.

Migration 018 was not rerun or changed; the already installed disposable database
was reused after marker/address/version checks. Synthetic data only. The real
Supabase/PostgREST transport and identity gateway were replaced by local fixtures;
no production access occurred. Temporary services closed and owned database port
55882 has no listener. Existing local services/release controls and intentional
exclusions remain unchanged. No commit, push or deployment.

Evidence: Local/Temp/rf-fragrance018-disposable-3QctyW/application/tests.log under
the current Windows user's AppData directory. Detailed boundaries, pending checks
and the Owner-confirmed production POST checkpoint are in
`docs/FRAGRANCE_REQUESTS_RELEASE018.md`. Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
The following initial-blocker entry is historical and superseded by this checkpoint.

## Request a Fragrance application acceptance blocked — 13 December 2026

Owner confirms Release 018 production installation and independently passed POST:
schema/constraints/indexes/RLS/ACLs, both RPCs, 48 browser-role exposure comparisons
and zero initial request records. No production connection was made in this task.
The prior 13 passing isolated PostgreSQL tests remain valid and were not repeated.

Focused application acceptance stopped at the first genuine defect, as instructed:
`npm run build --workspace frontend` failed with TS2554 at
`frontend/src/pages/RequestFragrancePage.tsx:72:950`. The confirmation link calls
`buttonClasses()` without the required options object; the helper destructures that
object without a default. This prevents compilation and would throw on rendering
the success branch (static conclusion; no runtime submission was attempted).
Minimal proposed fix is the call-site change to `buttonClasses({})`; it was not
implemented. Verdict: **CHANGES REQUIRED**.

This attempt: one failed frontend TypeScript/build command, zero completed API or
browser acceptance tests; Vite bundling was not reached. Remaining workflow,
security, Admin, responsive/accessibility and regression checks are unverified.
Only this handoff and docs/FRAGRANCE_REQUESTS_RELEASE018.md were changed. No
application service/database was started, no migration rerun, production write,
release-control/configuration change, commit, push or deployment occurred.
Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
Intentional exclusions remain preserved. Next step: authorize the minimal defect
correction and resume isolated application acceptance; retain privacy/retention
release prerequisites documented in the Release 018 notes.

## Request a Fragrance preparation — 12 December 2026

Additive implementation on main in the original development folder. The homepage
promotion is immediately below the unchanged original mapped Finder. Desktop Shop
and mobile Shop links sit below Find Your Fragrance. `/request-a-fragrance` has
three steps (Perfume/Attar, original fragrance/brand, name/email/optional WhatsApp),
retry-preserved input/key, duplicate-click protection and a database-confirmed-only
success screen with configured safe social links. No emails or WhatsApp automation.
Initial suggestions, checked against the current public catalogue, remain Imagination
(Louis Vuitton), Lost Cherry (Tom Ford), Sauvage Elixir (Dior), Libre (Yves Saint
Laurent) for both formats. Suggestions adapt to saved inspirations in that format.

`/admin/fragrance-requests` is read-only: unfiltered totals, top-20 normalized
fragrance/brand demand split by format, searchable/filterable/paginated submissions
and private details. Counts are submissions, not unique customers. Existing
`contact_messages.manage`/wildcard admission is enforced at frontend and backend;
no new permissions or authentication system are introduced.

Release 018 is prepared **but unapplied**:
`backend/supabase/release-migrations/018_fragrance_requests.sql` creates only the
new RLS-protected table and two service-only invoker RPCs. No browser table/RPC
access. UUID retry keys and immutable payload digests ensure atomic retry-safe
persistence; no partial/draft submissions are stored. Missing RPC/table fails
closed with an unavailable response, never a fake successful submission.
Read-only PRE/POST SQL and execution/recovery/privacy notes are in
`docs/fragrance-requests-release018-{pre,post}.sql` and
`docs/FRAGRANCE_REQUESTS_RELEASE018.md`. Owner approval and a successful manual PRE
are required before separate migration execution. Current deployment absence of
018 objects is not assumed from repository history alone.

No tests, browser checks, audits or builds were run; acceptance testing is separately
deferred. No shared writes, migration execution, policy edits, credentials/env
changes, dependencies, ordering/release activation, commits, pushes or deployment.
The Smart Finder, mapped homepage Finder, other Admin modules, catalogue, commerce,
authentication, branding, favicon/WhatsApp and root vercel.json exclusion are retained.
Confirm the privacy purpose/retention treatment of fragrance requests and a manual
retention procedure before public release; no deletion/consent system was invented.
Local services were started with unchanged configuration to load the additive code:
frontend `http://localhost:5174` (PID 212), backend `http://127.0.0.1:4177`
(PID 8072). Startup logs report ready/running and listeners were observed; no
HTTP submission, automated checks or migration execution was performed.

## Smart Finder release checkpoint — 12 December 2026

The original development folder is synchronized to main at `95ab91b` with released
branding and this handoff's prior history preserved. Approved Smart Finder work is
separate from the unchanged mapped homepage Finder. Targeted acceptance evidence:
all 11 prior computational failures corrected, 25 targeted computational checks
passing, and all 10 previously blocked functional checks passing on actual localhost.
Verified Office for Men naming equivalence groups the three independent article
identities without merging other variants. Invalid preferences are rejected,
families deduplicated, and overall-profile compatibility guards broader similarity.
No completed checks were rerun during Git synchronization. Original uncommitted
content is hash-verified in the external recovery backup; the excluded checkout
test's exact bytes now match main, and root vercel.json remains locally deleted.
Ordering, confirmation dispatch and all existing release restrictions are unchanged.

## Autonomous Smart Fragrance Finder — 11 December 2026

Implemented directly in the original `D:/Web-Dev-Projects/Royal Fusion` folder.
The separate Smart Finder at `/fragrance-finder` offers two paths: search/select up to two
catalogue-derived favourites, then similar recommendations; or exactly four
questions (liked families, disliked families, strength, style). Back/edit/restart
retain or reset answers explicitly; changing likes removes contradictory dislikes.
Results contain all meaningful matches with product-type filters, photographs,
name/type/volume, stock status and View Product links, without prices or registration.

`frontend/src/services/smartFragranceFinder.ts` is a deterministic, read-only
engine over the existing live public catalogue. Published/active perfumes, attars
and individual testers are eligible; Discovery Packs and prototype records are
excluded. Favourite choices group equivalent recorded inspirations while result
identities remain independent. Exact inspiration matches precede broader matches;
Broader similarity needs at least two non-generic shared notes across at least two
stages of each composition, compatible families and shorter-profile note coverage
of 0.35 (or 0.25 with three shared specific notes and two shared families). Layer weights
are top 2 / heart 3 / base 2; stable name/ID sorting resolves ties. There is no
price/popularity logic, product-specific recommendation mapping or result cap.

Quiz matching excludes recorded/classified disliked characteristics, requires at
least one selected liked family and applies verified saved style/projection.
Unknown values never become confirmed matches. All-No-Preference returns the
eligible catalogue without claiming personalized compatibility. Unknown-strength
alternatives appear only when no confirmed results exist and preserve all other
filters, including dislikes. A conservative product-independent note dictionary
explains inferred family associations separately from explicit saved profiles.

Read-only public catalogue inspection: 73 eligible records (23 perfumes, 25
attars, 25 testers), all with `inspired_by`; 62 have detailed notes. All sillage
fields are blank: genuine strength matching is currently unsupported. No strength
was inferred from longevity, concentration or product kind. Designer-brand search
is limited to text actually recorded with an inspiration. The public product DTO
does not expose verified tester-source relationships; testers use their own
recorded attributes, without name-based inheritance or private registry access.

Changed files: separate SmartFragranceFinder TSX/CSS (customer workflow and scoped presentation), new
`smartFragranceFinder.ts` (classification/ranking), `productionMappers.ts` and
`types/index.ts` (additive read-only inspiration/volume fields and saved-gender
provenance), and this handoff. Existing mapping display defaults are unchanged.
The Finder uses StorefrontProvider's existing public catalogue/refresh mechanism;
it does not depend on Admin Finder mappings or introduce additional API requests.

No automated tests, browser automation, audits, TypeScript checks or production
builds were run, as explicitly requested. Owner manual localhost acceptance remains
pending. Admin modules and manual preference assignments, database records/schema,
commerce/authentication/SEO, branding, WhatsApp/favicon, environment configuration,
dependencies, intentional working-tree exclusions and all release controls were
preserved. No commits, pushes, migrations or deployment occurred.

Local frontend started from the original folder at `http://localhost:5174`
(PID 2684; Vite startup reports ready). The existing `/api` proxy targets
`127.0.0.1:4177`. With explicit Owner authorization, the stopped existing backend
was started using `node server/index.js` from `backend` (PID 10244). Startup reports
the API running; one backend listener and one port-5174 frontend listener were
observed. No HTTP tests were made, and no backend code/configuration changed.
Manual Smart Finder entry point: `http://localhost:5174/fragrance-finder`.

Separation correction: the original homepage `components/home/FragranceFinder.tsx`
and CSS were restored exactly from pre-implementation commit `95ab91b`, retaining
their original Admin mappings and behavior. The completed new interface/styles
were moved to `components/fragranceFinder/SmartFragranceFinder.tsx` and CSS, with
the independent `smart-fragrance-finder` scope. The engine was not rewritten.
`FragranceFinderPage.tsx` and the existing App router provide the dedicated route.
Navbar places Find Your Fragrance inside the existing desktop Shop dropdown and
mobile Shop accordion; other links and drawer behavior are unchanged. The homepage
feature remains at `http://localhost:5174/#fragrance-finder`. No tests, audits,
builds or backend changes accompanied this correction; the existing frontend
serves source updates through Vite HMR without a restart.

Targeted corrections: favourites display one inspiration/article choice, prefer a
perfume representative and keep all format names searchable. Selected favourites
show actual product photos and detail links. Similarity already enumerated the
complete catalogue; the former union-based threshold and shared-heart/base gate
rejected supported cross-stage/long-profile overlaps. Coverage now addresses this
without allowing a single generic note to qualify. Result cards omit all matching
explanations/strength labels; unknown strength has one notice above relevant
results. The route-specific metadata title is Find Your Fragrance | Royal Fusion,
with noindex retained; six-page SEO ownership/publication controls are unchanged.
No automated checks, browser automation, audits or builds were run.

## Branding and responsive UI handoff — 10 December 2026

**Local acceptance: PASS within the documented scope.** Work is uncommitted in
`C:/Users/DCS/.codex/worktrees/branding-responsive-20261210/royal-fusion`, branch
`codex/branding-responsive-20261210`, based on main
`b4cb10850a15cb78e17bce4602861813f3abbbc0`. See
`docs/BRANDING_RESPONSIVE_ACCEPTANCE.md` for the page-wise inventory, exact files,
asset provenance, before/after screenshots, measurements and limitations.

Original Royal Fusion emblem favicon assets and official unmodified Meta WhatsApp
artwork replace the generic symbols. Confirmed fixes contain the 320px login/cart
layouts and search controls, keep hidden Admin navigation out of keyboard focus,
contain drawer focus/scrolling, release locks at desktop breakpoints and prevent
pack controls/contact/mobile navigation collisions. WhatsApp is suppressed during
dialogs, mobile typing, cart/checkout and visible footer content; contact links
and the configured number remain unchanged.

Evidence: 52 route states and 61 interactive states, all 15 requested widths plus
short-landscape layouts, Chromium/Firefox/WebKit: **8,475 viewport measurements
passed**. Final 21 branding/interaction tests and nine existing targeted browser
regressions passed; frontend TypeScript, production build and scoped diff checks
passed. Footer clearance passed all three engines. Tests use actual React routes
with isolated DTO/session fixtures; no business mutation or live order ran.
Physical mobile devices, native keyboards/safe areas and real Safari were not
certified. No completed verification was rerun following the final resume request.

Read-only deployment evidence: Belmo runs b4cb108 with healthy Supabase; Vercel
production still reports d671e05. These UI changes are local, not deployed.
Existing services, production data/configuration, release controls, dependencies,
Release 015 and the original checkout's excluded test change/deleted root
vercel.json are preserved. No commit, push, merge or deployment was performed.

## Controlled pre-launch source release — 7 December 2026

The Owner authorizes an explicit-file commit and push on
`codex/prelaunch-release-20261207`, preserving the excluded checkout test and unstaged
root vercel.json deletion. See `docs/PRELAUNCH_RELEASE_20261207.md` for scope,
verification evidence, CI/routing limitations and remaining deployment steps.
Policy content publication/public delivery are approved for the coordinated window;
no further content review is required. Do not publish or activate as an incidental
Git action. Ordering/confirmation dispatch remain disabled; Resend/encryption-key
provisioning and the official-domain connection are deferred. No main-branch push,
hosting change or production promotion is authorized by the Git operation itself.

## Latest security handoff — 7 December 2026

**Final local security: PASS WITH ACCEPTED EXCEPTIONS.** The Owner temporarily
accepts the documented Sanity/CLI residual risks, conditional on local-only Studio,
trusted inputs and isolation from production website/API artifacts. See the latest
runtime checkpoint in `docs/SECURITY_FINAL_ACCEPTANCE.md`. This is local acceptance,
not production security approval, ordering enablement or release activation.

Backend/frontend production audits are clean. Whole-installation findings remain
21 entries (10 High/11 Moderate; 40 advisory IDs), confined to Studio/CLI dependency
paths. No dependency changes or additional audits/suites were repeated in this phase.

Narrow updates: backend Zod4.6.7/Multer2.5.0, frontend Router7.18.7/Vite8.1.6,
compatible transitive body-parser2.4.0, IP/query parsers, DOMPurify, HTTP/WebSocket
copies and tar7.5.24. No new package names, overrides or force fixes. The prior
callback/error/privacy fixes remain intact. Verification: 184 backend/security,
32 frontend contract, five browser and one Studio control checks passed (222 distinct
checks); frontend/Studio TypeScript and frontend production build passed. The first
account browser case timed out during a concurrent cold run, then passed alone with
unchanged timeout/assertions; retained evidence records both attempts.

The authorized runtime reload now loads these fixes/packages: backend11344→14396,
frontend22208→3084, Studio12436→13748. Each has one listener; Studio binds127.0.0.1
and frontend::1. Backend retains its existing:: binding. Three spaced backend health
checks returned200 with healthy Supabase connectivity. Recorded assertions:37 against
the actual listeners and22 against an ephemeral loopback auth runtime using current
modules, actual nonsecret development policies and synthetic in-memory identities.
No connected authenticated session was created or refreshed; no business writer ran.

Preserved actual development overrides: MFA=false, guest linking=true,
secureCookies=false, trustProxy=false, development-loopback allowance=true.
Confirmation worker/dispatch, ordering, mediaV2, sale scheduling, public policy CMS,
sitemap and robots publication remain disabled; Studio policy editing remains enabled.
These development settings are not presented as production security configuration.
Only this handoff and the security report changed during runtime acceptance. Environment,
dependency files, application/security code, migrations and intentional exclusions
remain unchanged. Production hosting/artifact packaging and hardened runtime controls,
and separately authorized email/ordering activation remain future release gates.

Current functional checkout/guest-claim acceptance remains PASS, documented in
`docs/CHECKOUT_FINAL_ACCEPTANCE.md` and `docs/GUEST_ORDER_CLAIM_APPLICATION.md`.
Releases 016/017 are installed and independently POST-verified per the Owner.
Reuse these checkpoints; do not repeat the 590-check or migration suites, restore
deleted root `vercel.json`, modify the excluded checkout test, enable ordering,
send real email or activate other release controls without authorization.
The prototype inventory below is historical and does not override dated release
documentation or current implementation.

## Project Purpose

Royal Fusion is a luxury perfume eCommerce website for a premium fragrance brand. The goal is to deliver a polished storefront and a secure, client-manageable admin system where non-technical staff can manage products, categories, orders, coupons, banners, blogs, testimonials, reviews, newsletter subscribers, contact messages, SEO, shipping, payments, and website settings without editing code.

The design direction is royal, opulent, and conversion-focused: ivory, champagne gold, burgundy, marble cream, elegant serif headings, refined animations, and premium fragrance boutique presentation.

## Current Status

The project is currently a strong production-oriented prototype, not yet a final production deployment.

Completed:

- Luxury React storefront with homepage, shop, product detail, collections, attars, blogs, blog detail, about, contact, cart, checkout, wishlist, and not found pages.
- Premium preloader with Royal Fusion logo, loading bar, velvet curtain reveal, and synced hero animation.
- Sticky navbar, mobile drawer, search overlay, cart drawer, wishlist, WhatsApp button, footer, and mobile bottom bar.
- Zustand cart and wishlist persistence.
- Customer account modal with sign in, sign up, logout, and profile update.
- Customer signup/login supports email or phone, requiring at least one contact method.
- Admin dashboard prototype with protected routes and role-based navigation.
- Express API prototype with admin auth, public storefront endpoints, admin resource CRUD, orders, coupons, contact, newsletter, and media uploads.
- Local JSON database prototype in `backend/server/data/db.json`.
- Seven real Royal Fusion product images optimized as WebP and added to the current catalog.
- Supabase migration and seed files prepared.
- Sanity schema starters and query notes prepared.
- Optional Supabase/Sanity frontend clients added with fallback behavior.

Current product catalog:

- SHAHEEN
- FLORAL FUSION
- VOICE OF HEART
- PITCH BLACK
- BARAAN
- CHANGE
- CRIMSON CRYSTAL

## Tech Stack

Frontend:

- Vite
- React
- TypeScript
- Tailwind CSS
- React Router DOM
- Framer Motion
- Zustand
- Lucide React

Prototype backend:

- Node.js
- Express
- JSON file persistence
- JWT admin auth
- bcrypt password hashing
- Multer local uploads
- Zod validation
- Helmet
- CORS
- express-rate-limit

Production migration target:

- Supabase for database, auth, storage, and transactional eCommerce data.
- Sanity for editorial CMS content.
- Vercel or similar static/frontend deployment.
- Optional server routes or Supabase Edge Functions for privileged backend operations.

## Important Folders

- `frontend/src/pages`: public route pages.
- `frontend/src/components`: shared UI, layout, home, product, account, and animation components.
- `frontend/src/admin`: admin dashboard UI.
- `frontend/src/services`: frontend service layer and API clients.
- `frontend/src/store`: Zustand cart, wishlist, and customer auth prototype stores.
- `frontend/src/storefront`: storefront data provider.
- `backend/server`: Express API prototype.
- `backend/server/data/db.json`: local prototype database.
- `backend/server/uploads/products`: optimized product image assets served by the prototype API.
- `backend/supabase/migrations`: production Supabase SQL schema.
- `backend/supabase/seed`: starter SQL seed from current prototype data.
- `sanity/schemas`: Sanity Studio schema starters.
- `sanity/queries.md`: GROQ query starters.

## Local Setup

Install dependencies:

```bash
npm install
```

Run frontend only:

```bash
npm run dev
```

Run API only:

```bash
npm run dev:backend
```

Run full local stack:

```bash
npm run dev:full
```

Local URLs:

- Frontend: `http://localhost:5173`
- API health: `http://127.0.0.1:4177/api/health`

Create an admin user in the prototype API:

```bash
npm run admin:create -- --email owner@example.com --password "StrongPassword123!" --name "Owner Name"
```

## Deployment Setup

Current deployment status:

- Production deployment is not complete.
- The Vite frontend can build successfully.
- The Express API is a prototype and should not be treated as final production infrastructure.
- Supabase and Sanity production integration scaffolding exists, but real credentials/projects are not connected yet.

Recommended production deployment:

- Frontend on Vercel.
- Supabase for Postgres database, Auth, Storage, and RLS-protected data access.
- Sanity hosted Studio for CMS content.
- Optional server routes or Supabase Edge Functions for privileged writes, order workflows, webhooks, and integrations.

Supabase setup artifacts:

- `backend/supabase/migrations/001_initial_schema.sql`
- `backend/supabase/seed/001_starter_catalog.sql`
- `backend/supabase/README.md`

Sanity setup artifacts:

- `sanity/schemas/*`
- `sanity/queries.md`
- `sanity/README.md`

## Environment Variables

Do not commit real secret values. The repo should only include names/placeholders.

Current/prototype variables:

- `PORT`
- `CLIENT_ORIGIN`
- `JWT_SECRET`
- `ADMIN_SETUP_KEY`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `ADMIN_NAME`

Supabase variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `USE_SUPABASE`

Sanity variables:

- `VITE_SANITY_PROJECT_ID`
- `VITE_SANITY_DATASET`
- `VITE_SANITY_API_VERSION`
- `SANITY_API_TOKEN`

Monitoring/email variables:

- `SENTRY_DSN`
- `RESEND_API_KEY`

Important rule:

- Never expose `SUPABASE_SECRET_KEY`, `SANITY_API_TOKEN`, or other privileged secrets in browser/Vite code.

## CMS And Admin Workflow

Current prototype admin:

- Admin login exists at `/admin/login`.
- Admin dashboard routes exist for products, categories, orders, customers, coupons, banners, blogs, testimonials, reviews, newsletter, contact messages, settings, SEO, and users.
- Admin routes are protected by JWT auth and role permissions in the Express prototype.
- Admin resource forms have frontend and backend validation for important fields.
- Media upload currently writes to local `backend/server/uploads`.

Production workflow target:

- Products, categories, prices, stock, coupons, orders, reviews, shipping, payments, customers, newsletter, contact messages, and settings should move to Supabase.
- Blogs, authors, blog categories, homepage content, banners, FAQs, policies, and fragrance guide content should move to Sanity.
- Admin dashboard should remain the management interface for eCommerce/transactional operations.
- Sanity Studio should be used for editorial content and safe text/image updates.

Current service fallback order:

1. Supabase/Sanity clients when env vars are configured.
2. Express prototype API.
3. Local TypeScript fallback data.

## Security Decisions

Already implemented in prototype:

- Admin passwords are hashed with bcrypt.
- Admin API uses JWT auth.
- Admin roles and permissions are defined.
- Protected admin routes exist.
- Express API uses Helmet.
- CORS is restricted by configured origins.
- Basic rate limiting is enabled.
- Request body sanitization exists.
- Zod validation exists for critical backend inputs.
- Product/admin forms include validation.
- Environment validation checks core runtime secrets.

Production security decisions:

- Use Supabase Auth for customer and admin identity.
- Use Supabase Row Level Security on all exposed tables.
- Keep service role credentials server-only.
- Store product/media assets in Supabase Storage with strict bucket policies.
- Use Sanity roles for content editors and blog writers.
- Add admin audit logs for all create/update/delete actions.
- Add server-side stock validation during checkout.
- Do not trust frontend validation alone.
- Do not delete orders; cancel/refund/archive instead.

Known prototype limitations:

- Customer auth is currently browser/localStorage based and must be replaced with Supabase Auth before production.
- Admin JWT is currently stored client-side and should be replaced/hardened in the production auth flow.
- Local JSON persistence is not production-safe.
- Local uploads are not production-safe.
- Real payment integration is not complete.

## Known Issues And Gaps

- Supabase project is not connected yet.
- Sanity project is not connected yet.
- Vercel/domain deployment is not configured yet.
- Product/order/admin data still persists to local JSON in the prototype API.
- Customer profile/account data still uses local browser storage.
- Checkout creates prototype orders only.
- Payment gateway integrations are not live.
- Email/WhatsApp automation is not live.
- No complete E2E test suite yet.
- No production monitoring or error tracking configured yet.
- No final client training/handover package yet.
- Worktree may contain many uncommitted/untracked files from ongoing development.

## Testing Commands

Lint:

```bash
npm run lint
```

Production build:

```bash
npm run build
```

API smoke test:

```bash
npm run api:smoke
```

Production environment readiness check:

```bash
npm run env:check:prod
```

Expected today:

- `npm run lint` should pass.
- `npm run build` should pass.
- `npm run api:smoke` should pass.
- `npm run env:check:prod` should fail until real Supabase/Sanity production env vars are supplied.

## Next Steps

Recommended order:

1. Create/connect Supabase project.
2. Apply `backend/supabase/migrations/001_initial_schema.sql`.
3. Apply `backend/supabase/seed/001_starter_catalog.sql`.
4. Create Supabase Storage buckets for product images and site assets.
5. Replace local customer auth with Supabase Auth.
6. Replace JSON product/category/order/coupon/settings persistence with Supabase.
7. Connect admin dashboard CRUD to Supabase-backed APIs or Edge Functions.
8. Create/connect Sanity project.
9. Add Sanity Studio using the schemas in `sanity/schemas`.
10. Connect blogs, homepage content, banners, FAQs, policies, and fragrance guide to Sanity.
11. Replace local uploads with Supabase Storage.
12. Finalize checkout, stock deduction, coupons, shipping, and order confirmation.
13. Add payment method flow: COD/bank transfer first, then JazzCash/Easypaisa/card if required.
14. Add email and WhatsApp notifications.
15. Add E2E tests for customer checkout and admin CRUD.
16. Configure Vercel deployment, production env vars, domain, SSL, monitoring, and backups.
17. Prepare final client documentation and admin training notes.

## Guidance For A New Codex Session

If this project is opened in another Codex account, start by reading:

1. `PROJECT_CONTEXT.md`
2. `PRODUCTION_READINESS.md`
3. `BACKEND_PLAN.md`
4. `backend/supabase/README.md`
5. `sanity/README.md`
6. `ADMIN_MANAGEMENT_DOCS.md`

Then inspect current files before making changes, because the repo is actively evolving.
