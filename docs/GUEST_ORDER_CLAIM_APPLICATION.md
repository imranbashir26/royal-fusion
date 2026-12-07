# Guest-order claiming and confirmation delivery — application acceptance

7 December 2026 (Asia/Karachi). **Local checkout PASS; live activation remains held.**
The Owner confirms Releases 016/017 installed and independently POST-verified.
No connected writer, real email or production SQL was used in this application task.

## Implemented contracts

The database's Release 017 trigger already creates confirmation intent inside the
committed checkout transaction. Pricing, inventory and order-creation services were
not changed. `GuestConfirmationService` uses the installed outbox RPCs; it never
calls original issuance directly or writes the outbox table through REST.

The backend generates the approved 32-byte random proof, hashes with the Release 016
prefix, and AES-256-GCM encrypts the complete frozen email request. Associated data
binds event/order identity, format/template version, token hash and original expiry.
Recovery authenticates GCM, key ID, request digest, original recipient, token hash,
order number, currency, total, payment method and exact rendered body before both
registration and dispatch. Original expiry is rendered canonically in UTC; mutable
payment status is explicitly its status at preparation. Keys never enter SQL.

Preparation commits before registration through the guarded wrapper; a read-back
authenticates the durable envelope. Each send needs a committed fresh attempt and
dispatch snapshot. A recovered sending job consumes a NEW authorization rather than
reusing an old one. Process-level permit tracking prevents duplicate fetches for an
authorization; SQL lease generations/attempt IDs protect across workers/restarts.
No provider request occurs inside a database transaction.

The worker has non-overlapping 15-second cycles, at most ten leased jobs and one
provider request at a time, bounded RPC/provider timeouts, and the installed eight
attempts/23 hours/original seven days limits. It uses a fixed Resend endpoint,
rejects redirects and sends byte-identical decrypted bodies with the immutable
provider key. A bounded 409 error-name read distinguishes permanent payload conflict
from concurrent processing; provider messages/bodies never enter logs or DTOs.
Malformed/unknown successes remain uncertain. No automatic mutation retries,
replacement proof, fresh provider key or renewed deadline are introduced.

Acceptance and credential purge remain atomic in SQL. An explicitly enabled worker
also runs bounded cleanup when sending is paused by linking/configuration/security
controls. A default-disabled worker makes no database/provider requests. Credential
or RPC-integrity failures stop sending for review. Fixed-category logs contain only
event/request IDs and safe codes. Provider/mailbox/backup retention and finite
idempotency limitations remain as approved; inbox delivery is never inferred.

### Customer HTTP/UI

- Protected `GET /api/v1/customer/order-claims` returns only the enabled capability.
- `POST /api/v1/customer/order-claims` accepts exactly `{claimToken}` in bounded
  1 KiB JSON. Existing Origin, verified customer session, CSRF and account admission
  remain enforced. Actor and request ID come only from trusted middleware.
- Limits: 10/hour per account/IP, 30/hour per IP and 5/day per hashed claim signal
  across accounts, following existing in-process rate-limit conventions. No claim
  is authorized by email/order number alone. SQL independently rechecks confirmed
  original email, active profile, ownership, expiry and single-use proof.
- Success returns an allowlisted owned-order summary from the existing history
  service. Invalid/expired/consumed/disabled/unavailable/uncertain failures are
  sanitized. Lost acknowledgement or post-commit read failure instructs the customer
  to check My Orders; it never retries a consumed claim.
- The existing registration/sign-in/account modal is retained. Email instructions
  direct the customer to My Orders with no token URL. The password-style code input
  is memory-only, cleared on submit/tab/unmount/account change, and protected against
  double submission and late cross-account replies. A session recheck precedes POST;
  proof is sent only in its JSON body with cookies/CSRF. Success refreshes My Orders.

### Minimal Owner recovery/status

`GET /api/v1/admin/order-confirmations` uses existing Owner/wildcard/MFA admission.
It returns only this process's worker flags, last cycle and at most ten observed
job summaries, explicitly not an authoritative backlog or inbox-delivery count.

`POST /api/v1/admin/order-confirmations/recovery` additionally requires Origin,
CSRF, recent authentication, a 10/minute limit and strict
`{id,revision,action,providerId?}`. Actions are inspect, bounded resume, independently
confirmed acceptance and abandonment. The installed SQL RPC independently verifies
canonical authorization/revision and records mandatory transactional audit. No
plaintext inspection, account transfer or new messaging Admin module exists.

Recovery needs a known event ID/current original revision. After process restart or
uncertainty, the approved recovery operator may need authorized read-only database
inspection for non-secret IDs/revisions. The application does not bypass the table's
SELECT restriction, silently rebase recovery or lease jobs for a status GET.

## Configuration and remaining release work

