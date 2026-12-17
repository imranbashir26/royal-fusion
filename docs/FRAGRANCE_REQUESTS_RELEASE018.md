# Request a Fragrance — Release 018

## Outstanding browser checks completed — 16 December 2026

**PASS — ready for separately authorized deployment.** Only the three outstanding
browser cases were selected: customer three-step validation/back retention and
database-backed confirmation; homepage promotion/desktop-mobile Shop navigation,
responsive form and focus labels; Admin listing/detail/search/filter/pagination,
responsive containment and modal keyboard interaction. Final result: **3 PASS,
0 FAIL, 0 skipped**, 25.014 seconds. No previously passed application tests were
selected. Assertions, launch/navigation timeouts and application code are unchanged.

The bundled Chromium again timed out during launch; the installed supported Google
Chrome channel then passed. An initial external readiness hook ran before the shared
harness origin existed; that local helper ordering error was corrected by checking
readiness after page-fixture initialization. The successful run explicitly verified
HTTP 200 for isolated Vite HTML, main.tsx and App.tsx before application navigation.
No application defect was identified. This supersedes the browser verification gap
in the earlier checkpoint below.

Evidence: `C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/browser-outstanding-2026-12-16T18-56-10-270Z/`.
The runner reports containmentVerified and cleanupComplete true, remoteAccess false
and migrationExecuted false. Only synthetic data in the existing disposable
PostgreSQL fixture was used; the browser and fixture database were stopped afterward.
No connected writes, migrations, release activation, commit, push or deployment.

## Integrated-main deployment checkpoint — 16 December 2026

Reviewed local `main` at `39795a74363e5376fd9b0103f51b4c34476c3cc9` after
the deployed policy-only release was merged. The Request a Fragrance application
files and Migration 018 are unchanged from the accepted `52a630c` implementation.
The combined metadata policy retains the Request page identity and the approved
policy wording corrections. The authenticated server-side Sanity policy retrieval
and enabled CMS policy delivery from `3e32098` remain intact.

Verification performed for this checkpoint:

- Two selected isolated PostgreSQL-backed application tests passed: normalized
  public submission, minimal response, identical retry and changed-payload conflict;
  and protected Admin listing, search, type filter, pagination, detail, statistics
  and PII boundaries. No migration was executed and no connected records were used.
- The selected browser run recorded **2 PASS, 1 FAIL, 2 skipped** overall: its first
  browser case timed out at `page.goto` (12 seconds, waiting for document load),
  before form assertions. The homepage/navigation and Admin browser cases were
  stopped by the existing fail-fast behavior. Installed Chromium initialization
  and a minimal click smoke passed separately. The navigation timeout does not
  establish an application defect; fresh browser acceptance is incomplete.
- Reused the unchanged implementation's prior **13/13 database checks, 10/10
  application tests, three smoke checks, TypeScript and production build PASS**.
  This is retained evidence, not a claim that those suites were rerun successfully.
- All four deployed public CMS policy GETs returned HTTP 200 with effective date
  `2026-12-15`; titles, routes and full normalized Portable Text matched the approved
  proposal, including the fragrance-request Privacy provisions. This supersedes the
  older pending-publication statements below. These requests were read-only.

Current isolated run evidence:
`C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/main-integration-2026-12-16T18-31-23-127Z/`.
Containment and cleanup were verified; the disposable PostgreSQL cluster is stopped.
Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.

No confirmed application release defect was found and no application correction was
made. **Readiness: implementation verified against retained acceptance evidence;
fresh browser revalidation remains blocked by the navigation timeout.** Do not
represent this checkpoint as a new fully passing browser acceptance run. A focused
browser confirmation is the outstanding verification item before an unconditional
deployment verdict. Manual retention review scheduling/operator remains an Owner
operational responsibility; no deletion or retention automation was introduced.

Only this document and PROJECT_CONTEXT.md were updated. No commit, push, deployment,
configuration change, ordering activation or database mutation was performed outside
the disposable synthetic fixture. The intentional root `vercel.json` deletion and
excluded checkout test were preserved.

## Privacy and retention finalized — 13 December 2026

**PRIVACY AND RETENTION REQUIREMENTS DOCUMENTED.** Owner approval resolves the
previous privacy-purpose/retention prerequisite. Customer fragrance inquiries and
demand research require name/email, optional WhatsApp, authorized Admin access,
relevant request communication and no automatic marketing consent. Retention is two
years from submission with documented legitimate exceptions, reviewed manually by
the Owner; no automatic deletion. The detailed decision, privileged manual deletion
procedure and backup limitations are recorded below under the Owner-approved privacy
section. No migration, application permissions or release controls changed.

Local Privacy Markdown/Portable Text and publication preparation notes were updated;
no public source or Sanity document was changed. Coordinated editorial publication,
readback/recovery snapshots and actual manual-review dates/operator remain operational
steps. Final local application acceptance remains 10 PASS / 0 FAIL / 0 skipped plus
3 passing smoke checks; no tests were repeated for this documentation amendment.
Earlier references to unconfirmed privacy classification are historical and are
superseded by this checkpoint and the approved section below.

## Browser infrastructure resolved and final focused acceptance — 13 December 2026

Verdict: **REQUEST A FRAGRANCE — APPLICATION ACCEPTANCE PASSED** for the focused
isolated local scope. This supersedes the blocked local verdicts retained below.
The separately supplied production database POST checkpoint remains unchanged;
no production connection or new production verification was performed here.

### Diagnosis and confirmed infrastructure corrections

