# Release 019 verification and exact file inventory

## Local single-container integration checkpoint

The existing Nixpacks plan now installs both runtime workspaces and starts a small
Node parent supervising Express and the unchanged gateway. Gateway startup remains
opt-in; disabled startup is skipped. Gateway failures receive eight bounded retries
without terminating Express. API exit terminates the gateway for platform recovery;
SIGTERM cancels retries, drains the API and bounds child shutdown. Only exact
`http://127.0.0.1:4188` (optional trailing slash) is newly allowed by the production
proxy, with existing authentication/remote HTTPS restrictions retained. No gateway
session/auth-store/worker, checkout, consent/outbox or migration source was changed.

Focused results: 3 Admin/proxy tests, 6 supervisor checks (including real synthetic
child process failure/shutdown), and 1 selected packaging contract PASS. JavaScript
syntax and diff checks PASS. The new supervisor suite has its own backend CI step;
existing test inventories are unchanged. A first subprocess assertion assumed Unix
SIGTERM semantics on Windows; the corrected platform-specific expectation passes.
No timeouts were increased, no unrelated suites or migrations were repeated, and no
real gateway/backend, provider socket or production SQL was started by these checks.

Migration 019 remains canonical LF SHA-256
`5d979cda439cfa6bdccd0b2c1645f01bfdfe82168d37f0a5b3492a9e2e5e2c7e`.
Existing exclusions are preserved. Changes are local and unstaged, with no commit,
push, host configuration, deploy, pairing or activation. Hosted readiness remains
conditional on Belmo multiprocess allowance, container recovery/grace/handover
behavior, direct DB/outbound connectivity and shared 512 MB resource validation.
See the current section of `WHATSAPP_RELEASE019_HOSTING.md` for exact settings.

## Production installation checkpoint — POST inventory accepted

After verified application commit `12d68de8d4a4ac1b5837742bd38ada7d1a5061f5`,
the Owner reports successful production installation of Migration 019 on Supabase
PostgreSQL 17.6 as postgres. Reported PRE/POST comparisons exactly preserve the
47 existing tables, 108 functions, 55 policies, 85 non-internal triggers and 24
default ACL definitions. Four new WhatsApp tables and six functions are reported
present, new-table RLS enabled, and automatic WhatsApp dispatch disabled.

Approved canonical LF migration SHA-256:
`5d979cda439cfa6bdccd0b2c1645f01bfdfe82168d37f0a5b3492a9e2e5e2c7e`.
The supplied production POST export
`C:/Users/DCS/Downloads/royal-fusion-release019-post-results.json` has now been
compared with the exact approved Migration 019 source. **Database installation
verdict: PASS / GO for the supplied POST inventory.** This closes the pending
new-object comparison; the previously completed preservation review is reused.

All four expected table names/schemas match, are owned by postgres, have RLS
enabled and owner-only table privileges. The three public tables have explicit
owner-only ACLs; `whatsapp_private.auth_state` has a null ACL, meaning PostgreSQL's
implicit owner-only table default, not PUBLIC access. All six function signatures
and canonical LF body SHA-256 values match the migration. The three definer RPCs
have empty search_path, lock_timeout=5s and only postgres/service_role EXECUTE;
the three invoker helpers have empty search_path and only postgres EXECUTE.
Control is singleton=true, enabled=false, revision=0. Consent, notification and auth
row counts are all zero. No new-object discrepancy was identified.

Acceptance is review of the supplied export, not a fresh production connection or
proof of live delivery. The export does not report private-schema ACLs, exposed API
schemas or new constraint/index definitions; those are not independently attested
by this inventory. Dedicated gateway-role provisioning, hosting and activation
remain separate, unauthorized steps. The prepared hosting guide is unchanged;
its earlier pending-POST note is superseded by this checkpoint.

This checkpoint involved documentation only: no database connection/write,
migration execution, repeated tests, deployment, secret provisioning, pairing or
activation. Existing ordering restrictions and intentional Git exclusions are
preserved. Earlier local-only statements below describe their historical checkpoints.
Hosting preparation and unresolved Belmo networking requirements are recorded in
`WHATSAPP_RELEASE019_HOSTING.md`.

