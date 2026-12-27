# Release 020 — private guest order viewing

Local implementation candidate on original `main`, based on
`da03fe3ccfe1bdc5f413fb95847da447c787d2dc`. Not installed, committed,
deployed or activated. No real messages or orders were created. Release 019's
previously reported production installation is unchanged; this is a separate
additive migration and separate release authorization.

Migration: `backend/supabase/release-migrations/020_guest_order_view_access.sql`.
Canonical UTF-8 SHA-256, converting CRLF to LF only:

`15a0127c42cd1b6267404a6a52bd50a310cefc009e3f94fce8d10b459acfd96c`

## Implemented boundaries

- Four independent tables: `guest_order_view_control`, `guest_order_view_grants`,
  `guest_order_view_recovery`, `guest_order_view_jobs`; 24 separately named
  `guest_view_*_020` functions and three triggers. New tables have RLS, no
  browser policies and no non-owner direct table grants. Only the 14 SECURITY
  DEFINER RPCs grant EXECUTE to `service_role`; ten helpers remain owner-only.
  Default/inherited grants are removed from the new objects only. No existing
  function, policy, default ACL or commerce table definition is replaced.
- Installation inserts four **false** database controls; a missing control row
  also denies routing, access, recovery and dispatch. The new AFTER INSERT
  order trigger sorts after the existing 017 trigger. Only with routing enabled,
  it queues a viewing intent and suppresses that same transaction's pristine,
  unleased 017 intent using its existing audited save function. Failure to record
  either intent rolls the transaction back. No historical scan or backfill occurs.
  Existing checkout functions, prices, stock, payment rules, retries and ordering
  controls are unchanged. New orders retain `whatsappConsent:false`; WhatsApp
  code and controls are unchanged.
- Initial viewing jobs are unique per order; explicit recovery jobs are unique
  per admitted request. Recovery does not alter old/prepared 017 jobs or issued
  016 claims. Registered orders are ineligible; reading never assigns
  `customer_id`. Existing authenticated My Orders authorization stays intact.
- Independent 256-bit random viewing proof; domain-separated SHA-256 verifier
  in the grant. Delivery proof and original recipient/body are AES-256-GCM
  encrypted with independent viewing keys and order/job/purpose-bound AAD.
  Template version 2 freezes sender, recipient, saved summary, canonical link,
  expiry, HTML/text and provider idempotency identity at preparation.
  New summaries measure the complete final serialized UTF-8 envelope (including
  escaped HTML, text, snapshot, recipient and all envelope fields) before
  encryption. A deterministic suffix of email item lines is omitted until the
  envelope fits the unchanged 32,768-byte limit. The email states the omitted
  line count and retains correct full-order totals and the private link. Unicode
  clipping preserves code points. Full saved orders are never truncated.
  A separate summary marker selects this new rendering only during preparation;
  existing prepared envelopes without that marker keep their original renderer
  and provider bytes. Retries do not rerun summary selection or reseal payloads.
- Links expire seven days after their job is queued (initial order association
  or explicit recovery), **not seven days after delayed delivery**. The exact
  expiry appears in the email. Registration establishes a monotonic generation
  under the order lock; it does not revoke previous links. Explicit redemption
  activates the replacement and revokes older generations. Owner revocation
  also writes a generation tombstone, fencing older unprepared jobs and pending
  recovery intakes. A later eligible explicit recovery can issue again.
- The email uses the fixed canonical website origin from the existing metadata
  policy, never a request Host/return URL. Its `/orders/view#token=…` fragment is
  scrubbed by the first entry module, before other application modules evaluate.
  Client navigation to the private page also scrubs proof. Only an explicit
  **View order** action POSTs the in-memory proof. GET/HEAD cannot redeem it;
  ordinary link scanners do not consume it. A scanner that actually clicks and
  executes the explicit action has bearer access like any holder of the link.
- The response installs `__Secure-rf-guest-view`, Secure, HttpOnly,
  SameSite=Strict, scoped to `/api/v1/public/order-view`. HMAC-authenticated
  sessions last at most 30 minutes and never beyond link expiry. Every order
  read checks database access controls, grant expiry/revocation/generation and
  current guest ownership. Sessions are not sliding; reopening a still-valid
  private link and explicitly redeeming it can start another bounded session.
  No token, order details, recovery pair or claim code enters persistent browser
  storage or return URLs. One browser cookie represents one viewed order at a time.
