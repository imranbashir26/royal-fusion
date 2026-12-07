# Minimal order-confirmation and guest-claim recovery design

Initial design: 6 December 2026; approved local database preparation checkpoint:
7 December 2026 (Asia/Karachi). **Architecture approved; production release is not
authorized here.** Release 016 is installed per the independently reviewed Owner
checkpoint and must remain byte-identical. Ordering and all other release restrictions
remain unchanged. No production queries, emails, credentials or business writes were
used to prepare this design.

## Recommendation and existing infrastructure

Add **one narrowly scoped encrypted confirmation outbox**, a transactional order-intent
trigger, guarded backend-only outbox operations and one bounded dispatcher inside the
existing Express service. Use the planned Resend Emails API through Node's existing
`fetch`, `crypto` and timers. No new npm dependency, queue vendor, separate service,
marketing feature, template-management UI or general-purpose notification framework
is required. One versioned, source-controlled confirmation template is sufficient.

Inspected sources: `PROJECT_CONTEXT.md`, `ROYAL_FUSION_PRODUCTION_BLUEPRINT.md`,
`ORDER_CHECKOUT_AND_INVENTORY_LIFECYCLE.md`, authentication implementation/API/branch
contracts, `GUEST_ORDER_CLAIMS_RELEASE016.md`, `CHECKOUT_FINAL_ACCEPTANCE.md`, current
V1/V2 order services/routers, customer account/history, session storage, environment
examples and historical/release SQL. The older context/lifecycle documents contain
superseded commerce details; they are evidence of the planned delivery boundary,
not authority to change current shipping, payment or checkout behavior.

There is no implemented order-mail dispatcher, encrypted credential store or delivery
queue to reuse. Session storage is purpose-specific and must not hold claim proof.
`guest_order_claims` stores immutable hashes/evidence and must not acquire ciphertext
in its audit metadata. Resend's environment-name scaffolding and Supabase Auth's
verification/reset emails are not custom confirmation delivery infrastructure.
These are repository findings; no uninspected deployed storage is assumed absent.

## Durable sequence and transaction boundaries

1. **Record intent with the order.** A new minimal AFTER INSERT trigger on `orders`
   inserts a token-free outbox intent for a new guest V1/V2 checkout. One unique
   `order_id` permits only this single confirmation event. It writes no plaintext
   email/body/token and calls neither Resend nor Release 016. The row is visible to
   workers only after the existing order/payment/items/inventory transaction commits.
   An aborted checkout leaves no intent. Checkout idempotent replay does not insert a
   second order or intent. Existing orders are not automatically backfilled.
2. **Read a committed confirmation.** The existing trusted checkout completion hook
   may wake the worker, but is not the durable source of truth. The worker polls the
   outbox, so a crash after order commit and before the HTTP response/hook cannot lose
   the event. It validates the saved checkout/order identity and reads immutable
   receipt/contact snapshots, not browser-supplied order IDs or recalculated totals.
3. **Prepare and commit recoverable proof first.** Under a fenced lease, generate
   `randomBytes(32).toString('hex')`, yielding the approved 64-character lowercase
   token. Compute `SHA256(UTF8('rf:guest-token:016:' + token))`. Render the immutable
   minimal email request and encrypt it, including token and recipient, before
   persisting it. A compare-and-set changes the intent to prepared **in its own
   committed transaction before any issuance RPC call**. A lost preparation response
   is resolved by re-reading the canonical row; never overwrite it with a new token.
   Concurrent losers discard their never-issued candidates and adopt the winner.
4. **Register the already-durable hash.** A new guarded outbox operation locks order,
   then outbox row, validates the prepared lease/hash and calls the unchanged
   `issue_guest_order_claim_016(order_id, saved_hash, trusted_request_id)`. It records
   the claim ID/expiry and registered state in that same transaction. No external
   network call belongs in this transaction. Issuance/audit failure rolls back
   registration state, while the earlier encrypted preparation remains recoverable.
   An unknown response is reconciled from this row plus existing claim evidence;
   retry only the proven same-hash registration, never generate replacement proof.
5. **Dispatch only registered proof.** Before sending, verify the stored ciphertext
   authentication, token hash, matching claim and original recipient, remaining
   eligibility, lease and retry deadline. The fixed recipient is the original order
   email; customer profile edits or support requests cannot redirect it. Record an
   attempt and its first-send timestamp durably before the request. Send only the
   frozen request with the same provider idempotency key. Commit an acknowledged
   provider message ID and purge recoverable material together.
