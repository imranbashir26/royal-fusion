# Pre-launch deployment readiness — 7 December 2026

## Run-20 follow-up checkpoint

The 12 CI/backend corrections were committed/pushed as
`feea368773da9d75174cbc184fa0c997a66fd8cb`. Mandatory run 20 passed inventory/code
evidence preflight but failed at existing category and Bulk Sales fixtures.

- The category success fixture used protected `gift-sets`, so the existing
  `CORE_CATEGORY_PROTECTED` guard correctly returned 409. Its successful rename
  case now uses a non-core identity and retains the 200/product-sync/audit checks.
  A separate case reproduces the protected edit and verifies 409, its precise
  code and unchanged category/product/audit state. Stale hard-delete/implicit-archive
  expectations in the same affected file now assert the already approved
  `CATEGORY_DELETION_UNAVAILABLE` contract and exact state preservation. No revision,
  orchestration or application defect caused that 409; no safeguard was changed.
- The Bulk Sales transport mock omitted the `AdminAuthError` export required by
  the real pack client. Its fixture now supplies the existing error shape and a
  valid pack-detail response. It verifies caller abort propagation through the
  client's timeout signal rather than incorrectly requiring signal-object identity.
  Serialization, correlation, revisions and controller assertions remain intact.
- Affected local results: **6 category checks and 67 Bulk Sales checks passed**,
  zero failures/skips. No completed acceptance suite or migration was rerun.
- Previously approved `frontend/vercel.json` changes and the four related release/
  routing/policy documentation updates are included in this follow-up. Only workspace
  isolation, relative API builds, exact held discovery rewrites, no-store and pre-launch
  noindex protections are added. No public discovery hold or SEO record is activated.
- Belmo's planned settings are Owner-reviewed but remain unsaved. The actual next
  mandatory GitHub run must pass before merge readiness can be reported. Source
  preparation and earlier local evidence below are historical; claims that changes
  are still uncommitted apply to their original preparation stage only.

Both intentional Git exclusions, all installed SQL and release controls remain
unchanged. No hosting, policy, commerce or credential change is performed.

**NO-GO for deployment of the unchanged pushed commit.** This is local release
preparation, not a deployment or a new functional acceptance. No changes from this
task have been committed or pushed. The reviewed source is
`codex/prelaunch-release-20261207` at
`83dbcb8f64ead2370f320a199097a90e054cd7ef`.

## CI inventory correction

The committed frontend has **74** direct `tests/*.test.mjs` files. Its parent has
48. The default package script still selects 24 distinct files; the workflow must
run the remaining **50**, including **31** browser files, sequentially. The local
workflow changes only the three obsolete counts (48/24/16 to 74/50/31). It retains
unknown/missing/duplicate detection and fatal child-error, signal and exit handling.
No test, assertion, skip policy or test command is removed.

The 26 additions are substantive committed tests for the completed modules:

```text
adminBlogsBrowser.test.mjs          adminFragranceFinderBrowser.test.mjs
adminPromotionsBrowser.test.mjs     adminReportsBrowser.test.mjs
adminReportsContract.test.mjs       adminReviewsBrowser.test.mjs
adminSettingsBrowser.test.mjs       adminTesterMinimumBrowser.test.mjs
adminTesterPackMediaBrowser.test.mjs fiveImageCollection.test.mjs
fragranceCopy.test.mjs              fragranceCopyBrowser.test.mjs
guestOrderClaims.test.mjs           guestOrderClaimsBrowser.test.mjs
metadataFoundations.test.mjs        metadataFoundationsBrowser.test.mjs
policyDeliveryPresentation.test.mjs policyPagesBrowser.test.mjs
promotions.test.mjs                 relatedProducts.test.mjs
seoAdapter.test.mjs                 shippingDisplay.test.mjs
storefrontPass3Browser.test.mjs      structuredData.test.mjs
structuredDataBlogBrowser.test.mjs  testimonialsBrowser.test.mjs
```

An isolated harness executes the actual workflow gate with committed filenames and
package script, mocking only child execution. All 50 additional files are selected
exactly once, and their union with the 24 defaults is all 74 files. Missing/extra
files, duplicate/unknown defaults, browser-count drift and child failures remain
fatal. This verifies discovery, **not execution of those 74 tests**.