- The page bypasses storefront/auth/SEO providers. Scoped HTML and API headers
  disable caching/referrers/indexing; the HTML CSP restricts scripts/connections
  to self and disallows embedding. The page shows only saved order number/date,
  order/payment status and method, items/components/quantities/prices/totals,
  and existing courier name/tracking number. No contact/address/notes/IDs/payment
  evidence/internal metadata, courier links/integration or live timeline.
  Refresh reads current saved status; already displayed information cannot be
  recalled from a recipient's screen, screenshot or email after revocation.
- Guest recovery is added to the existing signed-out My Orders entry and the
  private page, only when the new recovery capability permits it. Existing 016
  claim controls are not enabled. Missing/expired/unavailable proof has the
  existing `/contact?topic=order-tracking` support fallback.
- Recovery accepts UUID request identity, order number and original checkout
  email; it always returns the same admitted 202 response for valid/nonmatching/
  disabled/error cases. Matching authorizes only sending to the saved mailbox,
  never a read. Lookup happens asynchronously, not in the HTTP request. Eligible
  guest orders must be no older than 180 days. Unknown pairs consume the same
  rate budget: ten admissions/IP/hour, three/pair/hour, five-minute pair cooldown,
  serialized in PostgreSQL. IP/pair signals are HMACs; the queued pair is encrypted.
  Existing global limits plus 120 requests/IP/hour on this router are additional
  transport controls (429 is independent of matching). Parser/Origin errors may
  return 400/403/413; these also do not inspect order existence.
- Maintenance leases at most ten intakes per cycle, with a 120-second fence,
  and purges each processed intake's encrypted payload. It purges at most 50
  stale (>one day) intake payloads/cycle; unreferenced admission records older
  than two days are removed in bounded batches. Referenced admissions retain
  non-plaintext audit/rate identity. Terminal delivery ciphertext is purged;
  verifier hashes/audit evidence remain. Maintenance requires a running worker;
  disabling/stopping workers pauses scheduled cleanup. A corrupt authenticated
  envelope blocks that worker safely for reconciliation rather than sending it.
- The narrow delivery adapter reuses the 017 engine's committed preparation,
  registration, attempt fencing, 120-second leases, eight-attempt/23-hour provider
  retry ceiling and identical-body/idempotency-key replay after uncertain
  acceptance. No attempt is authorized after the database dispatch gate closes.
  An external call already in flight cannot be recalled; its link must still
  pass current access checks. Email errors do not reverse a committed order.
  An accepted provider response is acceptance, not inbox/delivery confirmation.

## Runtime configuration — names only

All new controls are startup-read, server-only, and disabled by default. Exact
`true`/`false` spellings are accepted. Invalid/incomplete configuration fails the
new feature closed with `VIEW_CONFIG_INVALID`; it does not stop checkout.

| Variable | Current example/default | Requirement before separate activation |
|---|---|---|
| `GUEST_ORDER_VIEW_ENABLED` | `false` | Enables access capability after valid configuration |
| `GUEST_ORDER_VIEW_RECOVERY_ENABLED` | `false` | Requires access enabled; separately exposes recovery |
| `GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED` | `false` | Persistent existing backend worker; dispatch also requires access |
| `GUEST_ORDER_VIEW_KEYRING_JSON` | empty | JSON mapping 1–8 safe key IDs to independent base64 32-byte encryption keys |
| `GUEST_ORDER_VIEW_ACTIVE_KEY_ID` | empty | ID present in that keyring |
| `GUEST_ORDER_VIEW_SESSION_SECRET` | empty | Independent base64 32-byte HMAC secret |
| `GUEST_ORDER_VIEW_RATE_SECRET` | empty | Independent base64 32-byte HMAC secret |
| `RESEND_API_KEY` | existing configuration | Reused server-side Resend sending credential |
| `ORDER_CONFIRMATION_FROM` | existing configuration | Verified sender address, optionally `Royal Fusion <address>` |
| `ORDER_CONFIRMATION_REPLY_TO` | existing configuration | Monitored support mailbox |

Do not put any value in `VITE_*`, Git, browser storage, logs or this document.
Retain old encryption keys until all payloads referencing them have been purged;
do not reseal prepared messages or change their provider identity. Session-key
rotation invalidates sessions; rate-key rotation resets HMAC rate identities.
Coordinate these changes deliberately. The access-only runtime configuration
currently validates the same sender/keyring settings, even with sending disabled.
It does not call Resend merely because access is enabled.