19 December 2026. Local candidate only. Base main/HEAD:
`eaf406acce5e05de12c98b929918b614b2abd096`. No branch switch, staging, commit,
push, deployment, production migration/write, real QR pairing or recipient send.

## Confirmed release blockers corrected — 19 December 2026

The focused read-only review found two real defects despite the earlier passing
fixtures: concurrent Connect requests could create two sockets before either
ownership check completed, and configuration initialization outside the startup
handler let malformed database URLs appear in uncaught-error output. Both defects
are corrected in this local candidate; the recommended commit verdict is **GO**.
This is not approval to install, deploy, pair WhatsApp or activate messaging.

Lifecycle operations now reserve one in-process promise queue synchronously before
awaiting ownership. Connect, reconnect callbacks, connection/credential events and
disconnect share that queue. Stop versions and socket generations fence cancelled
opens, stale events and already-fired reconnect callbacks. Disconnect always ends
the old transport, including failed logout; shutdown fences pending operations
immediately and retains the socket handle until logout cleanup completes. Rejected
operations release the queue, recoverable failures allow a later manual Connect,
and a halted process cannot reopen a socket. The existing PostgreSQL advisory-lock
and encrypted auth-store implementation are byte-for-byte unchanged.

Configuration initialization and subsequent startup now share the sanitized error
boundary. Invalid configuration throws fixed-category errors without raw URL input
or a nested unsafe cause. Diagnostics include only an internally chosen stage and
safe category, plus generic troubleshooting guidance. Invalid startup exits 1;
disabled startup still exits 0 without accessing private services. Shutdown handles
partial initialization without printing unsafe exception data.

Only these five existing candidate files changed for this correction:

- `whatsapp-service/src/gateway.js`
- `whatsapp-service/src/index.js`
- `whatsapp-service/src/config.js`
- `whatsapp-service/tests/gateway.test.js`
- `docs/WHATSAPP_RELEASE019_VERIFICATION.md`

Two new top-level regression groups were added to the existing service test file:
11 lifecycle cases cover the original concurrent-Connect race, queued/in-flight
cancellation, pending logout, ownership/factory failure recovery, reconnect races,
stale events, fresh auth after logout, failed logout and shutdown. Six subprocess
cases cover malformed URL, wrong protocol, TLS override, invalid auth key/port and
default-disabled startup, using only synthetic credentials and no database/provider
connections. Existing directly affected default/configuration/TLS/QR/reconnect/
delivery-event/private-HTTP tests were selected alongside them.

**Final targeted result: 24 PASS, 0 FAIL, 0 skipped/cancelled** (seven top-level
groups plus 17 nested cases). The unrelated auth-envelope and formatter tests were
not selected. The first 23-check run passed; source review then added the explicit
pending-logout shutdown check and the final 24-check run passed. No assertion was
weakened and no timeout was increased. Original standalone reproductions now report
one ownership check/one socket, and exit 1 with no synthetic secret in either output
stream and a safe `configuration: DATABASE_URL_INVALID` diagnostic.

Command used (the existing test file remains within the 47-file inventory):

```powershell
node --test --test-reporter=tap --test-name-pattern='concurrent lifecycle regression|startup errors regression|disabled configuration|remote database TLS|simulated QR|server acknowledgements|private HTTP gateway' whatsapp-service/tests/gateway.test.js
```