### Backend CI reconciliation — completed locally, 7 December

The pushed commit selected **56 / 76** backend files. The following previously
missing 20 files are now explicitly assigned; no test file is excluded:

```text
admin-blogs-v1.test.js              confirmation017-native.test.js
final-security-acceptance.test.js   guest-claim-application-native.test.js
guest-claim-application.test.js     guest-claims016-line-endings-native.test.js
guest-claims016-native.test.js      policies-v1.test.js
policy-publication-preparation.test.js product-media-limits.test.js
product-media-migration.test.js     product-media-v2.test.js
promotions-v1.test.js               sanity-editorial-read.test.js
seo-adapter.test.js                seo015-disposable.test.js
settings014-disposable.test.js     site-discovery.test.js
testimonials-v1.test.js             video-security.test.js
```

| Selection | Files | Fixture/execution contract |
| --- | ---: | --- |
| Unit/embedded | 50 | Existing unit fixtures; the 13 missing unit files are included. |
| Owned native groups | 24 | Existing marker-checked loopback PG17 runner; five added groups cover 016, its line-ending regression, 017, claim application and candidate media contracts. |
| Dedicated native groups | 2 | Existing Release 014/015 runners create their own correctly named/marked clusters and inject required inputs; never run these as skipped unit files. |
| Total | **76** | Exact inventory equality and uniqueness remain mandatory. |

The new CI preflight validates the complete inventory and portable code evidence
before browser/PG setup. Full/native execution includes both dedicated groups and
requires their successful child exit plus complete TAP totals with zero skipped,
cancelled or failed checks. The wrappers now explicitly emit TAP and use private
Unix sockets on Linux, avoiding reliance on access to `/var/run/postgresql`.
The media test reuses the existing owned runner and a minimal disposable fixture
of its existing product/media contract; its assertions are unchanged. All native
cluster and marker checks remain enforced. No production migration is executed.

The private Release 016 PRE export is **not** needed in CI. A code-only fixture
contains exactly the five already reviewed function definitions/body hashes and
the archived original migration text. Its loader retains a fixed normalized-file
SHA-256, all five body-hash checks and the unchanged archived-migration hash. The
original protected-export path, full export hash and evidence checks remain
available for forensic reproduction; an invalid supplied export never falls back.
No customer rows, administrator identities, table inventories, ACL dumps, tokens
or backup files enter the repository or CI secrets.

Code-only fixture SHA-256 (LF-normalized file):
`b873f1a15d9b0fbd915c372798d4cbe14c4e95502f606ae9ffd4cf324afd5b82`.
The archived **test-only** original migration remains
`c793bfc7f6d5913bc681d3220fc8c2de882b5aacaaf77b0f94e7e6717ba0ee12`;
it is not the installed migration and must never be used for deployment. Installed
Release 016 remains byte-identical at `696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5`.
Read-only comparison with the protected source proves every input consumed by
the existing reproduction/POST-hash assertions is identical. Thus previous native
acceptance evidence is reused without rerunning migration/checkout suites.

Nine directly affected orchestration/packaging checks passed (zero failures/skips).
The actual list/preflight reports all 76 files and validates the portable fixture.
This is **not** a claim that the full GitHub job has run: required CI must still
pass on the next separately authorized commit/push. No CI skip or exemption was
introduced. Both legitimate local Git exclusions remain unchanged; the committed
checkout test remains in normal frontend discovery.

## Committed routing and artifact boundaries

Checks use a `git archive` of the exact SHA, with fresh isolated installs outside
the repository. They do not use the intentionally modified checkout test, local
environment files, local dependencies or local build outputs.

### Vercel

The commit **still contains** the root `vercel.json` catch-all to `/index.html`.
Its intentional local deletion remains unstaged and absent locally. It must not
be restored or assumed deleted in a deployment. The last dashboard evidence
(`SEO_SSR_READINESS.md`, 6 December) confirms project root **frontend**, Vite,
outside-root build files enabled, output `dist`, Node 24, production branch main.
The frontend configuration is the relevant file only with that project-root setup.
Do not deploy this monorepo as a root Vite project.

The committed frontend configuration preserves API and blog-sitemap upstream
rewrites, but lacks exact sitemap/robots routes and explicit installation isolation.
Local `frontend/vercel.json` preparation now specifies:

- Root-lockfile installation of **only the frontend workspace**, root workspace
  excluded, build dependencies included and lifecycle scripts disabled.
- `VITE_API_URL=/api npm run build`, output `dist`, preserving the existing API
  origin and SPA document fallback.
- Exact `/sitemap.xml` and `/robots.txt` rewrites before the SPA fallback. Both
  backend publication holds remain false: these must forward held 404s, not SPA
  HTML or published discovery content.
- Private/no-store API caching directives and explicit discovery no-store/rewrite
  cache opt-out. Existing blog-sitemap rewrite/cache opt-out is retained.
- A pre-launch `X-Robots-Tag: noindex, nofollow` header, without blocking rendering
  resources. Its removal belongs to the separately controlled SEO publication;
  saved SEO records remain inactive and discovery holds remain disabled.

These are local configuration changes, not effective edge routing. At the future
preview gate verify real assets, direct SPA routes, API 401/200 propagation,
GET/HEAD held discovery 404/no-store, and response-header/cache propagation. Retain
the previous Ready deployment identity and available rollback action before any
production promotion. No dashboard setting, domain or deployment is changed here.

### Belmo

Last Owner-verified settings: service root **backend**, build
`echo "No build step required"`, start `npm start`, main, auto-deploy disabled.
The repository-root `nixpacks.toml` instead requires **repository root /**, the
root lockfile/workspace manifests and `shared/`, with its own install/build/start
phases. Backend code imports `shared` outside `backend`. A backend-only artifact
cannot satisfy that contract. Existing dashboard commands may override the plan.

The local packaging decision is **repository-root Nixpacks**, preserving the existing
root lockfile, isolated backend installation and shared contracts. There is no new
backend-only lockfile, duplicate shared directory, root start-script workaround or
alternative deployment architecture. No hosting setting has been changed.

**Exact Owner approval/actions for the existing Belmo service:**

| Existing setting | Required value in the controlled setup window |
| --- | --- |
| Root Directory (currently `backend`) | `/` — repository root. |
| Build Command (currently `echo "No build step required"`) | Clear/unset the override so the repository-root `nixpacks.toml` build phase is honored. |
| Start Command (currently `npm start`) | `npm run start --workspace @royal-fusion/backend` — exactly the plan's start command. Root `npm start` does not exist. |
| Install command override, **if present** | Clear/unset; use the isolated install command in the root Nixpacks plan. Do not replace it with an all-workspace install. |
| Auto-deploy | Keep disabled. Do not deploy/merge main as part of changing these settings. |

Keep the existing platform-provided PORT and `/api/health` health check. Review any
conflicting `NIXPACKS_*` override without exposing credentials; this task does not
claim one exists or authorize unrelated environment changes. Require the build log
to show that the root plan is actually honored, supported Node 22.20+ in 22.x and
the backend-only install/start commands. If clearing a field is unsupported or the
provider ignores the plan, stop and return that evidence rather than guessing at
its build context. Production-secret scope and a recoverable previous artifact
remain deployment checks; Starter rollback capability is unverified.

An AST-based check of the archived committed runtime traversed **125 modules** and
found five required shared modules: metadataPolicy, policyPages, seoDiscoveryRelease,
seoSettings and storeSettings. All are present in the root artifact; a backend-only
context omits them. Comment-only TypeScript imports are not runtime dependencies.
The previous isolated production install/artifact evidence is reused; no dependency
audit, upgrade, reinstall or application acceptance suite was repeated.

Local Nixpacks corrections align its Node 22 guard with the declared **22.20+**
minimum and disable install lifecycle scripts/audit/fund activity. Its production
install selects only `@royal-fusion/backend`, excludes the root workspace and omits
development dependencies. No frontend build, Studio command or migration runs in
this plan. Existing `.dockerignore` excludes environment files, credentials, local
dependencies/build outputs, temporary data and uploads. Verify those exclusions in
the provider's actual artifact; source rules alone do not attest its build context.

### Actual isolated packaging results

- Backend `npm ci`: exit 0; 141 packages added (140 inspected dependency packages
  plus workspace link). Every direct runtime dependency and committed shared source
  is available. No Studio/CLI package or exact accepted vulnerable package version
  from the existing reviewed audit is installed.
- Frontend selected-workspace `npm ci`: exit 0; 135 added (134 inspected dependency
  packages plus workspace link). All direct build/runtime dependencies are present;
  no Studio/CLI or accepted vulnerable version is installed.
- The isolated committed frontend, with only process-local `VITE_API_URL=/api`,
  passes `tsc -b && vite build`: 2,737 modules, exit 0. Existing >500 kB chunk warnings
  remain non-blocking; no performance refactoring is undertaken.
- Builds/installs have no private `.env` files and use the unchanged committed
  lockfile with lifecycle scripts disabled. The build is a packaging check, not a
  repeat of security/dependency/checkout acceptance. No fresh dependency audit runs.
- Local execution uses Node 24.19.0 on Windows; it does not certify Belmo's actual
  Linux/Node 22 artifact or Vercel's deployed output.

## Production configuration gates — verify, do not copy development overrides

Before deployment verify server-only values through the protected hosting interface:
`NODE_ENV=production`, Supabase customer/Admin providers, approved exact
`CLIENT_ORIGIN` with `https://royalfusion.vercel.app` first, HTTPS callback,
secure cookies, verified trusted proxy boundary, development loopback disabled,
and configured Admin MFA. Keep credentials server-side; only intentionally public
`VITE_` values may enter the frontend build. Wildcard or arbitrary preview origins
are not an acceptable workaround for Origin checks. Review a specific preview
origin only through the existing authorization/configuration procedure if needed.

Keep `ENABLE_GUEST_ORDER_LINKING=false` and
`ORDER_CONFIRMATION_WORKER_ENABLED=false`; Resend, encryption keys and sender
provisioning are deferred. Keep media V2/sale scheduling disabled, ordering
restricted, discovery publication false and all six SEO records inactive. Blogs
must use the existing approved public-content configuration/canonical origin, with
no server token exposed. Local Studio remains loopback-only and is not a production
artifact. Do not copy the development MFA/cookie/proxy/guest-linking overrides to
production. Current hosting environment values have not been freshly attested in
this task and are a release verification gate, not claimed as already correct.

## Coordinated policy window — execution prepared, not performed

Content approval is complete; **no additional Owner content review is required**.
Follow `policy-content-review/revised/ACTIVATION-RUNBOOK.md`. All six tracked cutover
source fingerprints match the exact committed bytes and all four approved wording
anchors occur once. The seventh source, `backend/server/data/db.json`, is private,
ignored and absent from the commit: verify its protected recovery evidence at the
window; never add it to deployment/Git. Preserve its historical records.

1. Resolve CI/hosting/configuration gates and identify matching backend/frontend
   cutover artifacts, operator and recovery target. Retain approved policy snapshots
   and native revisions outside Git. Re-read the same four fixed draft identities;
   stop on unexpected content/revisions. No new content approval is requested.
2. At the actual public window assign one actual PKT activation date D to the four
   existing drafts. Validate dated private previews and compare the already approved
   Portable Text, title and route. Preserve dated snapshots/revisions. If the window
   changes calendar day, reconcile D before activation; do not backdate.
3. Publish the four fixed native identities through the existing authorized Sanity
   Administrator. Read back each exact published body/date/revision. Resolve an
   uncertain result by reading the same ID, never duplicate/recreate. Publishing to
   the public dataset exposes those documents independently of the application hold.
4. Require all four valid published documents before website delivery. Prepare the
   coordinated source change: shared public delivery true, approved FAQ minimum 98%
   for perfumes/attars, inclusive after-discount PKR 5,000 shipping SEO excluding
   delivery, returns SEO minimum 98%, neutral product returns card and suppression
   of obsolete seven-day legacy projections in backend and frontend. Preserve
   historical records. These source changes are **not applied in this task**.
5. Deploy/load the matched backend first, verify all four public policy reads, then
   promote the matched frontend. The committed CMS-aware sitemap adapter is already
   prepared; keep sitemap/robots holds false. Verify four canonical policy routes,
   aliases `/terms`, `/terms-of-service`, `/return-policy`, Footer/registration/
   checkout links, dated CMS bodies, approved wording, Owner source indicators and
   anonymous preview denial on the actual public deployment. Do not submit checkout.
6. Record serving SHAs/artifacts, native revisions and activation time. Before
   cutover, failed publication leaves website delivery static. After cutover, recover
   the approved CMS snapshots through native history/Studio; do not roll back to an
   obsolete static bundle or silently disable delivery. Follow runbook G for outages
   and uncertain writes. No new emergency fallback is introduced.

Ordering, confirmation dispatch, SEO activation and discovery publication are
independent holds and remain disabled through this policy window.

## Verification evidence and disposition

**21 focused configuration/discovery/packaging/cutover checks passed**, plus the
isolated frontend packaging build and artifact inspection (76 files, 5,880,532
bytes; no source maps, environment files, CLI tooling or API implementation). The first harness run tried runtime resolution
of a type-only `@types/node` package; that assertion was corrected to check installed
package identity. There was no installation or application failure. No functional,
checkout, migration or security acceptance suite was repeated.

Evidence outside Git:
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/deploy-readiness-20261207/`:
committed archive, baseline, harness, focused results, installed package inventories,
backend inventory blocker, packaging build result, artifact manifest, final integrity
report and isolated package/build contexts. Scoped diff/text validation passed. No credentials or
recovery backup contents are included in this report.

### Blocker-resolution follow-up evidence

`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/ci-deployment-unblock-20261207/`
holds the preservation baseline, code-only fixture provenance/equivalence evidence,
committed-tree module-closure result and focused orchestration results. No private
PRE export is copied there or added to Git. Syntax and scoped diff checks also pass.
The actual migration suites are not run in this task, in accordance with its scope.

Changed files for this follow-up (earlier Vercel/frontend work is preserved):

- `.github/workflows/backend-verification.yml` — explicit early backend preflight.
- `backend/server/scripts/backend-test-selection.mjs` — exhaustive three-part inventory.
- `backend/server/scripts/test-backend.mjs` — dedicated runners, strict totals and evidence preflight.
- `backend/server/scripts/test-settings014-disposable.mjs` and
  `test-seo015-disposable.mjs` — explicit TAP/private Linux sockets.
- `backend/server/tests/test-orchestration.test.js` — updated count and focused gate tests.
- `backend/server/tests/product-media-migration.test.js` and
  `support/mediaMigrationDatabase.js` — existing assertions with owned fixture wiring.
- `backend/server/tests/support/guestClaim016ProductionEvidence.js` and
  `fixtures/guest-claims016-code.json` — portable, hash-pinned code-only evidence.
- `nixpacks.toml` — clarifies the exact dashboard start-command requirement.
- This readiness document — resolution, evidence and exact Owner hosting actions.

**Verdict: local CI discovery/fixture and packaging preparation complete; NO-GO
for deployment until the Owner-approved Belmo setting changes and actual hosting
verification are completed and the next authorized revision passes required CI.**
The changes remain uncommitted/unpushed. Existing production-configuration and
edge-routing checks remain release gates. Policies are not published and no policy,
SEO, discovery, ordering, confirmation, media or domain hold is activated. No SSR,
optional enhancement or further content approval is required. Preserve both
intentional Git exclusions.

## Consolidated mandatory CI correction checkpoint — 7 December 2026

This follow-up supersedes the earlier CI-pending notes when its exact pushed
revision has passed both mandatory GitHub jobs. It does not authorize deployment.

### Corrected causes

- The Collections creation fixture lacked the published product/media ownership
  evidence required by the existing banner-reference validator. It now supplies
  matching saved references. Negative cases still reject missing identity,
  unknown media and withdrawn products without changing records or audits.
- Phase 1 and other older browser fixtures still targeted page editors, legacy
  buttons, raw source fields and obsolete Integration Pending screens. They now
  exercise the completed modal/tab interfaces and current read contracts while
  retaining mutation, CSRF, revision, validation and data-preservation assertions.
- Policy cutover checks confused private recovery data with portable CI inputs.
  The original private-data fingerprint remains a mandatory recovery prerequisite;
  CI uses synthetic projection records and never packages the ignored database.
  Tracked text fingerprints are checked with canonical LF line endings.
- Native evidence comparisons normalize LF/CRLF consistently with the approved
  source hashes. No migration or predecessor fingerprint is changed.
- The exhaustive backend inventory remains 76 files (50 embedded/unit, 24 native,
  two dedicated). Unit files now have independent bounded child processes, and
  the large native acceptance selection is split into bounded groups. Every file
  remains mandatory, strict TAP completeness/zero-skip checks remain, and failure
  stops the runner. The existing manual acceptance alias is preserved.
- Windows-only native waits account for measured NTFS checkpoint/fixture costs:
  a 32.207-second restart checkpoint and the scheduled-sale matrix reaching its
  final scenario at the former parent deadline. Linux CI deadlines and individual
  business assertions are unchanged.
- Two genuine frontend defects found by retained assertions are corrected:
  browser Back from an FAQ anchor restores the original unanchored page position;
  coupon 5xx errors display a safe generic message even if an upstream response
  contains internal details. Specific authorization, revision and validation
  feedback remains. The hostile error fixture is retained.

### Verification and release protection

The complete required inventory is being executed from a clean committed-tree
archive with the explicit corrections overlaid, locked dependencies, no private
environment files and the committed version of the intentionally excluded checkout
test. Raw logs and preservation evidence are outside Git under
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/ci-consolidated-20261207/`.
Frontend acceptance: **717/717 checks passed**, across 24 default and 50 additional
files, with zero skips/cancellations. This includes the final hostile-error fixture.
Lint, TypeScript and the production frontend build passed; the existing lint and
large-chunk warnings remain non-blocking. Four Windows browser files initially
failed at browser launch/navigation and passed their complete focused reruns without
longer timeouts. The blog HTML harness now honors the existing local browser-channel
override; GitHub still uses its installed, pinned Chromium. No automatic CI retry or
test exclusion was added.

The final complete backend runner passed **2,142/2,142 checks** across all 76
files and 19 bounded groups, including both dedicated disposable writers. There
were zero failures, skips or cancellations and `productionAccess` remained false.
All owned native clusters stopped. The full local mandatory inventory is therefore
**PASS: 2,859 checks**, with no connected writes, live provider calls or service
restarts. Scoped diff validation passed.

**Local verdict: ready to commit and push these CI corrections for mandatory
GitHub verification.** Both `backend-required` and `frontend-verification` must
pass for the exact pushed commit before declaring merge readiness. No GitHub job
is bypassed, waived or inferred from the local result. Production deployment is
still gated by the previously documented coordinated hosting/configuration and
policy cutover steps.

Both intentional working-tree exclusions remain outside the commit. There are no
dependency, migration, hosting, environment or release-control changes. The Owner's
reviewed Belmo settings remain unsaved until the coordinated deployment window.
Policy publication, delivery cutover and actual edge/backend artifact verification
remain separate deployment actions; no additional policy content approval is needed.

### Linux CI PostgreSQL patch follow-up

Commit `6427afe` completed the full local inventory above. GitHub run #22 passed
all 50 backend unit files but its first native scenario rejected the PGDG-provided
PostgreSQL **17.12** because two historical fixtures hardcoded **17.11**. This was
an outdated fixture patch expectation, not a failed schema/security assertion.

The two fixtures now require the connected server's exact major/patch to match
the owned runner's binary attestation, and still require PostgreSQL 17. Unit
fixtures accept matching 17.11/17.12 and reject mismatches, unsupported majors and
unverified binaries. All predecessor/postdecessor fingerprints, permission,
ownership, transaction and containment assertions remain unchanged. The workflow
continues installing supported PostgreSQL 17 from PGDG; no dependency or package
pin is changed to conceal the failure.

Focused local follow-up: **126/126 checks passed** (20 orchestration/version, 84
release-security, 22 platform-chain), zero skips/cancellations. An initial repeat
of the unchanged Windows lifecycle fixture missed its child-readiness deadline;
the complete 20-check rerun passed with the same deadlines. The actual local
database is 17.11; 17.12 matching/rejection is covered with isolated version
fixtures and must also pass on GitHub's actual 17.12 runtime. The unaffected
complete local acceptance evidence is retained without another full rerun.

GitHub run #22's complete `frontend-verification` job passed in 20m 37s, including
all 74 files, lint, TypeScript and build. No further frontend correction is needed.

The exact follow-up commit must pass both mandatory GitHub jobs before merge
readiness. No release control, application logic, migration, dependency, hosting
setting or intentional exclusion changes in this follow-up.
