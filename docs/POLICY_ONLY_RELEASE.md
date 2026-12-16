# Policy-only release artifact — 13 December 2026

Status: **POLICY-ONLY RELEASE READY FOR REVIEW**; verification results are recorded below. No commit,
push, publication, service restart, hosting edit or deployment is authorized by
this artifact. It is not a production activation certificate.

## Provenance and isolation

- Artifact: `C:/Users/DCS/.codex/worktrees/policy-only-release-20261213/royal-fusion`.
- Review branch: `codex/policy-only-release-20261213`; base HEAD remains
  `481c48647dfa39bedec7892f49bbba740fcc2898`, with the explicit uncommitted delta below.
- Vercel project `royal-fusion/royal_fusion` Production Deployment source:
  `481c48647dfa39bedec7892f49bbba740fcc2898` (read-only dashboard evidence).
- Belmo Running service `342c3dd9-51e0-49fd-ac4f-782752ddce6d`:
  `b4cb10850a15cb78e17bce4602861813f3abbbc0` (read-only dashboard evidence;
  auto-deploy Disabled).
- Between these deployed commits, `backend`, dependency manifests/lockfile,
  `nixpacks.toml` and `frontend/vercel.json` are byte-identical in Git. The only
  shared runtime difference adds `/fragrance-finder` metadata. It is retained.
- Main remains `52a630c44973156f5ac8b01e129a836c36cab631`, with its intentional
  unstaged root `vercel.json` deletion. No checkout-test changes are carried over.
  The review worktree retains the baseline tracked root configuration; deployment
  must use the existing **frontend project root**, not that legacy root file.
- Installed dependency directories are local junctions to the existing checkout,
  ignored by Git. No packages are installed, updated or included in release sources.
  No environment files, protected recovery files, local database or tokens are copied.

## Exact source delta (23 files)

- `backend/server/routes/public.js`
- `backend/server/tests/policies-v1.test.js`
- `backend/server/tests/policy-publication-preparation.test.js`
- `backend/server/tests/public-settings-contract.test.js`
- `backend/server/tests/site-discovery.test.js`
- `backend/server/utils/publicStorefrontSettings.js`
- `docs/POLICY_ONLY_RELEASE.md`
- `docs/policy-content-review/revised/ACTIVATION-RUNBOOK.md`
- `docs/policy-content-review/revised/README.md`
- `docs/policy-content-review/revised/coordinated-content-corrections.proposed.json`
- `docs/policy-content-review/revised/privacy-policy.md`
- `docs/policy-content-review/revised/sanity-content.proposed.json`
- `frontend/src/data/faqs.ts`
- `frontend/src/pages/ProductDetailsPage.tsx`
- `frontend/src/services/publicSettingsMapper.ts`
- `frontend/tests/legalPoliciesBrowser.test.mjs`
- `frontend/tests/legalPoliciesIntegration.test.mjs`
- `frontend/tests/metadataFoundations.test.mjs`
- `frontend/tests/policyPagesBrowser.test.mjs`
- `frontend/tests/support/policyAcceptanceFixtures.mjs`
- `sanity/tests/policy.test.mjs`
- `shared/metadataPolicy.js`
- `shared/policyPages.js`

The seven application-file changes only enable the prepared public policy reader
and apply the approved coordinated copy/projection retirement. Existing static
policy body components are retained unchanged, but the enabled delivery branch
never substitutes them for missing, invalid, withdrawn or unavailable CMS content.
Historical legacy records are preserved; only obsolete public projections are
suppressed. This does not change directly readable historical database rows.

The amended Privacy source and proposal match main exactly. The two existing
preparation documents carry that source history and add this release checkpoint.
The correction proposal retains original preparation hashes and records normalized
LF hashes of the actual cutover sources. Test changes explicitly distinguish held
static fixtures from enabled CMS fixtures and update the directly affected metadata,
FAQ and public-settings expectations; no authorization assertions are removed.

Request a Fragrance application files, public/Admin routes, API mounts, navigation,
metadata route and homepage promotion are absent. Releases 018 and its diagnostics
are not part of this policy-only tree. The original main migration remains intact.
No SEO save/activation, sitemap/robots publication, ordering, dispatch, media V2,
commerce calculation, schema or security control is changed.

## Focused verification

**43 distinct focused checks passed** across the final passing runs:

| Verification | Actual result |
|---|---|
| Backend `policies-v1.test.js` + `policy-publication-preparation.test.js` | 14/14; fixed identities, full approved bodies, published-only delivery, dated private preview, Owner-only authorization, customer/staff/anonymous denial, no-store and sanitized provider errors. |
| Backend `site-discovery.test.js` | 15/15 final results; complete CMS/static source handling, canonical validation, provider failures, publication holds, XML/GET/HEAD, withdrawal and concurrency behavior. The three affected HTTP cases passed on their final targeted rerun. |
| Frontend `policyPagesBrowser.test.mjs` + `policyDeliveryPresentation.test.mjs` | 9/9 using installed Edge/Chromium and loopback fixtures; 7 browser checks plus 2 presentation checks. Actual enabled source is used for the coordinated cutover, with fixture data replacing provider responses, not rewriting application modules. Held-release checks explicitly select static delivery in intercepted test modules. |
| Studio `sanity/tests/policy.test.mjs` | 1/1; native fixed-identity workflow and destructive-action restrictions retained. |
| Settings/metadata/FAQ targeted regressions | 3/3; retired legacy copy omitted, unrelated configured values/privacy retained, corrected policy metadata and FAQ assertions. |
| Retained static mobile policy fixture | 1/1 at 390x844; no horizontal overflow. This is explicitly a held-release fixture, not a broad CMS responsive certification. |
| `VITE_API_URL=/api npm run build --workspace frontend` | PASS: TypeScript `tsc -b` and Vite production build, 2,745 modules. Existing >500 kB chunk-size warning only; no failed build. |
| Changed backend module syntax; scoped `git diff --check` | PASS. |
| Isolation and provenance checks | PASS: no feature mounts/navigation/promo, unchanged main/index/exclusions/packaging, exact committed Privacy proposal (36 blocks, no dates), no copied `.env`, unchanged original Release 018 checksum. |

Initial cutover test runs exposed held-release fixture assumptions and missing
fixture canonical URLs, not a production implementation defect. Tests were made
explicit about the intended source and complete DTOs, without weakening public
validation or authorization. The final counts above count each check once, not
retries. No full acceptance suite was repeated.


Only synthetic dated native documents and loopback fixture services are used.
No connected Sanity/Supabase request, mutation, account, order or email is generated
by these checks. Existing application listeners are neither restarted nor replaced.
A successful local build is a review artifact, not a production-configured Vercel
deployment: the actual build must retain the existing authorized public environment.

## Controlled publication and deployment sequence

1. Obtain explicit authorization for committing/pushing this reviewed delta and for
   the actual coordinated release window. No further content review is required.
   Keep automatic production promotion and Belmo auto-deploy disabled. Do not push
   the Request a Fragrance main tree as the policy-only release.
2. Preserve fresh protected snapshots of all four native draft/published identities,
   revisions, complete bodies and the accidentally published Privacy history. Stop
   on unexpected drift. Preserve the exact currently serving deployment identifiers.
3. In the existing authorized Administrator Studio workflow, assign actual activation
   dates in Asia/Karachi to the approved drafts. Use native revision/conflict checks;
   never overwrite an unexpected revision. Dated Privacy must retain all 36 approved
   blocks. Verify every dated draft via private Owner preview and readback, including
   formatting/links/routes, then record protected approved snapshots and fingerprints.
4. Publish the four fixed documents natively during the authorized window. Published
   Privacy may need its corrected draft published; do not erase its earlier history.
   Verify exact published revisions, dates and bodies, and exclusion of draft/private
   markers. Partial publication is not permission to deploy the frontend cutover.
5. Build/deploy **this policy-only source** to a preview/staging destination without
   promotion. Retain existing Vercel frontend root, API rewrites, public environment,
   Belmo repository-root/backend workspace packaging and supported Node runtime.
   Do not change hosting settings as part of artifact preparation. Obtain separate
   deployment authorization and use the existing controlled deployment procedure.
6. Deploy the policy-enabled backend first. Verify health and four public policy
   responses, canonical identities, no-store, sanitized failures, Owner-only preview
   and anonymous denial. Verify discovery holds still return 404 before provider reads.
   Check no Request a Fragrance API mount has appeared.
7. Promote only the matching policy frontend after all four API readbacks pass. Verify
   canonical routes and aliases, footer/registration/checkout links, effective dates,
   amended Privacy, FAQ 98% wording, inclusive shipping threshold, returns description
   and retirement of seven-day projections. Check no feature promo/navigation/routes
   have appeared. Preserve ordering/dispatch, indexing, media V2 and all other holds.