The older setup failures occurred at `variantBrowserHarness.mjs:92`: a browser
process was spawned, but Playwright launch did not complete within its existing
30-second bound. The shared before hook then marked all cases failed, even API
cases whose bodies never ran. The Chrome attempt also reached the outer runner's
240-second bound. Those logs do not establish an exact historical OS-level cause;
there is no evidence warranting a claim of missing browser DLLs, bad permissions,
port conflicts or application startup failure.

Differential checks now passed with unchanged timeouts: (1) direct installed
Chromium launch and button click; (2) the same smoke under the old synchronous
parent/environment filtering; (3) actual Vite harness, isolated catalogue fixtures,
Request page loading and step navigation. Chromium first became ready in 2.794s;
the synchronous-parent smoke took 357ms to become ready. Installed Playwright and
playwright-core both resolve to repository version 1.62.1. No dependencies/browsers
were installed. These checks rule out a persistent installation/launch-permission
problem; the original intermittent launch trigger was not reproduced.

Confirmed defects in the local acceptance runner were corrected outside Git:

- Its coarse `spawnSync` timeout and buffered-only output did not provide owned
  descendant cleanup evidence or live failure-stage logs. The runner now reuses
  existing `owned-native-command.mjs` supervision/Windows job containment, with the
  same 240-second bound, per-process logs and verified cleanup. Application/browser
  launch and assertion timeouts were not increased.
- Reusing one output directory overwrote evidence between attempts. Each run now
  gets a timestamped evidence directory; prior failure logs remain retained.
- Once setup succeeded, a run produced 8 PASS / 1 FAIL / 1 skipped because the test
  used exact `getByLabel('Product type')`. The current implicit label contains the
  select options; Playwright label-text matching differs from the control's computed
  accessible name. The recorded accessibility snapshot identifies a combobox named
  `Product type`. Only the external test locator changed to the combobox role/name;
  selecting Attar and asserting exactly 11 returned rows remain unchanged. This
  was a selector-contract failure, not an application accessibility-name defect.

No application, shared browser harness, dependency, global style or migration was
changed during this infrastructure task. The existing scoped `top:0` fix and
`buttonClasses({})` fix were tested as-is.

### Final actual test results

- **3 differential smoke checks PASS** (including 1 node:test Vite-harness smoke).
- **10 focused acceptance tests PASS, 0 FAIL, 0 skipped**, final TAP duration
  39.097 seconds. Five API tests and five browser tests completed; no hook failures.
- Passed actual router/service database-backed submission and normalized email;
  same-key retries, changed-payload conflicts and concurrent HTTP idempotency;
  invalid/oversized/malformed payloads, Origin/rate-limit enforcement and error
  redaction; canonical Admin authorization and expired/customer/inactive/noncanonical
  denial; protected search/filter/pagination/detail/statistics and PII boundaries.
- Passed customer three-step workflow, Perfume/manual and Attar suggestions,
  validation/back-value preservation, real database-confirmed success, lost-response
  recovery using the original key, duplicate-click prevention and no submitted PII
  in browser storage. Homepage promotion and desktop/mobile Shop links passed.
- Admin interaction passed: 20 normal first-page row clicks, first/last rows at each
  tested width, all 3 second-page rows, and the searched row (32 normal openings in
  the expanded regression). No forced clicks or pointer-event modifications.
- Passed modal details, dialog name/aria-modal, Escape closing, Tab/Shift+Tab wrap,
  return focus to each first-page trigger, filtering, pagination, search/reset and
  local horizontal scrolling. Headers retain sticky positioning with top 0.
- Customer/Admin containment checked at 320/375/768/1440px. Browser: installed
  Chromium 151.0.7922.34, Playwright 1.62.1, Node 24.19.0. These are viewport checks,
  not physical-device/soft-keyboard or universal compatibility claims.
- The previous successful frontend TypeScript/production build and backend syntax
  checks are reused; no application code changed here, so builds were not repeated.

### Evidence, isolation and remaining release boundaries

Final evidence directory:
`C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/application-infra-2026-12-13T12-57-24-890Z/`.
`tests.log` contains TAP and accessibility evidence; `result.json` reports status 0,
kind success, containmentVerified true, cleanupComplete true, remoteAccess false
and migrationExecuted false. The corrected Admin screenshot is retained at
`C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/application/admin-layout-corrected.png`.
Local runner, three smoke/control scripts, runner backup, acceptance fixture and
`infrastructure-acceptance-result.json` remain outside Git under the existing
`RoyalFusion/runtime/fragrance018-application-20261213` directory.

The existing owned PostgreSQL 17.11 fixture was reused after identity checks, with
synthetic data only. Migration 018 was not rerun or modified. Native DB-backed
query adaptation and session restoration are isolated seams; no live Supabase/
PostgREST or auth provider was exercised. All external application browser requests
were intercepted. The owned process tree exited and PostgreSQL stopped; its PID
file is absent and port 55882 has zero listeners. Existing services were untouched.

No remaining blocker was found within this local acceptance scope. Historical
intermittent launch stalls have no proven underlying OS cause; retained diagnostics
and supervised unique-output runs support investigation if they recur. Firefox,
WebKit, physical devices, screen readers and full WCAG conformance were not tested.
Fixture-only pg client concurrency emits a deprecation warning for future pg 9;
current installed pg 8 execution passed, and no application change is indicated.
Public rollout still requires its separately controlled release and the documented
privacy-purpose/retention decision. No release flags, production records, application
configuration, commits, pushes or deployments changed. Both intentional exclusions
are preserved. Repository edits this task are only PROJECT_CONTEXT.md and this doc.
Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.

## Admin table correction and blocked revalidation — 13 December 2026

