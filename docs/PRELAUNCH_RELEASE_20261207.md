# Controlled pre-launch Git release — 7 December 2026

Release branch: `codex/prelaunch-release-20261207`, based on the completed development
checkpoint `07372c021c5802f02a3836a5ece8afebd64a1b87`.
Destination: `origin`, `imranbashir26/royal-fusion`. No merge/push to main or backup
remote is authorized by this operation. This is a pre-launch source release, not an
official commercial launch or approval to enable ordering.

## Included work and verification evidence

- Completed storefront/Admin refinements and product/media/catalogue presentation.
- Collections, Coupons, Banners, Reviews, Fragrance Finder, Contact, Reports,
  Newsletter removal, Sanity Blogs/Testimonials/Policy preparation and guarded settings.
- Release014/015 adapters, metadata foundations, held sitemap/robots and JSON-LD.
- Release016/017 guest-order ownership, encrypted durable confirmation preparation,
  bounded dispatcher, My Orders claiming and protected recovery/status.
- Narrow dependency security corrections, callback/error/privacy fixes and the
  final local runtime security checkpoint with Owner-accepted tooling exceptions.
- Corresponding focused tests, isolated migration runners, contracts, policy source
  snapshots/proposals, activation/recovery procedures and development documentation.

Reuse CHECKOUT_FINAL_ACCEPTANCE.md, GUEST_ORDER_CLAIM_APPLICATION.md and
SECURITY_FINAL_ACCEPTANCE.md. No completed suites are rerun for this Git operation.
SSR remains deferred. Historical assessment/blocked checkpoints are retained as
history and do not supersede the latest dated acceptance.

New migration artifacts011–017 are included for review/reproducibility, not execution.
Release012 remains a gated, locally tested candidate; mediaV2 stays disabled.
The Owner confirms the installed/POST-verified013–017 checkpoints. Do not run the
entire migration directory or historical008 as a deployment step. Installed SQL must
be compared with its approved release procedure before any separate database work.

Approved migration fingerprints preserved in Git:

| Release | SHA-256 |
| --- | --- |
| 014 | ed54ee22666685dfe5d7c22317c57dbb8e8455b5002ddabdc4be06fdf2f8cdf5 |
| 015 | d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1 |
| 016 | 696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5 |
| 017 | b948dc2c16ee8ff1845f0e9a3cc7d47a70b5486a1f1fffedbe158c21951e5593 |

The exact path/hash staging manifest and credential scan are retained outside Git:
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/git-release-20261207/`.
The reviewed index has420 paths (413 present blobs and seven Newsletter removals),
approximately4.8MB of content, zero configured-secret/signature findings and all seven
new SQL artifacts byte-identical to their reviewed files. Three existing whitespace
warnings (two trailing spaces and a final blank line in a fixture) are retained;
they are non-functional and were not used to justify cosmetic source changes.
The migration test's production-evidence helper is code that requires an external,
hash-verified PRE export; the private export/recovery bundle itself is not included.
Policy source copies are existing public text, not customer/database recovery backups.

## Intentional exclusions

- `frontend/tests/checkoutIntegration.test.mjs`: local modification remains unstaged.
- Repository-root `vercel.json`: local deletion remains unstaged; file remains absent
  locally. Consequently the commit retains the parent's tracked root file. This
  must not be mistaken for publishing its deletion. The documented Vercel project
  root is frontend; effective routing must be reviewed during deployment.
- Private .env files, credentials, protected recovery evidence, source photography,
  local database, uploads, build outputs and runtime/temporary files remain excluded.

## Push safety and CI

Remote main remains `d671e05b0f20431748520421842ff5a4ac78ba13`, matching the documented
Vercel production source. Belmo is documented as main with auto-deploy disabled.
Only a new non-production branch is pushed. Existing push CI is verification-only,
with read-only repository permissions and no deploy step. Vercel may create its normal
branch preview; that is not a production promotion. No hosting setting is changed.
Unauthenticated GitHub deployment/environment REST reads returned403; no credentials
were extracted or access restrictions bypassed. Production safety relies on the
verified remote ref boundary and existing hosting evidence, not an invented API result.

The unchanged workflow's additional-frontend gate hardcodes48 available/24 selected
test files and predates the completed module additions. A read-only inventory
comparison confirms a mismatch. The normal push workflow may therefore fail its stale
inventory gate. Do not report CI as passed or bypass it with a skip token/force push.
CI inventory reconciliation is a deployment/merge gate; no workflow or test change is
made in this focused source-publication operation.
The current read-only count is74 available frontend test files against the workflow's
expected48; its selected-default count remains24. No test was run to establish this.

## Coordinated deployment requirements

1. Select this reviewed branch/commit for pre-launch deployment, review provider CI,
   frontend-root routing/API proxy and backend-only production package boundaries.
   Preserve the accepted local-only/trusted-input Studio exception; production
   packaging must not import the vulnerable Studio/CLI tooling.
2. Keep ordering and confirmation worker/dispatch disabled. Resend credentials,
   encryption keys, sender/domain setup and live confirmation activation are deferred.
   Preserve mediaV2, sitemap/robots and SEO publication holds unless their separately
   approved release steps apply. Do not connect the official domain here.
3. The Owner approves the existing finalized four policies for publication without
   another content review. During the actual coordinated window, follow
   policy-content-review/revised/ACTIVATION-RUNBOOK.md: retain approved snapshots,
   recheck exact document identities/revisions, assign actual activation dates,
   publish through the authorized native Sanity workflow, apply the prepared FAQ,
   shipping/returns SEO and legacy-projection corrections together, then enable public
   policy delivery and verify the four routes/aliases and CMS-aware sitemap behavior.
   Operational integrity/recovery gates remain; content approval need not be requested
   again. This Git task does not execute those writes or activate delivery early.
4. Load production services only in the authorized deployment window and verify
   production HTTPS/cookies, Origin/proxy/MFA, authentication and unchanged purchasing
   restrictions. Development overrides are not production security configuration.

No production writes, publication, service reload, migration, dependency change,
configuration change or hosting action is part of this commit/push task.

## Deployment preparation follow-up — 7 December 2026

See `PRELAUNCH_DEPLOYMENT_READINESS.md` for the exact committed-tree inventory,
isolated artifact checks, local configuration corrections and remaining CI/hosting
blockers. The 12 CI/backend corrections were pushed as `feea368`; the reviewed
Vercel configuration and these documentation updates are included in the subsequent
run-20 correction commit. The source-publication record above is historical.
No deployment or policy cutover has been executed. Belmo settings are Owner-reviewed
but remain unsaved until the coordinated window. Mandatory run 20 failed on stale
category/Bulk Sales fixtures; affected local checks passed after correction (6/67).
The next mandatory GitHub run, not those local results, determines CI readiness.