`node --check` passed for all four changed JavaScript files. No TypeScript surface
changed, so the prior typecheck/build evidence is reused. All earlier native,
checkout/email/Admin/frontend/browser and inventory suite results below are retained
as completed evidence; those suites were not rerun for these gateway-only fixes.
Correction evidence is outside Git at
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/whatsapp019-blocker-fixes-2026-12-19T07-53-46-319Z/`
(`targeted-final.tap`, pre-change manifest and source backups).

Migration 019, database architecture, Release 017/018 sources, PROJECT_CONTEXT.md,
the 47-file scope, protected source pins, initial Release 018 documentation and
intentional Git exclusions are unchanged by this correction. No staging, commit,
push, deployment, production SQL, actual WhatsApp pairing or activation occurred.

## Actual final results

| Scope | Pass | Fail / skip / cancel | Evidence |
| --- | ---: | --- | --- |
| Native PostgreSQL 17.11 commerce schema and gateway storage | 17 | 0 / 0 / 0 | `native-final/native-tests.log`, `native-result.json` |
| Affected backend/auth/checkout/email/source guards + gateway simulation | 163 | 0 / 0 / 0 | `focused-backend.tap` |
| Frontend consent + existing checkout/V2/coupon contracts | 44 | 0 / 0 / 0 | `focused-frontend.tap` |
| Actual React checkout/Admin in installed Google Chrome | 3 | 0 / 0 / 0 | `browser-final.tap` |
| Exhaustive test inventory and owned-process orchestration | 20 | 0 / 0 / 0 | `orchestration-final.tap` |

Counts include emitted nested checks/parent containers; repeated development runs
are not added to these totals. The new service's seven fixture tests and two Admin
API tests are included in the 163, not separate extra coverage. The full historical
590-check acceptance and unrelated release suites were not rerun.

Additional checks: TypeScript and production frontend build PASS; lint exit 0 with
warnings in pre-existing files; fixed protected-source and mutation checks PASS;
default-disabled gateway start exits without opening a session; backend exhaustive
inventory contains 78 files (51 unit/embedded, 25 native, two dedicated); frontend
inventory contains 76 files (24 default, 52 additional, 32 browser). CI includes the
new native group, service tests and both frontend tests. Existing locked package
versions/resolved URLs/integrities are unchanged; 75 package/workspace entries were
added and shared dependencies' production/dev classification updated as needed.

Evidence root outside Git:
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/whatsapp019-20261219-121349/`.
This also contains initial worktree backups, focused results and synthetic-only
Admin screenshots at 320 and 1440 pixels. Screenshots were visually inspected;
controls and table scrolling stay contained. Browser assertions additionally cover
375 and 768 pixels, ordinary pointer actions, keyboard opt-in/activation/focus,
QR show/hide/no persistence, paging, recovery and Owner visibility.

Native setup used a fresh owned loopback cluster and actual installed repository
migration chain through 018, then candidate 019. It is native PG17 transactional
testing of the commerce schema, **not a copy of the production Supabase schema**:
auth identities/schema/role setup and all business data are synthetic. No live
PostgREST/auth gateway, WhatsApp socket or Resend transport was used. Original RPC
bodies/ACLs and PRE/POST baseline table security/policy/trigger/default-ACL inventories
match. Auth tests use an explicit fixture RLS policy and least-privileged dedicated
role, deny its orders access, verify encrypted storage/restart and reject overlapping
gateway ownership. Runner evidence confirms cluster shutdown and complete cleanup.

Covered database/application cases include guest/registered consent combinations,
V1/V2 service routing, identical/concurrent retry, changed payload/consent conflicts,
mandatory intent/audit rollback, disjoint workers, mixed standard/tester/pack messages,
offline recovery, bounded pre-send retries, lost begin response, timeout after send,
uncertain no-resend, sent versus delivered, unmatched/incoming receipt rejection,
Owner/revision admission, real pagination/counts and Release 017 intent preservation.
API/transport tests cover cookies, non-Owner/customer denial, CSRF, exact Origin,
recent authentication, private QR, fixed-test addressing, limits, sanitized errors,
default flags, remote HTTPS/TLS requirements and encrypted auth format validation.

## Initial failures and corrections

- Initial browser setup exceeded the unchanged 60-second shared before-hook bound,
  before any application assertion. A separate installed-Chrome launch/click smoke
  passed. Subsequent complete runs passed with unchanged assertions/timeouts; no
  permission/dependency/OS cause is claimed for the transient setup failure.
- The new client test used `RF-FIXTURE`, which violated the existing strict receipt
  order-number regex. The synthetic fixture was corrected to its real contract.
- Existing guest checkout tests execute extracted production submit handlers in an
  explicit scope. The new consent state was initially absent from that fixture
  scope, causing ReferenceError in eight checks. The scope now supplies the actual
  unchecked boolean and adds its payload assertion; original assertions remain.