6. **Claim normally.** The future authenticated claim route hashes pasted proof and
   invokes Release 016 with trusted verified customer identity. The database still
   independently checks original-email ownership, expiry, replay and concurrency.
   Confirmation delivery grants no order access by itself. Existing account-modal
   registration/sign-in and My Orders will host the form; no fictional account URL
   or token-bearing link is introduced.

The intent insert is database work before order commit; a failed required insert
aborts that transaction rather than silently losing its intent. It is not an email
delivery attempt. **No failure after an order commits may roll it back, recreate it,
restore/deduct inventory, alter payment, or turn a known successful receipt into a
checkout failure.** Provider/key/worker outages leave a valid order and pending intent.

## Minimum proposed storage and database surface

A separately reviewed new release migration is genuinely necessary. Release 017 is
now prepared/tested locally as described in the checkpoint below; no production SQL
has been executed. Release 016 and historical migrations remain unchanged.

One table, proposed `public.guest_order_confirmations`:

| Fields | Purpose |
| --- | --- |
| `id`, unique `order_id` FK, creation/update timestamps, fixed template version | One durable intent per guest checkout; no general event/payload API. Use restrictive deletion, not cascading destruction of evidence. |
| `state`, `expires_at` | Intent/prepared/registered/retry/accepted/review/expired/suppressed state. Expiry is always order creation + seven days. |
| `ciphertext`, `nonce`, `auth_tag`, `key_id`, encryption format version, request digest | Only encrypted immutable token/recipient/request. Null before preparation and after purge. Bound size, nonce/tag lengths and valid state combinations. |
| `token_hash`, `claim_id` | Bind the canonical prepared proof to Release 016 without changing its storage. Sensitive backend-only fields, never logs or Admin DTOs. |
| `lease_id`, `lease_until`, lease generation/revision | Crash recovery, compare-and-set and stale-worker fencing. |
| `attempt_count`, `next_attempt_at`, `first_attempt_at`, immutable provider idempotency key | Bounded durable retries across restarts/instances. |
| `provider_message_id`, acceptance/purge timestamps, sanitized result category, correlation IDs | Reconciliation and non-secret operational evidence. No raw provider errors, HTTP bodies or addresses. |

Use indexes on due state/time and order identity; unique provider idempotency key.
Canonical payload/hash/recipient binding cannot be replaced after preparation. The
table has postgres ownership, RLS, no PUBLIC/anon/authenticated rights or policies
allowing reads, and explicit service-role permissions restricted to the needed new
operations. No existing table ACL or RLS is broadened.

Proposed SQL surface, with final signatures reviewed alongside the migration:

- A narrow intent trigger function and one new trigger on `orders`; no changes to
  existing checkout, snapshot, claim, payment or fulfillment function bodies.
- Lease/due-work operation: bounded `FOR UPDATE SKIP LOCKED` selection, expiry/purge
  processing and reclaim of expired leases. It does not call external services.
- Prepare operation: save encrypted proof once using lease/revision checks; return
  only the canonical backend record needed to recover an uncertain response.
- Register operation: atomically call installed issuance and acknowledge registration.
- Attempt-result operation: record attempts/retry/acceptance/review, fenced by lease;
  acceptance and credential purge are atomic. The same restricted operation supports
  an Owner-authorized terminal review/purge, with trusted actor admission and audit.

New routines require controlled empty search paths and explicit EXECUTE revocations
despite permissive function defaults; service-role execution only. Use invoker mode
where new-table privileges suffice. The trigger must work under the existing trusted
checkout executor without granting browser access. Audit required state transitions
and manual decisions using existing immutable audit storage, not a second audit table.
Audit only event/order IDs, state, request ID, system/actual actor and sanitized keys;
never impersonate an Owner for background work or include credentials/recipient data.

Any routine touching commerce acquires locks **order → outbox → claim**, compatible
with Release 016's order → claim ordering. Lease-only transactions acquire/release
outbox locks without then waiting on an order. No network request holds database locks.
The disposable migration tests must prove trigger compatibility, default ACL handling,
strict state transitions, lease fencing, audit rollback and unchanged installed hashes.

## Encryption, keys and deletion

Use Node AES-256-GCM, a dedicated random 32-byte key and a fresh cryptographic 12-byte
nonce for each encryption. Persist the 16-byte authentication tag. Authenticated
associated data binds format version, event ID, order ID, token hash, exact expiry and
template version, preventing ciphertext substitution between orders. Encrypt the
complete frozen Resend request rather than separately persisting token-bearing HTML,
text, recipient, substitutions or error dumps. Keep the serialized request small
(proposed 32 KiB cap); this confirmation needs order number, frozen total/payment
summary, proof, expiry and support instructions, not invoice attachments.