The four database controls are `routing_enabled`, `access_enabled`,
`recovery_enabled`, `dispatch_enabled` in the singleton control table. Only the
database Owner can change them directly; there is no public activation endpoint.
They are independent of 016 linking, legacy 017 worker, ordering, pack manual
availability and every WhatsApp control. Installing 020 alone changes none of
those behaviors. All four new database values and all three example runtime
flags remain false in this candidate; actual environment files were not changed.

## API/operations contract

| Method/path | Contract |
|---|---|
| GET `/api/v1/public/order-view/capabilities` | Non-sensitive access/recovery flags only |
| POST `/api/v1/public/order-view/link-requests` | `{id,orderNumber,email}`; uniform recovery admission; no order returned |
| POST `/api/v1/public/order-view/session` | `{token}` in bounded JSON only; explicit exchange; secure scoped cookie and allowlisted order |
| GET `/api/v1/public/order-view/order` | Scoped signed cookie; recheck grant and ownership; current allowlisted order |
| POST `/api/v1/admin/order-confirmations/view-access/revoke` | `{orderId}`; existing Owner/MFA, Origin, authenticated CSRF, recent-auth and rate protections; database Owner authorization rechecked |

Public mutations require the existing allowlisted Origin guard and JSON content
type; the strict session cookie and same-origin transport remain enforced.
Guest proof is independent of account authentication/CSRF and is never accepted
from query parameters. No account-free order-number/email lookup endpoint exists.
The worker's new RPCs are not forwarded to browser clients. Delivery review uses
the restricted `guest_view_recover_020` contract and canonical Owner identity;
the existing Admin delivery dashboard/recovery UI still represents Release 017.
Any manual database reconciliation is a separate authorized operation. Never
blindly retry an ambiguous email after its provider idempotency window.

## Deployment prerequisites and sequence — NOT AUTHORIZED HERE

1. Review this candidate, its exact inventory and checksum. The named historical
   `ROYAL_FUSION_DEVELOPMENT_HANDOFF.md` was not found in the project or checked
   handoff locations; this runbook and current source/checkpoint document the
   candidate. Resolve that handoff-document gap before relying on it operationally.
2. In the intended existing production database, separately authorize and run
   `docs/guest-order-view-release020-pre.sql` read-only. Verify target identity,
   PG17/postgres, prerequisites and complete existing signatures, ownership,
   settings, grants, policies, triggers, columns/constraints and default ACLs
   against the approved production baseline. Export the result, not customer data.
3. Installation needs a separately approved short maintenance window and
   database Owner. Run the **complete** checksummed Migration 020 once, in one
   transaction. Its guards reject drift/conflicts; access-exclusive NOWAIT locks
   on orders/claims/audit mean any contention aborts safely. Transaction-local
   five-second lock and 60-second statement timeouts bound waits. Briefly pause
   order/admin activity in the window rather than automatically retrying DDL.
4. Run `docs/guest-order-view-release020-post.sql` read-only. Require exact
   structural PRE/POST `existingInventory` equality, approved 24 new functions,
   four protected tables, the three source-matching triggers and all new controls
   false. Inspect new columns/constraints against the exact migration; counts
   alone do not establish installation. POST also reports all 15 index
   definitions, predicates, uniqueness/primary status, validity, readiness,
   liveness and standalone/constraint association (six standalone indexes).
   Require `criticalIndexesApproved=true` for the exact unique initial-job and
   nonce index definitions, and inspect every reported index against the source.
   The scripts were executed only on owned
   disposable local PG17 for this implementation, not production.
5. Deploy only after separate source/release approval, with all feature gates
   still off. Keep the existing main Vercel/Belmo setup; no new service or database
   is required. Existing same-origin `/api` proxy must preserve secure Set-Cookie,
   cache/referrer headers, POST JSON and trusted Origin/proxy-IP behavior. Confirm
   the scoped HTML CSP/security headers on the existing production domain.
6. Separately verify the sender domain's required DNS/Resend verification and
   From permission, support Reply-To, Resend account sending limits, and disable
   click/open tracking or link rewriting for private-link delivery. Provider
   logs/mailbox forwarding necessarily remain bearer-link exposure surfaces;
   restrict access/retention. Avoid URL/body/cookie capture in reverse-proxy logs,
   error capture, analytics and session replay. Never add analytics to the private
   route. Keep monitoring limited to fixed categories, request IDs and job IDs.
7. Securely provision the independent keys and existing sender credentials only
   after separate approval. Confirm canonical domain, HTTPS, clocks, persistent
   backend runtime, service-role RPC connectivity and verified trusted proxy/IP
   chain. The existing 512 MB shared container still needs hosted resource
   observation; 020 introduces a bounded worker, not another process or service.
   Do not enable WhatsApp to verify this feature. A paused/free sleeping backend
   delays email delivery and maintenance; queued links still expire on schedule.