- Test inventory constants were advanced only for the two new backend files and
  two frontend files. The single protected checkout source change has a reviewed
  fixed hash and semantic evidence in `WHATSAPP_RELEASE019_REVIEW.md`; all other pins,
  negative mutations, timeout bounds and intentional exclusions remain intact.

## Preserved work and deployment limits

`docs/FRAGRANCE_REQUESTS_RELEASE018.md` is byte-identical to the initial uncommitted
version (SHA-256 `1679e8319a813a8892ea96cbf1a0ca178b0a5e2132f9dca442d8e462d2a75460`).
The earlier PROJECT_CONTEXT content is retained below a new concise checkpoint.
`vercel.json` remains intentionally absent. `frontend/tests/checkoutIntegration.test.mjs`
is unchanged (raw SHA-256 `87dc83af5c5d5d182870a7bea0a7f45b86282c75c2555687d69c6286e18882ac`).
No installed migration source or real .env file changed.

Candidate migration canonical LF SHA-256:
`5d979cda439cfa6bdccd0b2c1645f01bfdfe82168d37f0a5b3492a9e2e5e2c7e`.
Its PRE/POST diagnostics execute read-only and were compared successfully in the
owned native fixture. Independent review and separately authorized production
installation/session role/secret custody/hosting/QR/delivery acceptance remain.
Do not deploy before installing 019, enable ordering, or activate paused backlog as
an incidental part of this local candidate. See the runbook's exact staged steps.

## Exact feature file inventory

47 feature files, including the additive handoff update. A = new; M = modified.

- M .github/workflows/backend-verification.yml
- M .gitignore
- M PROJECT_CONTEXT.md
- M backend/server/index.js
- A backend/server/routes/whatsappAdminV1.js
- M backend/server/schemas/ordersV1.js
- M backend/server/schemas/ordersV2.js
- M backend/server/scripts/backend-test-selection.mjs
- A backend/server/scripts/test-whatsapp019-disposable.mjs
- M backend/server/services/ordersV1Service.js
- M backend/server/services/ordersV2Service.js
- A backend/server/services/whatsappAdminService.js
- M backend/server/tests/checkout-v2-protected.test.js
- M backend/server/tests/guest-checkout-regression.test.js
- M backend/server/tests/test-orchestration.test.js
- A backend/server/tests/whatsapp-admin.test.js
- A backend/server/tests/whatsapp019-native.test.js
- A backend/supabase/release-migrations/019_whatsapp_order_confirmations.sql
- A docs/WHATSAPP_ORDER_CONFIRMATIONS_RELEASE019.md
- A docs/WHATSAPP_RELEASE019_REVIEW.md
- A docs/WHATSAPP_RELEASE019_VERIFICATION.md
- A docs/whatsapp-release019-post.sql
- A docs/whatsapp-release019-pre.sql
- M frontend/src/admin/AdminRoutes.tsx
- A frontend/src/admin/AdminWhatsAppPage.css
- A frontend/src/admin/AdminWhatsAppPage.tsx
- M frontend/src/admin/adminConfig.ts
- M frontend/src/pages/CheckoutPage.tsx
- A frontend/src/services/adminWhatsAppApi.ts
- M frontend/src/services/checkoutClient.ts
- M frontend/src/store/checkoutAttempt.ts
- M frontend/src/types/index.ts
- A frontend/tests/whatsappBrowser.test.mjs
- A frontend/tests/whatsappConsent.test.mjs
- M package-lock.json
- M package.json
- A whatsapp-service/.env.example
- A whatsapp-service/package.json
- A whatsapp-service/src/auth-store.js
- A whatsapp-service/src/config.js
- A whatsapp-service/src/format.js
- A whatsapp-service/src/gateway.js
- A whatsapp-service/src/http.js
- A whatsapp-service/src/index.js
- A whatsapp-service/src/rpc.js
- A whatsapp-service/src/worker.js
- A whatsapp-service/tests/gateway.test.js

Pre-existing Release 018 documentation and root deletion are listed separately above and are not feature changes.