### Exact CSS cause and minimal correction

The table wrapper sets `overflow-x:auto`. With the other overflow axis left at
its initial `visible`, CSS computes the vertical axis to `auto`, making the wrapper
the sticky scroll container. The table headers incorrectly used the outer Admin
header's 76px inset inside that local container. This displaced the Actions header
over the first row, consistent with the previously recorded pointer interception.

Only `frontend/src/admin/AdminFragranceRequests.css:3` was corrected:
`top:var(--admin-header-height,76px)` became `top:0`. Sticky positioning, table
widths, contained horizontal scrolling, colors, padding and all global styles are
unchanged. No pointer-events workaround, forced click or timeout increase was used.
The previous `buttonClasses({})` fix remains unchanged.

### Actual results and limitations

- `npm run build --workspace frontend`: PASS, exit 0. TypeScript and Vite production
  build completed with the existing nonfatal large-chunk warning.
- The full focused suite was resumed and extended from 9 to 10 cases. New coverage
  requests normal clicks on every first-page View Details button, remaining-page
  actions, search/reset, modal semantics, Escape, Tab/Shift+Tab focus trapping,
  trigger-focus restoration and containment/horizontal scrolling at
  320/375/768/1440 px. These are prepared assertions, NOT verified outcomes.
- Attempts 1 and 2 using bundled Chromium failed in the shared browser-launch hook
  at its unchanged 30-second launch timeout. Each TAP run reported 10 failed cases,
  0 passed, 0 skipped, all due to hook failures; no application test body executed.
  Attempt 2 ran after the successful build, without parallel build activity.
- Attempt 3 used the harness's existing installed Google Chrome channel. It failed
  during setup, marked all 10 cases with before-hook failures, then reached the
  existing outer runner's 240-second bound (`ETIMEDOUT`); no completed TAP summary
  or application assertion result was produced. No browser was downloaded and no
  repository test infrastructure, application timeout or assertion was weakened.
- Consequently the table correction, all-row clickability, Admin modal/keyboard
  behavior and complete post-correction suite are **BLOCKED/UNVERIFIED**, not PASS.
  No additional genuine application defect was established. Earlier 8-pass/1-fail
  evidence remains historical; it does not validate this CSS correction.

Verdict: **CHANGES REQUIRED** — browser acceptance cannot be signed off until the
focused suite executes with a working browser. No further application changes are
justified by the browser bootstrap failures alone.

### Isolation and evidence

The existing owned loopback-only PostgreSQL fixture was reused; Migration 018 was
not modified or rerun. No production connection, data write, release-control change,
commit, push or deployment occurred. Runner cleanup stopped PostgreSQL; its PID file
is absent and port 55882 has zero listeners. Inspection found no surviving owned
runner/test-worker/browser processes from the final attempt. Existing development
services were not restarted. Intentional exclusions remain unchanged.

Evidence directory outside Git:
`C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/application/`:
`browser-bootstrap-failure.log`, `browser-bootstrap-retry-failure.log`, and the final
`tests.log` / `result.json` preserve the three attempts. Expanded acceptance test
code remains outside Git in the existing `fragrance018-application-20261213` runtime
folder. Only scoped CSS and the two requested documents changed in this task.

Migration checksum remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
The following dated acceptance entries are historical and superseded by this
latest checkpoint; the independently supplied production POST remains valid.

## Resumed application acceptance — 13 December 2026

The Owner authorized the exact minimal fix: the confirmation link in
`frontend/src/pages/RequestFragrancePage.tsx:72` now uses `buttonClasses({})`.
The helper requires a destructured options object and supplies defaults for its
optional properties; passing an empty object preserves the intended button style.
No helper or other implementation was changed.

### Actual verification

- `npm run build --workspace frontend`: PASS, exit 0. Frontend TypeScript and Vite
  production bundling completed. Existing >500 kB chunk-size warnings are nonfatal;
  no optimization or dependency changes were made.
- `node --check` on the feature router, service and schema: all three PASS. Backend
  implementation is JavaScript; no backend TypeScript/build command is defined.
- Focused application acceptance: **9 tests, 8 PASS, 1 FAIL, 0 skipped**. Tests used
  actual feature routers/services and canonical AdminAuthorizationService, an
  isolated native PostgreSQL 17.11 database already containing Release 018, and
  Chromium with the existing variantBrowserHarness. Synthetic cookie-session
  restoration and a PostgreSQL-backed Supabase-query adapter were fixture seams;
  no real Supabase/PostgREST transport or live authentication provider was used.
- All five API groups passed: minimal persisted public response/email normalization;
  same-key retries/conflict handling; missing/foreign Origin rejection, six invalid
  field cases, malformed/oversized payloads and sanitized provider errors; five-
  attempt rate limiting and concurrent HTTP idempotency; canonical active Admin,
  expired/anonymous/customer/noncanonical/inactive-profile denial; and real-database
  Admin list/search/type filtering/pagination/detail/statistics with PII boundaries.
- Three Chromium groups passed: complete three-step submission, Perfume/manual
  entry, Attar suggestion selection, validation/back-value retention and actual
  persisted confirmation; a deliberately lost response after database commit,
  duplicate-click prevention and retry with identical key/payload, without browser
  storage of submitted PII; homepage promotion plus desktop/mobile Shop links,
  customer-page horizontal-overflow checks at 320/375/768/1440 px, accessible field
  labels and step-heading focus.

### Additional genuine defect — acceptance stopped