No live configuration was changed. Defaults remain
`ENABLE_GUEST_ORDER_LINKING=false` and `ORDER_CONFIRMATION_WORKER_ENABLED=false`.
Sending additionally requires approved protected values for `RESEND_API_KEY`,
`ORDER_CONFIRMATION_FROM`, `ORDER_CONFIRMATION_REPLY_TO`,
`ORDER_CLAIM_ENCRYPTION_KEYRING_JSON` and `ORDER_CLAIM_ACTIVE_KEY_ID`.
The keyring retains required historical keys; invalid configuration never generates
a fallback key. Sender accepts an address or `Royal Fusion <address>`.
The site link uses the shared trusted canonical origin, never a browser/Host value.

Live sender/domain/transport/tracking verification, key custody, separately approved
enablement and backend reload/runtime acceptance remain operational prerequisites.
They are not needed for isolated local acceptance. No dependencies were added.
Ordering, policy/SEO/indexing/media V2 restrictions remain unchanged.

## Actual verification

Modified existing application files: `backend/server/index.js`,
`backend/server/routes/customerAccountV1.js`,
`frontend/src/components/account/CustomerOrderHistory.tsx`.

New backend files: `services/guestConfirmationCrypto.js`,
`services/guestConfirmationService.js`, `services/guestOrderClaimService.js`,
`routes/guestOrderClaimsV1.js`, `routes/guestConfirmationOperationsV1.js`,
`scripts/test-guest-claim-application-disposable.mjs`,
`tests/guest-claim-application.test.js`, `tests/guest-claim-application-native.test.js`,
`tests/support/confirmationApplicationFixture.js` (paths relative to `backend/server`).

New frontend files: `src/services/customerOrderClaimsClient.ts`,
`src/components/account/GuestOrderClaimForm.tsx`, `tests/guestOrderClaims.test.mjs`,
`tests/guestOrderClaimsBrowser.test.mjs` (relative to `frontend`). Documentation:
this application guide and the updated checkout acceptance, Release016/017 and
approved delivery-design checkpoints. No SQL, dependency or environment file changed.

| Final group | Passed | Failed / skipped / cancelled |
| --- | ---: | --- |
| Backend application/crypto plus affected auth/default-disabled checkout | 43 | 0 / 0 / 0 |
| Native PG17.11 HTTP/delivery/claim plus existing customer-account regression | 12 | 0 / 0 / 0 |
| Frontend claim, auth and history contracts | 16 | 0 / 0 / 0 |
| Isolated browser claiming and My Orders regressions | 7 | 0 / 0 / 0 |

**78 checks passed**, including parent containers where emitted. The previous 590
checkout checks and completed migration suites were not repeated. Applying approved
SQL in the owned fixture is schema setup, not a production migration or suite rerun.
Providers, keys, accounts and emails are synthetic; no live Resend access was needed.

Native checks exercise actual checkout → encryption → registration → committed attempt
→ fixture email → purge → authenticated claim → owned history; unauthorized/inactive/
unverified/other-account/admin rejection, CSRF/Origin and cross-account signal limits;
expiry/tampering/replay/concurrency; lost prepare/register/attempt/result responses;
lost provider acceptance with the same request/key; unchanged financial/inventory
snapshots, cancellation and Owner revision/inspection controls.

Fixture tests verify authenticated-encryption/digest/recipient/hash failures, all
eight slots/23-hour/seven-day cleanup, provider conflict/error handling, no duplicate
send authorization and disabled/no-key startup. Browser tests cover code clearing,
no URL/storage exposure, double submits, history refresh, expiry/uncertain feedback
and narrow-screen layout. Native and browser resources closed cleanly.

Testing found and corrected an over-strict acknowledgement check that blocked a
legitimate retry when SQL released its lease. Eight-attempt and persistent-worker
recovery checks then passed. Fixture issues (a duplicate email against the real
uniqueness constraint and an extensionless Node import) were corrected without
weakening schema/security assertions. Earlier attempts remain separately recorded.

TypeScript and the frontend production build passed. The existing large-chunk build
warning is informational; no unrelated bundling changes were made. Scoped syntax,
diff and preservation checks passed. Release 016/017 SQL hashes remain approved:
`696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5` /
`b948dc2c16ee8ff1845f0e9a3cc7d47a70b5486a1f1fffedbe158c21951e5593`.

Evidence outside Git:
`C:\Users\DCS\AppData\Local\RoyalFusion\runtime\guest-claim-app-20261207\`:
`backend-final.log`, `native-accepted/native-result.json`, `browser.log`, `build.log`
and final preservation/results evidence. No local implementation blocker remains.
No production records, real email, live configuration, service restart, migration,
commit, push or deployment occurred. Local PASS does not activate customer ordering.