8. Freeze source/tree and deployment IDs plus configuration fingerprints as the first
   known-good CMS-enabled recovery target. Future Request a Fragrance deployment must
   incorporate this policy delta, preserve public delivery true and all staged copy
   corrections, and pass policy readback before the feature becomes visible. Never
   deploy current main's held-policy configuration over this cutover.

## Failure handling and rollback

- Before frontend promotion: stop on any failed content/API check; retain the existing
  frontend. A failed preparation/deployment is not authorization to date or publish
  different content or expose Request a Fragrance. A pre-cutover backend rollback may
  restore the exact verified Belmo baseline while the old frontend is still serving.
- After cutover: redeploy the recorded **CMS-enabled** known-good backend/frontend
  pair or restore an approved native content revision under separate authorization,
  then verify all four routes. Keep snapshots outside Git. Never toggle delivery off
  or promote the old static artifact as an automatic rollback: it contains superseded
  policies. A static emergency recovery would require a separately approved artifact
  containing the exact last-approved dated bodies; none is fabricated here.
- Missing/withdrawn content must become unavailable, not silently serve old policy
  text. A temporary outage may retain only bounded previously accepted CMS content.
  Do not change permissions, provider tokens or enable other release capabilities to
  work around failures. A partial native publication has no automatic multi-document
  rollback; the content/recovery operator must reconcile exact approved revisions.

## Remaining prerequisites

Actual dates, fresh revision-bound snapshots/private previews, all-four publication,
review/commit authorization, controlled deployment and serving-site readback remain
mandatory. The current three unpublished policies make this artifact unsafe to deploy
now. Vercel automatic promotion being disabled is the supplied Owner checkpoint;
this task does not change it. The Belmo deployment and disabled auto-deploy were read
from the dashboard. Initial HTML/SSR remains deferred; that existing crawler limitation
is not changed by policy delivery. No production acceptance is claimed.

Original main Release 018 SHA-256 (unchanged, not included or executed here):
`29b98fb337fe518cc00de5eaef4e2fe190b8fe8a549260d50680b682152f7455`.


## Post-deployment retrieval correction — 15 December 2026

Root cause confirmed by identical live published-perspective, CDN-bypassed reads:
project 6n1y88j4 / production / API 2025-01-01 returned zero policies anonymously
and all four published fixed documents using the existing Viewer token. Sanity
restricts anonymous reads of dotted document IDs, including policy.*. The prepared
policy reader incorrectly reused the token-free blog reader without authentication.
This was an application defect, not missing publication, caching or a GROQ mismatch.
Reference: https://www.sanity.io/docs/content-lake/ids

The local correction authenticates only policy reads with server-side
SANITY_API_TOKEN. Published perspective, explicit draft/release exclusion, fixed
identity/body validation, sanitized errors, no-store delivery and disabled SDK
retries remain intact. Missing/malformed tokens fail closed; 401/403 provider
failures return sanitized unavailable responses. No anonymous fallback, raw public
perspective, document renaming or permission expansion is introduced. Public DTOs
never contain the token. Published blog behavior remains unchanged. Historical
references to token-free *policy* delivery above and in prior preparation documents
are superseded by this correction; no earlier recovery artifact is overwritten.

Verification: 16/16 affected backend checks passed, including Owner authorization,
published/draft isolation, CMS-aware sitemap composition, missing/malformed token
handling, 401/403 redaction and no retries. A read-only run of the corrected actual
service retrieved all four live published policies and matched their complete
approved bodies, effective dates and canonicals. The two affected browser scenarios
were blocked in the shared before hook by Edge launch timeout (30 seconds), before
application assertions. No timeout, harness, CI or application UI was changed, and
no browser retry was attempted. Scoped diff and backend syntax validation passed.

Belmo must retain the existing server-only SANITY_API_TOKEN with Viewer/read access.
The working authenticated Admin reader already uses that variable; setting it alone
cannot repair the deployed token-free code. No new credential or permission is
required. Keep SANITY_PROJECT_ID=6n1y88j4, SANITY_DATASET=production and
SANITY_API_VERSION=2025-01-01; preserve the trusted canonical CLIENT_ORIGIN. Do not
introduce a VITE_ token. This correction remains local/uncommitted and must receive
controlled commit/push/backend deployment authorization before the four production
policy URLs can pass their smoke check. Keep frontend promotion held meanwhile.