The ninth test loaded the real Admin listing with 23 synthetic rows but could not
click the first View Details button. Playwright reported the sticky `Actions`
`<th>` intercepting pointer events repeatedly, with the Admin header also
intercepting during scroll attempts. It timed out at the unchanged 12-second
locator timeout. No forced click, timeout increase or assertion relaxation was used.

Relevant scoped CSS is `frontend/src/admin/AdminFragranceRequests.css:1-3`:
`overflow-x:auto` wraps the table while its header uses `position:sticky` with a
76px Admin-header offset. Static inspection identifies this scroll-container/offset
combination as the likely layout cause. The pointer obstruction is browser-confirmed;
no CSS correction or further verification was attempted after this genuine failure.

Verdict: **CHANGES REQUIRED**. Admin modal/details interaction, keyboard behavior,
UI filtering/pagination and Admin responsive containment remain blocked/unverified.
Their corresponding API behaviors passed independently. Firefox/WebKit, screen-reader
acceptance, independent cross-IP email-limiter coverage, and live provider transport
were not tested. Additional targeted regressions were not run after the stop.

### Isolation, evidence and release boundary

The database data-directory marker, loopback address and PostgreSQL 17 identity were
checked before fixture SQL. Existing disposable database port 55882 was used; the
migration was neither changed nor rerun. All test records were synthetic, confined
to that owned cluster. Browser external traffic was intercepted. Vite/API/browser
fixtures shut down; PostgreSQL shutdown was confirmed by absent PID file and zero
listeners on its owned port. Existing development services were not restarted.