Keys are server secrets outside Supabase, Git, Vite and backups of application data;
do not reuse session/CSRF/JWT keys. A versioned keyring supports rotation: new jobs use
the active key; retain older keys only while required for outstanding ciphertext and
the approved recovery/backup lifecycle. Missing keys or GCM/hash failures stop that
job and alert the recovery operator; they never cause a replacement token. Key-loss
recovery is restore of the protected key, not rotation of the installed claim.

Null ciphertext, nonce and tag transactionally once Resend acceptance is durably
acknowledged; also purge on observed consumption, revocation, expiry or explicitly
authorized abandonment. A bounded sweep runs on every worker cycle even if sending
is paused, with a proposed maximum one-minute healthy-worker purge lag. A claim
success can request the same cleanup; the sweep repairs a crash between claim and
cleanup. If the worker is down, purge waits until recovery; do not promise autonomous
deletion during outages. Never delete Release 016 hash/evidence/history/audit rows.

Clear temporary buffers best-effort; JavaScript cannot guarantee instant heap erasure.
Disable body capture, heap/core dumps and credential-bearing diagnostic artifacts in
the worker environment. Database ciphertext can persist in backups until their approved
retention expires; ordinary row purge is **not** per-record cryptographic erasure.
Do not destroy a shared historical key while another live job requires it.