8. Activate access/worker and corresponding database gates only in a separately
   authorized sequence; verify readiness before enabling future-order routing.
   Enable recovery separately. Do not treat a deployed route as activation.
   Keep ordering and pack settings at their existing values; any ordering change
   has its own approval. Live email/inbox acceptance and a controlled operational
   exercise are still pending, not claimed by the synthetic evidence below.

Failure before migration COMMIT rolls back all additions; do not resume halfway.
After COMMIT, prefer disabling new routing/dispatch/recovery/access and stopping
new sends, then reconciling durable jobs. Do not drop evidence tables, reset job
identities, edit installed migrations or backfill historical orders. Turning
routing off resumes 017 intents only for **future** orders; it does not migrate
already queued 020 jobs back. Keep compatible server code/key material while
recovery/reconciliation remains necessary. Use the existing database recovery
procedure only under separately authorized incident/maintenance instructions.

## Focused verification recorded

Synthetic fixtures only; local marker-owned loopback PG17 clusters and browser
servers were closed by the existing harness. No hosted dependency was provisioned.

| Check | Final result |
|---|---|
| `guest-order-view020-native.test.js`, owned native runner `guest_view020` | 18 TAP checks passed (16 boundary subtests, parent and template check); installation PRE/POST and existing-catalog preservation, restrictive ACL/RLS, default-off routing, V1/V2 atomic issuance, false consent, duplicate/retry fencing, parallel workers, order-scoped DTO/ownership, expiry/tampering, generation/revocation including queued recovery, bounded uniform recovery, 180-day boundary, lost prepare/register/attempt/result/provider replies, corruption and HTTP/cookie/Origin/claim boundaries |
| Additional `version-2 email` check in the same registered file | 1 passed; saved HTML escaping, text summary, frozen sender/body despite configuration change, equivalent timestamp normalization, AEAD/binding rejection |
| Existing `guest-claim-application-native.test.js` | 11 passed; unchanged 016/017 end-to-end delivery, ownership, auth/CSRF/Owner and recovery evidence |
| Existing `guest-claim-application.test.js` | 16 passed; directly affected delivery engine and legacy compatibility |
| Existing `checkout-v2-protected.test.js` | 46 passed; only authorized `.env.example` pin advances, exact scoped routing headers added, all other pins and mutation enforcement retained |
| New `guestOrderViewBrowser.test.mjs` | 4 passed; first-import fragment scrubbing/no automatic exchange, allowlisted rendering/escaping, disabled state, recovery/support, existing My Orders entry |
| Existing `orderTrackingBrowser.test.mjs`, `tracking retains My Orders` selection | 2 passed; sign-in and same-browser verification destination retained |
| Frontend TypeScript and build | Passed; existing large-chunk warning remains |
| Frontend lint | Passed; warnings in existing unrelated files, none in new viewing files |
| Backend inventory regression selection | 2 passed; total/native counts advance by exactly one and the new group is pinned |
| Affected JS syntax, backend/frontend inventories, `git diff --check` | Passed; 78 frontend files = 24 default + 54 additional, including 34 browser files; sequential enforcement preserved |

The newly authored native fixture initially exposed its missing legacy read
adapter/auth-test secret and a mistaken expectation that a ten-item maintenance
batch would drain thirteen intakes. Those fixture issues were corrected; the
test now explicitly asserts three remain and a second bounded cycle drains them.
No production safeguards, functional assertions or timeouts were relaxed.
No unrelated suites or live-provider acceptance were run.

### Review finding corrections

Both findings from the focused pre-commit review are corrected within the
existing 24-file scope. Only these four files changed for this correction:
`backend/server/services/guestOrderViewCrypto.js`,
`backend/server/tests/guest-order-view020-native.test.js`,
`docs/guest-order-view-release020-post.sql` and this runbook. Migration 020 was
not modified; its canonical LF checksum above remains unchanged.

The reproduced twelve-pack case previously exceeded the encryption ceiling
because item-count limits did not bound escaped/serialized bytes. The complete
envelope is now measured before encryption, and only the email summary is
shortened. The original prepared-envelope path and frozen provider retries stay
unchanged. POST now inventories standalone indexes as well as constraint-backed
indexes, and checks the two critical unique definitions and their validity.

Targeted results after correction:

- Five non-database checks passed: the directly affected existing version-2
  template check and four new regressions for twelve-pack/HTML/JSON-escaped/
  Unicode summaries, exact 32,767/32,768-byte acceptance and 32,769-byte rejection,
  original prepared-envelope compatibility, and one-time oversized preparation
  followed by identical-body/key retry after an uncertain provider response.
  Boundary-overhead injection is synthetic; real sender validation is unchanged.
  The source order remains unchanged and email totals/link/omission counts are
  asserted. Provider calls are mocked; no real email is sent.
- One new POST-index regression passed on marker-owned disposable local PG17.
  It verifies 15 reported indexes (six standalone), definitions and all validity
  flags, and proves `criticalIndexesApproved` rejects a missing initial-job index
  and a same-named nonunique replacement, then accepts the restored source index.
  Only this new native test ran (`--pattern 'Release 020 correction POST'`);
  the previously passed unrelated native checks were not repeated. The owned
  cluster was stopped by the harness.
- Affected JavaScript syntax and whitespace/diff checks passed. Exact inventory,
  unchanged Migration 020/installed migration and exclusion hashes were checked.

The earlier verification table is retained as reused evidence; the targeted
results above cover these corrections. Repeat review of these two findings:
**GO for committing the candidate scope**, with no remaining blocker from either
finding. This is not production installation, sending or activation approval;
all previously documented production prerequisites still apply.

## Exact candidate inventory (24 files)

1. `backend/supabase/release-migrations/020_guest_order_view_access.sql` — additive grants/outbox/recovery/control and restricted RPCs.
2. `backend/server/services/guestConfirmationService.js` — narrow internal delivery adapter; 017 default preserved.
3. `backend/server/services/guestOrderViewService.js` — independent access/recovery/worker orchestration.
4. `backend/server/services/guestOrderViewCrypto.js` — separate keys/proof/sessions and byte-budgeted version-2 templates with prepared-envelope compatibility.
5. `backend/server/routes/guestOrderViewsV1.js` — bounded, private public access/recovery transport.
6. `backend/server/routes/guestConfirmationOperationsV1.js` — protected Owner revocation.
7. `backend/server/index.js` — router and bounded existing-process worker lifecycle wiring.
8. `backend/.env.example` — disabled controls and empty key placeholders only.
9. `frontend/src/main.tsx` — earliest proof scrubbing import.
10. `frontend/src/App.tsx` — private isolated route and safe client-navigation bootstrap.
11. `frontend/src/services/guestOrderViewClient.ts` — memory-only proof and fixed same-origin API.
12. `frontend/src/pages/GuestOrderViewPage.tsx` — explicit redemption and minimal saved-order display.
13. `frontend/src/components/account/GuestOrderLinkRequestForm.tsx` — gated recovery form.
14. `frontend/src/components/account/AccountModal.tsx` — reuse signed-out My Orders entry.
15. `frontend/vercel.json` — private-page-only cache/referrer/CSP headers.
16. `backend/server/tests/guest-order-view020-native.test.js` — focused new SQL/service/HTTP/template checks.
17. `frontend/tests/guestOrderViewBrowser.test.mjs` — focused private-page/recovery browser coverage.
18. `backend/server/tests/checkout-v2-protected.test.js` — reviewed example fingerprint/scoped-header contract only.
19. `backend/server/scripts/backend-test-selection.mjs` — register new native group exactly once.
20. `.github/workflows/backend-verification.yml` — exhaustive frontend counts increase by one; sequential execution unchanged.
21. `docs/GUEST_ORDER_VIEW_RELEASE020.md` — this runbook/checkpoint.
22. `docs/guest-order-view-release020-pre.sql` — read-only prerequisite/baseline inventory.
23. `docs/guest-order-view-release020-post.sql` — read-only source fingerprints/security, index definitions/validity and preservation inventory.
24. `backend/server/tests/test-orchestration.test.js` — required companion inventory guard: 79 backend files, 26 native files and exact 020 group assignment. This one-file scope addition was explained before editing; all prior enforcement remains.

Intentional exclusions remain byte-for-byte unchanged: existing
`PROJECT_CONTEXT.md`, `docs/FRAGRANCE_REQUESTS_RELEASE018.md`, root `vercel.json`
deletion, and excluded `frontend/tests/checkoutIntegration.test.mjs`. Installed
016/017/019 migration canonical checksums remain unchanged. No credentials,
session storage, actual environment files, logs or local evidence are included.
No staging, commit, push, deployment, production SQL or activation occurred.