Evidence: `C:/Users/DCS/AppData/Local/Temp/rf-fragrance018-disposable-3QctyW/application/tests.log`
and `result.json`. Three new test-support files are outside Git under
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/fragrance018-application-20261213/`.
Repository changes this task: only the authorized call-site fix, PROJECT_CONTEXT.md
and this release document. Migration SHA-256 remains
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
No production connection/write, release-control change, commit, push or deployment
occurred. Intentional exclusions remain preserved. The separately verified production
POST checkpoint below remains valid; it does not establish application acceptance.

## Earlier production checkpoint and initial build blocker — 13 December 2026

Owner-confirmed checkpoint: Release 018 is installed in production and corrected
production POST verification passed for schema, constraints, indexes, RLS, ACLs,
both RPCs, all 48 browser-role exposure comparisons and zero initial requests.
This is supplied independent production evidence, not a production connection or
new database verification performed during this task.

Previous isolated database evidence remains valid: 12 focused groups / 13 tests
including the parent passed on PostgreSQL 17.11, with no failures or skips. That
suite was not repeated, and Migration 018 was not rerun for application acceptance.

Application acceptance stopped on its first genuine implementation defect:

- Command: `npm run build --workspace frontend` (TypeScript then Vite build).
- Result: exit 1; one reported TypeScript diagnostic, TS2554, at
  `frontend/src/pages/RequestFragrancePage.tsx:72:950`: expected one argument but
  received zero. The confirmation screen's Explore Our Collection link calls
  `buttonClasses()`; `frontend/src/utils/buttonClasses.ts:6` destructures a required
  options object with no default object argument. Besides blocking compilation,
  static inspection shows this call would throw when the success branch renders;
  that runtime consequence was not exercised or claimed as browser evidence.
- Required minimal correction for a separately authorized fix: pass an empty
  options object at this call site (`buttonClasses({})`). No implementation
  correction was made because the Owner required stopping and reporting defects
  before implementing corrections.
- Counts this attempt: one frontend build/typecheck command failed; zero completed
  application/API/browser acceptance tests; Vite bundling was not reached. No
  backend regression or additional acceptance checks ran after the failure.
- Submission, retry/idempotency integration, Admin behavior, security API cases,
  navigation, responsive/accessibility checks and remaining targeted regressions
  are therefore unverified at application level, not PASS or silently skipped.
- No isolated application service/database was started, no production connection,
  customer submission, email, migration, configuration/release-control change,
  commit, push or deployment occurred. Only this document and PROJECT_CONTEXT.md
  were updated; intentional Git exclusions and application work were preserved.

Verdict: **CHANGES REQUIRED**. Resolve the confirmed call-site defect, then resume
focused isolated application acceptance. Existing privacy/retention prerequisites
still apply. Database installation does not establish application acceptance or
public release authorization.

Migration SHA-256 rechecked unchanged:
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.

## Historical preparation record — 12 December 2026

The preparation and pre-installation instructions below are retained as historical
evidence; statements describing an unapplied migration or deferred testing refer
to that earlier checkpoint and are superseded by the dated checkpoint above.
No connected writes occurred during local preparation.

## Implementation and release boundary

- `/request-a-fragrance`: one step at a time, Perfume (50 ml) or Attar (12 ml),
  fragrance/brand, then name/email/optional WhatsApp. Back retains values. Validation
  and submission failures retain the form. Success requires a validated 201 DTO
  from confirmed database persistence; there is no mock success or local fallback.
- Homepage promotion sits immediately after the original mapped Finder. Both Shop
  menus link below Find Your Fragrance. No floating/footer links were added.
- `/admin/fragrance-requests`: read-only listing/details, search/type filtering,
  pagination, unfiltered authoritative totals and top-20 fragrance/brand demand.
  Counts are completed submissions, **not unique or verified customers**. Original
  text is rendered as React text. Contact details appear only in protected details.
- Success social links use current Store Settings, strict HTTPS/platform hostname
  validation, no credentials, and no hardcoded account destinations.
- Both the new public page and Admin route retain noindex/release restrictions.

### API contracts

| Method / path | Contract |
| --- | --- |
| POST `/api/v1/public/fragrance-requests` | Strict `{submissionKey,productType,fragranceName,brandName,customerName,email,whatsapp}`; 201 `{data:{id,createdAt},meta:{requestId}}` only after persistence |
| GET `/api/v1/admin/fragrance-requests` | Protected list; page/pageSize/search/productType; no email/WhatsApp/hash/key in list |
| GET `/api/v1/admin/fragrance-requests/:id` | Protected original submitted detail |
| GET `/api/v1/admin/fragrance-requests/statistics` | Protected all-record totals and top-20 fragrance/brand groups with Perfume/Attar breakdown |

Public submissions reuse Origin validation, original-body strict Zod validation,
8kb payload limit and existing rate-limit conventions (5/hour per IP and hashed
normalized email). No privileged client or direct Supabase access is added to the
browser. Errors are sanitized; neither request bodies nor contact values are
logged. Public read/list/detail endpoints do not exist. Contact-form routes and
authentication mechanisms are unchanged. Protected reads reuse canonical Admin
admission and the existing **contact_messages.manage** engagement permission or
wildcard, on both sidebar and backend. No existing role/permission rows are changed.
As with existing engagement modules, GETs do not require mutation CSRF tokens;
there are no Admin mutation routes. Request correlation remains supplied by the
existing server middleware; submission success is not an admin audit action.

## Database surface

Next unused **release** number in repository: 018 (historical migration numbering
is independent). Releases 016/017 remain untouched. Installed-object absence must
still be confirmed through the manual PRE diagnostic; repository history alone
does not prove the connected deployment state.

- `public.fragrance_requests`: UUID ID, UUID submission key, SHA-256 payload digest,
  requested type, fragrance, brand, customer name, normalized email, optional
  WhatsApp, server timestamp, generated normalized fragrance/brand keys.
- PK, unique submission key, field/type/length/contact/control-character checks;
  time/type/demand indexes. No draft rows, statuses or product relationships.
- Owned by postgres; RLS enabled, FORCE disabled, no browser policies. All new
  table ACLs revoked for PUBLIC/anon/authenticated/service_role, then service_role
  receives SELECT/INSERT only. No browser access; no service UPDATE/DELETE/TRUNCATE.
- `submit_fragrance_request_018(uuid,jsonb)`: SECURITY INVOKER, empty search_path,
  auth.role service-role check, strict independent payload validation, atomic insert
  or immutable retry acknowledgement. Returns only ID and original timestamp.
- `fragrance_request_statistics_018()`: similarly guarded invoker; aggregate-only
  statistics from real completed rows. Grouping lowercases and collapses whitespace;
  brand is part of each fragrance identity. Editions/punctuation are not conflated.
- Both new functions explicitly revoke PUBLIC/anon/authenticated EXECUTE despite
  possible permissive function defaults, and grant it only to service_role.
- No existing objects, RLS, ACLs, helpers, audit tables or business rows are changed.

### Retry and concurrency semantics

The client keeps one random submission key and payload signature in memory for an
unchanged attempt. A synchronous busy lock prevents repeated clicks. A network or
uncertain response retains both fields and key; retry uses the same key. Concurrent
inserts contend on the unique key. A subsequent READ COMMITTED SELECT acknowledges
the winning committed identical payload; a different payload with that key fails
409 without changing records. No time-based or email-based deduplication silently
discards legitimate submissions. Editing after failure starts a different attempt;
Request Another Fragrance explicitly starts another submission. No automatic
retry, background job, email or browser persistence of personal information exists.
Reloading loses the in-memory form/key; cross-reload draft recovery is not promised.

## Suggestions

One read-only public catalogue inspection returned 73 eligible normal records;
none of the four initial inspirations is offered as a published Perfume or Attar.
Final initial choices for both formats:

1. Imagination — Louis Vuitton
2. Lost Cherry — Tom Ford
3. Sauvage Elixir — Dior
4. Libre — Yves Saint Laurent

The page rechecks the selected format against its existing live catalogue, using
exact normalized names and supported name/brand presentations; it does not confuse
Sauvage with Sauvage Elixir. A small bundled suggestion pool replaces offered
options. If that pool is eventually exhausted, only available suggestions display;
manual entry remains available. Failed/unloaded catalogue reads suppress suggestions
without blocking manual requests. No external catalogue/service or product record
is created or edited.

## Manual execution and recovery — Owner approval required

1. Review this migration independently. Provision no new credentials or services.
2. Run `docs/fragrance-requests-release018-pre.sql` manually in Supabase SQL Editor.
   It is a single REPEATABLE READ/READ ONLY transaction, returns one JSON cell and
   ends with ROLLBACK. Return/export that JSON without customer addresses.
3. Expected PRE: PostgreSQL 17.x, roles/auth.role available, table and both named
   functions absent, existing engagement permission present. An unexpected object
   is a STOP, not permission to overwrite or repair it. Check existing effective
   schema USAGE/auth.role execution and canonical Admin authorization separately
   if the reviewed baseline has changed. Take an approved protected pre-release
   schema recovery snapshot; do not back up private data unnecessarily.
4. After explicit migration approval, separately execute only
   `backend/supabase/release-migrations/018_fragrance_requests.sql` as postgres.
   No application code executes this migration automatically.
5. Run `docs/fragrance-requests-release018-post.sql` manually. Expected: owner/RLS,
   constraints/indexes/functions/ACLs as above, zero rows immediately after a new
   installation, no browser read/write/execute, service SELECT/INSERT/EXECUTE only.
   Review full function definitions, empty search paths and inherited privileges.
6. Owner-authorized isolated tests remain required: input validation, Origin/rate
   limits, anonymous Admin denial, permitted Admin reads, concurrent idempotency,
   changed-payload conflicts, rollback and simulated service errors. Do not create
   test requests in connected Supabase. Customer success must not be demonstrated
   with fabricated persistence. No acceptance PASS is claimed here.

Migration failure inside the transaction rolls back all new objects/grants. If a
successful installation is withdrawn before any submissions, removal of these
three new objects requires separately reviewed rollback SQL; no destructive rollback
is included or executed here. Once submissions exist, preserve/export them using
approved protected recovery procedures; do not drop or truncate the table. Roll
back application routing to the approved source checkpoint without reverting any
other release feature. Any deletion/retention operation needs separate approval.

## Corrected PostgreSQL 17 security diagnostics — 13 December 2026

Only the PRE/POST diagnostics and this documentation were changed for the independent
review findings. Migration 018 and application code were not changed. Migration
SHA-256 remains `29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.