This is exclusive email disclosure, not a claim of end-to-end encrypted email.
Resend and the recipient necessarily process the proof in the message body. Provider
message retention and recipient copies are outside application purge. Resend currently
documents 30-day email/log retention on standard plans and no individual-email deletion
API; early removal requires contacting support. Owner acceptance of that exposure and
the applicable backup/key retention is a release prerequisite. If “no plaintext
storage” means no readable provider/mailbox copy, ordinary confirmation email cannot
meet it. [Resend retention documentation](https://resend.com/security/gdpr).

## Email, retries and uncertain outcomes

Use one fixed plain-text/escaped-HTML confirmation. Put the token only in its body
for manual copy/paste; never in a subject, URL/query/fragment, QR code, attachment,
header, tag, analytics field, webhook body stored by Royal Fusion, or public receipt.
Instructions direct customers to open the storefront, verify/sign in using the
original email, then open My Orders and paste the proof. Sign-in/registration do not
persist it across redirects. Preserve the seven-day deadline without promising a new
seven days after delivery. No marketing, click/open tracking or dynamic template UI.

Use `order-confirmation/<event-uuid>/v1` as the fixed provider idempotency key, never a
token, email or checkout request ID. Freeze the entire request before first send;
settings/template changes do not change a pending request. Resend documents a 24-hour
key window and requires the same request body. Therefore automatic retry stops at
the earlier of expiry and **23 hours after the durably recorded first attempt**;
do not renew that timestamp after a crash. [Resend idempotency contract](https://resend.com/docs/dashboard/emails/idempotency-keys).

Proposed bounds: one active dispatch per process, ten due rows per poll, 15-second
poll interval, 120-second fenced leases, 10-second provider timeout, no overlapping
polls and at most eight total attempts. Retry slots measured from first attempt are
0, 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours, 12 hours and 22 hours, with
bounded jitter. Honor `Retry-After` without crossing the deadline. Every send consumes
an attempt, including a crash/timeout. Reclaim only expired leases and always reuse
the same encrypted token/request/key. The provider's own delivery retries are not
new application sends.

| Outcome | Required behavior |
| --- | --- |
| Crash before encrypted preparation commits | Token never registered/sent; resume the intent. Discard uncommitted candidate bytes. |
| Lost prepare/register response | Re-read canonical job/evidence. Recover the same prepared token; never make a second order or rotate proof. |
| Crash after registration, before send | Lease expiry resumes registered job from its encrypted request. |
| Provider 2xx with valid message ID | Record accepted, not delivered; atomically purge recoverable request. No resend. |
| Provider accepted but response/ack lost | Repeat exact request/key only within the bounded idempotency window. Replayed response is acknowledged normally. |
| Network timeout, 5xx, 429 or concurrent-idempotency conflict | Treat acceptance as potentially uncertain; bounded same-request retry only. Never log provider text. |
| Definite invalid request/auth/domain or changed-payload conflict | Stop automatic sends; retain protected evidence for Owner review, with no silent payload/key change. |
| Retry budget/window exhausted with unresolved outcome | Mark review required. No automatic send under a fresh key, even if the seven-day claim remains valid. |
| Used/revoked/expired claim | Suppress pending sends and purge owned ciphertext; never extend expiry or delete claim evidence. |

Require enough time for the bounded request before the applicable send deadline;
recheck lease ownership and absolute deadlines immediately before starting fetch,
with no asynchronous work between that final check and dispatch.

There is no atomic transaction across PostgreSQL and Resend, and no claim of globally
exactly-once email. Within the provider window, stable keys suppress duplicate sends;
outside it, safety takes precedence over automatic recovery. Two workers or a lease
expiry may attempt the same request but must not produce a new logical send. Check
claim eligibility immediately before dispatch; consumption can still race a provider
call already in flight, so a late email may contain already-consumed proof, which the
claim RPC rejects. Receipt of email is not proof that an unconsumed claim still exists.
Arbitrarily long process suspension or network delay past the provider's retention
window also prevents an absolute duplicate-email guarantee; the one-hour margin is
an operational bound, not a distributed exactly-once proof. A duplicate email cannot
issue new proof, change ownership twice or recreate an order.

No webhook is needed for this minimum version: accepted is not inbox delivery, and
bounces/loss are reviewed in Resend by the authorized operator. Do not build a general
delivery-status system or log message bodies to diagnose them.

## Narrow recovery procedure

Provide only a narrow Owner-authorized recovery command/operation using existing
server authentication and trusted actor conventions, with sanitized status output
and transactional audit. Do not add a raw-token inspection endpoint, arbitrary SQL
console, new Admin module or recovery action that returns plaintext proof.

The existing authorized Owner/recovery operator inspects only event/order IDs,
sanitized state, timings and provider message ID. Use the Resend dashboard to resolve
provider acceptance when necessary; do not broaden the backend API key to full-access
merely for recovery. Never copy proof into tickets, chat, screenshots or logs.

Retry a live recoverable job only under its original immutable request/key and
remaining attempt/window limits. Accepted email has no retained application proof
for later resending. If receipt is uncertain beyond the provider window, or accepted
mail cannot be found by the customer, stop for manual reconciliation; this minimal
design does not promise automatic redelivery or account transfer. No replacement
token or direct claim-table edit is permitted. Any future intentional resend/ownership
recovery outside these bounds needs separate explicit design/authorization. Unresolved
jobs retain encrypted proof only until the earlier of terminal decision, consumption,
revocation or the original seven-day expiry. Purge then; the order remains valid.

## Configuration and approval prerequisites

Names below are **proposed**, except existing `RESEND_API_KEY`, existing Supabase
server configuration and existing `ENABLE_GUEST_ORDER_LINKING`. No values were read
or changed and no new secret was generated.

| Setting | Required decision/configuration |
| --- | --- |
| `RESEND_API_KEY` | Server-only sending-access key restricted to the approved sending domain. No key-management/full-access token in the application. |
| `ORDER_CONFIRMATION_FROM` | Owner-approved sender on a verified owned domain/subdomain. No invented sender or use of the Vercel domain as a mail domain. |
| `ORDER_CONFIRMATION_REPLY_TO` | Confirm the monitored approved support mailbox; never infer delivery authorization from its public address alone. |
| `ORDER_CLAIM_ENCRYPTION_KEYRING_JSON` | Protected key-ID → base64 32-byte AES keys map; separate managed secret and access-controlled recovery copy. Never a public/frontend setting. |
| `ORDER_CLAIM_ACTIVE_KEY_ID` | A validated key ID in that keyring. No generation or insecure fallback on startup. |
| `ORDER_CONFIRMATION_WORKER_ENABLED` | New fail-closed control, initially false. Enabling dispatch requires separate authorization and valid existing guest-linking control; key presence alone enables nothing. |
| Existing trusted canonical origin | Reuse validated server origin based on the existing `CLIENT_ORIGIN` contract. No new domain variable or browser/Host-derived email destination. |

Resend requires a verified owned sending domain. Confirm DNS verification, From and
Reply-To, account quota/rate limits, sending-access/domain scope, disabled open/click
tracking and enforced transport encryption for sensitive confirmations (unsupported
recipient transport fails delivery rather than weakening protection). Account/domain
state was not authenticated or verified here. [Verified domain requirements](https://resend.com/docs/dashboard/domains/introduction),
[restricted API keys](https://resend.com/docs/api-reference/api-keys/create-api-key).

Original approval/release checklist (architecture, encryption, recovery, retry and
retention boundaries have since been approved by the Owner; operational provisioning
and production execution remain separate):

1. Approve this one-event outbox scope, transactional intent trigger and guarded
   operations; authorize local preparation/testing of a separate migration. Obtain
   read-only deployed evidence confirming new-object absence and prerequisites before
   numbering/preparing it. Never alter installed Release 016 or existing table grants.
2. Confirm the sender, reply mailbox, verified Resend domain/account and restricted
   key provisioning. Approve the fixed confirmation copy and body-only proof handling.
3. Approve key custody/rotation/recovery and the documented application, database-backup
   and email-provider retention boundaries. Ordinary email processing is an explicit
   recipient/provider disclosure, not a no-copy guarantee.
4. Approve retry budgets, expiry, purge timing and the stop/manual-review behavior
   after the provider idempotency window. No automatic replacement or seven-day extension.
5. Confirm the existing backend can run periodic work reliably across restarts; paused
   or sleeping hosting delays dispatch/purge and cannot guarantee prompt confirmation.
   Durable rows survive restarts without a second hosting service. No hosting change
   is assumed authorized. Future alerts/status expose no proof or customer address.
6. Separately review and install the new migration only after disposable crash,
   concurrent-worker, lease, encryption/tamper, audit, retry-window and checkout
   regressions pass. Then authorize application integration/isolated mail-provider
   fixtures, followed by any separately approved controlled delivery verification.
   Actual sending, ordering or other release activation is not authorized by this design.

The initial design phase used only repository/provider-document inspection and
document/preservation validation. The following checkpoint records the subsequently
authorized local migration work; no application dispatcher or live delivery exists.

## Approved local outbox migration checkpoint — 7 December 2026

Prepared `backend/supabase/release-migrations/017_encrypted_guest_confirmations.sql`,
SHA-256 `b948dc2c16ee8ff1845f0e9a3cc7d47a70b5486a1f1fffedbe158c21951e5593`.
See `GUEST_ORDER_CONFIRMATIONS_RELEASE017.md` for all signatures, exact privileges,
standalone PRE/POST instructions, verification evidence and recovery procedure.

One encrypted table, one transactional intent trigger plus two new-table evidence
guards, eight guarded RPCs and eight private helpers implement this database scope.
Service_role has RPC execution only, with no direct outbox table access. Registration
uses unchanged Release 016 after a server-recorded preparation transaction is proven
committed. Attempts also require prior commit before a dispatch read. Prepared proof,
original expiry and provider key remain immutable. Lease generations and a same-batch
advisory try-lock protect concurrent workers. No networking takes place inside SQL.

Native PG17.11: **30/30 TAP checks with LF and 30/30 with CRLF**, zero failures,
skips or cancellations in both final runs. They include affected checkout regression,
fault injection, multi-connection locking, all retry/expiry boundaries, Owner-only
reconciliation, audit rollback and unchanged old hashes/ACLs/RLS/data inventories.
Both owned clusters shut down and cleaned up. Long-horizon clocks exist only in
isolated tests; production routines have no time override. JavaScript syntax and
scoped diff/whitespace validation passed; no application build was needed.

The trigger skips ineligible email without affecting that order insert. Current
checked checkout already rejects blank email in its V2-backed validation; that
existing rule was preserved, not recast as successful phone-only checkout. Native
tests separately verify schema-valid nullable/blank/invalid-email orders skip intent.
The outbox registration path enforces durable proof; the original trusted service-role
016 issuance RPC remains callable and unchanged. Future application integration must
use the guarded outbox path rather than issue proof directly.

Only local artifacts were prepared. Read-only REST discovery failed; fresh standalone
production PRE is still mandatory before separately authorized installation. No
production SQL, records, Resend setup, real emails, production keys, application
dispatcher, service restart or release activation occurred. **GO for independent
migration review; not live delivery or final checkout PASS.** The 590-check suite
and unrelated migrations were not retested. Ordering, policy/SEO/media controls and
intentional working-tree exclusions remain unchanged.

## Application completion — 7 December 2026

The Owner confirms both SQL releases installed and independently POST-verified.
The approved dispatcher/claim application is now implemented and locally accepted;
`GUEST_ORDER_CLAIM_APPLICATION.md` records the exact contracts and actual results.
Encrypted preparation/registration, fenced durable recovery and new-attempt retries,
cleanup, verified-customer claiming/My Orders and restricted Owner operations reuse
the installed architecture. No schema or dependency was added in this phase.

Final affected verification: 43 backend checks, 12 native application/auth checks,
16 frontend contract checks and 7 browser checks passed (78 total, no failures/skips/
cancellations). TypeScript and the production build passed; scoped preservation
checks retain the approved SQL hashes and intentional exclusions. The old missing-
implementation blockers above describe historical preparation, not the current state.

Dispatch and linking remain disabled by default. No live sender/key setup, real
email, connected mutation, service restart or release activation occurred. Local
checkout PASS is separate from the still-held production delivery/ordering release.