Both scripts retain one REPEATABLE READ, READ ONLY transaction, one consolidated
JSON result and a final ROLLBACK. They read catalogs, permission definitions and
an aggregate request count only; no customer rows, credentials or role passwords
are returned. Role names and membership grantors are necessary authorization
identifiers, not customer identities. Do not add auth-user/profile exports.

### Evidence included

- All eight table privileges: SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES,
  TRIGGER and PostgreSQL 17 MAINTAIN, each with its effective WITH GRANT OPTION
  result for anon, authenticated and service_role.
- Every column's effective SELECT, INSERT, UPDATE and REFERENCES privileges and
  grant options for those roles. Table-level grants count toward effective column
  privileges; these positive results do not imply explicit column grants. Raw and
  expanded explicit column ACLs are reported separately, including empty ACLs.
- Raw and expanded table/function ACLs resolve grantee zero as PUBLIC and include
  grantors and grantability. Null object ACLs are expanded using PostgreSQL defaults
  rather than incorrectly treated as no privileges. Effective checks already include
  applicable PUBLIC and inherited grants; PUBLIC is not passed as a login-role OID.
- Each named RPC overload, exact definition, owner, security mode, configuration,
  effective EXECUTE and EXECUTE WITH GRANT OPTION. Unexpected overloads remain
  visible. Inspect the complete definition, including its auth.role guard.
- Required-role existence, security attributes, and relevant membership edges with
  PostgreSQL 17 inherit_option, set_option and admin_option. `rolinherit` is shown
  as an inheritance default, not proof of an individual membership's options.
- Browser-to-role MEMBER, USAGE and SET results from pg_has_role separately report
  membership reachability, privileges available without switching, and SET ROLE
  capability. Targets always include service_role/postgres when present, security-
  privileged roles, new-object owners/privilege holders and every browser-reachable
  intermediary, plus both endpoints of the relevant membership grants. This includes
  a role that can SET ROLE to a privileged target even if it does not inherit its
  privileges. Cycle-guarded recursive paths expose direct and transitive edges,
  with the inheritance/SET conjunction and individual ADMIN options on each path.
  Membership alone is not proof of SET capability. ADMIN options are reported per
  grant; they are not incorrectly treated as transitively inherited ADMIN authority.
- Table kind/ownership, RLS/FORCE RLS, columns/defaults, validated constraints,
  index definitions/validity/readiness, complete policies and all trigger definitions
  with enabled/internal flags. Constraint-owned internal triggers, if any, are not
  silently omitted.

The role scope includes privileged built-in roles and roles with superuser,
BYPASSRLS, CREATEROLE or CREATEDB authority, plus effective privileges on the new
objects. Membership edges touching relevant roles are included for review of
privileged intermediaries and potential ADMIN-option regrant paths. Role inventory
is diagnostic evidence, not permission to alter memberships or assume another role.

### Expected PRE

- PostgreSQL 17.x; current execution role postgres; reported transaction isolation
  repeatable read and readOnly on. This diagnostic isolation intentionally differs
  from the application's reviewed READ COMMITTED submission transaction.
- `table: null`, `functions: []`, `completedRequestCount: null`; all four required
  roles exist and both existing permission definitions are present. Object OIDs
  are discovered from catalogs; no missing relation/function is cast to regclass
  or regprocedure. The row-count query runs only for an existing table.
- service_role retains BYPASSRLS. Browser roles are not superusers, BYPASSRLS,
  CREATEROLE or CREATEDB roles. For distinct privileged targets, browser MEMBER,
  USAGE and SET results and membership paths must agree with the approved baseline;
  in particular no browser can inherit or SET ROLE to service_role or postgres.
  Self-role rows have sameRole true and may legitimately report MEMBER/USAGE/SET
  true; these do not constitute escalation.
- Previously reviewed schema USAGE, auth.role execution, default ACL compatibility
  and canonical Admin authorization remain prerequisites; these diagnostics do not
  replace the independently approved production baseline.

### Expected POST

- Exactly one ordinary table owned by postgres, RLS true, FORCE RLS false, zero
  policies and zero customer rows immediately after installation. Constraints and
  five indexes (PK, submission-key unique and three explicit indexes) match the
  approved migration and are valid/ready. No application triggers are expected.
- No PUBLIC table/column grants. Both browser roles have all eight effective table
  privileges false and all four effective column privileges false; all their grant
  options are false. Explicit column ACLs remain null/empty.
- service_role has effective table SELECT/INSERT only, without grant options;
  UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN are false. Effective column
  SELECT/INSERT are true through the table grants, UPDATE/REFERENCES and every
  column grant option are false. Generated columns still reject explicit value
  assignment despite an effective INSERT privilege predicate returning true.
- Exactly `submit_fragrance_request_018(uuid,jsonb)` and
  `fragrance_request_statistics_018()` exist, owned by postgres, SECURITY INVOKER,
  with empty search_path and the approved definitions. PUBLIC/browser EXECUTE is
  absent, service_role EXECUTE true and its EXECUTE grant option false. Owner rights
  are expected; additional non-owner object grants are not.
- Membership/role evidence remains consistent with PRE. There is no new direct or
  transitive privileged SET/inheritance path and no unexplained ADMIN-option grant
  that could enable a browser, or a role it can assume, to regrant privileged access.

### Mandatory stop conditions and verification boundary

STOP for unexpected PRE objects; missing required roles/permissions; unsupported
server version; unexpected execution role; unreadable/failed diagnostics; unexpected
POST signatures, definitions, owners, policies, triggers, columns or indexes; any
unexpected browser/PUBLIC privilege or grant option; service rights exceeding the
allowlist; role-switching exposure or unexplained membership/ADMIN regrant authority;
or unexplained changes from the approved security baseline. Do not repair, grant,
SET ROLE, invoke either RPC or rerun the migration as part of these diagnostics.
A nonzero initial POST count requires investigation, not deletion or automatic retry.

The corrected scripts received focused static review for PostgreSQL 17 catalog
columns, built-in privilege signatures, recursive membership traversal, nullable
ACL handling and absent-object behavior. No SQL or acceptance tests were executed.
Independent review and separately authorized manual PRE/POST execution remain
required. Privacy/retention decisions and isolated application/concurrency acceptance
remain public-release prerequisites; diagnostic preparation is not runtime acceptance
or production activation.

## Owner-approved privacy and retention decision — 13 December 2026

Approval is complete; the earlier purpose/retention question is resolved:

| Item | Approved rule |
| --- | --- |
| Classification | Customer fragrance inquiries and product demand research |
| Required customer information | Name and email |
| Optional customer information | WhatsApp number |
| Usage | Request evaluation and relevant customer communication; demand research |
| Marketing | No automatic marketing consent from submission |
| Access | Authorized Admin access only; technical maintenance only by separately authorized privileged operators |
| Retention | Two years from submission, subject to documented legitimate retention exceptions |
| Review | Manual and Owner-controlled |
| Deletion | No automatic deletion; no deletion UI/job is introduced |

`created_at` is the server-owned submission timestamp. The ordinary retention due
point is two calendar years from that submission, not two years after resolution.
Retries, later communication and demand ranking do not restart this clock. Existing
support-correspondence, order/payment and dispute retention provisions are preserved;
do not reclassify every inquiry as a transaction record to evade its retention rule.
Where a legitimate exception is required, retain only what is necessary and document
its specific basis, scope, Owner authorization and end condition/next review date.
Do not use an unspecified future research purpose as an indefinite retention hold.

### Secure manual review and deletion procedure — documentation only

1. **Owner schedules and owns reviews.** Before public rollout assign the authorized
   recovery/deletion operator and actual review dates in protected operational
   records. Reviews also handle legitimate privacy requests received through the
   published billing email/WhatsApp support channels. No new response deadline,
   automated notification, customer deletion endpoint or scheduled job is promised.
2. **Minimize access.** Use the protected Admin listing/details for inquiry handling.
   For retention inventory use separately authorized read-only database access to
   identify IDs, created_at and calculated due dates; the Admin UI has no retention
   filter/export workflow. Do not export the entire customer/contact list. Verify
   a requester's identity/authority proportionately through the original contact
   channel before disclosure or deletion; matching a supplied name/email or guessed
   UUID alone is not authority to disclose another customer's record. No operational
   email/WhatsApp messages are sent by this preparation task.
3. **Review each candidate and exception.** Record a due/no-hold decision or a
   specific documented legitimate hold (for example, an applicable legal obligation
   or unresolved dispute). Separate necessary transaction/dispute evidence from
   ordinary demand research. Record the hold's review/end condition and revisit it;
   do not automatically extend all inquiry fields. Owner-approved early deletion
   requests require the same assessment rather than a promise of unconditional
   deletion. Do not invent a new statutory retention period or claim compliance.
4. **Authorize execution separately.** Release 018 grants service_role SELECT and
   INSERT only; anon/authenticated/PUBLIC cannot access the table. There is no
   DELETE RPC or Admin mutation API. Existing application credentials therefore
   cannot execute this procedure's deletion step. The Owner must authorize a
   privileged database operator already entitled to perform the reviewed operation
   (for example the approved postgres operator). Never grant DELETE to service_role,
   browser roles or a new token, disable RLS/guards, expose credentials in a command
   or add a bypass endpoint. This document is not executable deletion authorization.
5. **Prepare a narrow reviewed transaction.** Independently review the exact IDs,
   expected row count and original timestamps, confirming retention/hold decisions
   against current state. Recheck dependencies and stop for unexpected references
   or triggers; never use CASCADE/TRUNCATE or modify unrelated tables. Pause affected
   submission processing only if needed under a separately approved operational
   window; keep release controls unchanged. Use a bounded, parameterized transaction
   that locks/rechecks the selected records, deletes only approved complete request
   rows, checks the affected count and rolls back on mismatch/error. Any query text,
   transaction and production access require separate approval; no SQL is supplied
   or executed here. Do not rewrite digests, names or timestamps as a substitute.
6. **Respect recovery limits before committing.** The verified Release 018 recovery
   archive is public-schema-only: it contains no request rows and cannot undo a
   row deletion. Do not claim that DPAPI encryption makes it a data backup. Confirm
   any provider backup/PITR capability and retention separately; neither availability
   nor selective restore has been established by this feature. Any temporary
   row-level recovery copy needs explicit necessity, protected access/encryption,
   an approved removal boundary and Owner approval. Do not make routine PII exports
   merely to retain deleted records indefinitely. If a required recovery safeguard
   cannot be established, stop for an Owner decision rather than implying recovery.
7. **Verify and record minimally.** After separately authorized execution, verify
   approved IDs are absent and unrelated records/controls are intact. Record the
   operator, authorization reference, time, count, request/case references and hold
   outcomes in restricted operational evidence without copying name/email/WhatsApp,
   payloads or digests into ordinary logs. The feature has no deletion-audit RPC;
   do not fabricate an audit entry or alter immutable audit history. Keep minimal
   case evidence under the applicable approved record category, not indefinitely
   by default. If the result is uncertain, reconcile read-only; do not blindly retry.
8. **Account for downstream copies.** Review authorized support correspondence,
   necessary exports and recovery copies under their applicable approved retention
   rule. Provider/older backups, if present, may retain historical copies; this
   procedure does not selectively erase them or promise immediate removal. Restrict
   access, record the limitation and follow approved backup expiry. Any restoration
   must reapply documented deletion/hold decisions before customer access resumes;
   it must not reset the original submission clock. Do not delete unrelated records
   or backups as an unreviewed shortcut.

Deleting a request removes its stored contact information, payload digest and
submission key with that row. Statistics are computed from remaining rows, so
counts will decrease; do not preserve PII to maintain historical counts. There is
no suppression registry: deletion does not prevent a future submission or an old
key being accepted again after its record has been removed. This is not marketing
consent, an unsubscribe system, or permission to add a new retention data store.

### Policy publication requirements and remaining release boundaries

The local approved Privacy draft and matching structured proposal now state these
rules. The existing static Privacy component and historical source/recovery copies
were intentionally not changed: editing local policy preparation must not silently
expose amended copy on the running site. No Sanity document was read or changed.
The previously saved Privacy draft was verified before this amendment; its content
must be reconciled through the existing authorized editorial workflow, not assumed
identical to the newly changed proposal.

During the separately authorized coordinated publication window: preserve the prior
approved snapshot, verify fixed `drafts.policy.privacy-policy` identity/native
revision, apply this approved amendment only, read back and compare against the
current local proposal, privately preview, and refresh fingerprints/release evidence.
Preserve all other approved policy content. Effective dates remain unassigned until
actual activation under the existing Asia/Karachi rule. Use the existing runbook
for publication/delivery controls; do not activate delivery, SEO, discovery or
ordering as part of privacy documentation. No additional content approval is needed
for these Owner-approved provisions, but editorial/publication execution remains
separately controlled.

There is no remaining unapproved fragrance-request privacy content decision.
Outstanding public-release work is coordinated privacy publication/delivery and
assignment of actual manual review dates/operator, not a new database feature or
permission change. Local application acceptance remains PASS: 10 tests passed,
0 failed, 0 skipped plus 3 smoke checks; prior build/typecheck evidence is unchanged.
No deletion, database mutation, permissions change, production access, publication,
service restart, commit, push or deployment occurred during this documentation task.

## Changed existing files — essential integration only

- `backend/server/index.js`: mount dedicated public/Admin routers before shared body
  sanitization, retaining original request validation and security middleware.
- `frontend/src/App.tsx`: lazy customer route.
- `frontend/src/pages/HomePage.tsx`: promotion immediately below original Finder.
- `frontend/src/components/layout/Navbar.tsx`: desktop/mobile Shop links only.
- `frontend/src/admin/AdminRoutes.tsx`, `adminConfig.ts`: separate read-only module
  and existing engagement permission; no other Admin module is redesigned.
- `shared/metadataPolicy.js`: accurate new-route title while retaining noindex and
  keeping the six managed static SEO identities unchanged.
- `PROJECT_CONTEXT.md`: concise implementation and migration-approval checkpoint.

New implementation files are the dedicated schema/router/service, combined public
submission/Admin API client, promotion/icon, customer page/scoped CSS and Admin
page/scoped CSS. This document and PRE/POST diagnostics describe the release gate.

No tests, audits, browser matrices or production builds were run. No migration was
executed, and no records/configuration/dependencies/permissions were changed live.
Feature is **prepared, not accepted or activated**. Missing database objects return
sanitized unavailable responses; customer fields remain available for retry.

## Exact local file inventory

- `PROJECT_CONTEXT.md`
- `backend/server/index.js`
- `frontend/src/App.tsx`
- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/adminConfig.ts`
- `frontend/src/components/layout/Navbar.tsx`
- `frontend/src/pages/HomePage.tsx`
- `shared/metadataPolicy.js`
- `backend/server/routes/fragranceRequestsV1.js`
- `backend/server/schemas/fragranceRequests.js`
- `backend/server/services/fragranceRequestsService.js`
- `backend/supabase/release-migrations/018_fragrance_requests.sql`
- `docs/FRAGRANCE_REQUESTS_RELEASE018.md`
- `docs/fragrance-requests-release018-post.sql`
- `docs/fragrance-requests-release018-pre.sql`
- `frontend/src/admin/AdminFragranceRequests.css`
- `frontend/src/admin/AdminFragranceRequestsPage.tsx`
- `frontend/src/components/home/FragranceRequestPromo.tsx`
- `frontend/src/pages/RequestFragrancePage.css`
- `frontend/src/pages/RequestFragrancePage.tsx`
- `frontend/src/services/fragranceRequestsApi.ts`

Prepared migration SHA-256: `29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.
