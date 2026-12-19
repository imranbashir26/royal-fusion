# WhatsApp order confirmations — Release 019 local candidate

19 December 2026. Implemented against the actual local `main` checkout at
`eaf406acce5e05de12c98b929918b614b2abd096`. No cloud ZIP was applied. No production
access, migration installation, real pairing/message, ordering/dispatch activation,
commit, push or deployment was performed. All activation layers remain disabled.

The supplied five-page Baileys guide was read as reference material. Its Next.js
assumptions and development multi-file auth example were adapted to the existing
Vite/React/Express application and production database-backed auth guidance.
Processing, shipped, delivered-order and cancellation notifications are deferred.

## Checkout and durable identity

The optional unchecked checkbox consents only to one order receipt at the supplied
number. It explicitly excludes marketing. `whatsappConsent` is strictly boolean;
the existing durable/deep-frozen attempt preserves both values across reloads and
retries. Historical attempts retain the property's absence and original transport.

Explicit new requests call `whatsapp_checkout_019`. It calls the existing V1/V2
checkout in the same PostgreSQL transaction, locks the saved order, records consent
and, only for opted-in orders, freezes a whitelisted saved order/item/component
snapshot in one unique notification. Any intent/audit failure rolls back order,
stock, payments and the independent Release 017 email intent. A matching replay
returns the same receipt. Changed explicit consent or commerce payload conflicts.
Historical committed attempts cannot opt in retrospectively; there is no backfill.
Omitting consent on a legacy request cannot overwrite recorded consent.

The original checkout RPC bodies/ACLs, quote/token retirement, inventory, payment,
guest claim and encrypted Resend outbox are unchanged. No network request happens
inside checkout or its transaction. Once committed, gateway failures touch only the
new WhatsApp tables. An existing database pause does not suppress consent capture.

**Install 019 before deploying this frontend/backend pair.** Even explicit false
uses the wrapper. Missing schema fails closed before checkout commits, without a
non-atomic fallback. Existing commercial ordering gates remain unchanged.

The formatter uses only frozen saved name, order number/date, products/sizes/units,
pack components, total, payment method and delivery details. It retains the total
and delivery footer within a 4,000-character single-message limit, abbreviating a
large product list with an explicit omission count. It never reads claim material,
catalogue prices or browser totals, and distinguishes order receipt from payment
verification. Prepared recipient/text cannot be replaced on retry. Domestic Pakistan
mobile numbers are normalized to +92; other numbers require an international form.
Unusable/non-WhatsApp numbers fail the notification without changing the order.

## Worker and evidence model

The persistent `whatsapp-service` workspace polls PostgreSQL through narrow
service-only RPCs. It makes at most one send call per fresh committed attempt and
one worker cycle at a time. Competing workers use SKIP LOCKED and attempt fencing.
There is no Resend-like idempotency assumption for Baileys, including its message ID.

| State | Meaning / recovery |
| --- | --- |
| pending | Durable queued intent; paused automatic confirmations remain here. |
| sending | Unique attempt committed with a two-minute lease. |
| sent | `sendMessage` returned the expected outgoing key; not proof of delivery. |
| delivered | Matching outgoing message ID, recipient JID and delivery/read evidence. |
| failed | Proven pre-send failure; only offline/transient pre-send failures are eligible for controlled retry. |
| uncertain | Send/begin response lost, timeout, or abandoned sending lease; never automatically resent. |

Recipient resolution precedes send authorization. The provider key is persisted
before sending, allowing later matching receipts to reconcile an uncertain result.
The transport and RPC have ten-second bounds. A lost begin response never authorizes
a send; a lost result leaves an uncertain lease. Early receipts cannot be downgraded
by a later result. Stale attempts cannot mutate a replacement attempt.

Eligible retries require Owner admission, current revision and a 60/120/180-second
not-before delay. There are at most four attempts total, and identity/content/budget
never reset. Retries are deliberate Admin actions, not unattended resend loops.
Invalid snapshot/recipient failures and uncertain jobs have no resend control.
Expiry-to-uncertain maintenance runs on enabled worker polls even when automatic
confirmations are paused. With the worker stopped, history can retain a stale
`sending` row until maintenance resumes; the UI does not invent a delivery result.

## Owner Admin and server boundary

`/admin/whatsapp` uses canonical Owner/wildcard visibility and server enforcement.
The API reuses real cookie restoration, Admin/MFA authorization, CSRF, Origin checks
and recent authentication for **every** action, including private QR disclosure.
Read endpoints expose actual connection/worker status and paginated database totals,
counts and safe results, without message bodies, recipient PII or credential material.
Gateway status failures show unavailable rather than a guessed connection.

Connect/reconnect, disconnect, temporary private QR, enable/pause and revision-fenced
eligible retry controls are implemented. The fixed test is queued durably, addressed
only to the connected account itself and has fixed non-order text. Its stable action
UUID survives an uncertain request retry; there is no arbitrary send endpoint.
SQL independently rechecks the active canonical Owner for history and changes.
Every privileged operation has mandatory transactionally recorded audit evidence.
QR stays in page memory, expires after 45 seconds, and is cleared on state change or
navigation; no QR/auth data enters Git, ordinary logging or browser persistence.

The Express API proxies only fixed gateway operations with a server-only bearer
secret. It rejects remote HTTP, redirects, credentials in URLs, malformed/oversized
responses, and raw provider errors. The gateway binds loopback; authenticated routes
reject browser Origin headers, enforce request/rate limits and return sanitized
errors with no-store headers. Publish it only behind a private HTTPS reverse proxy
with access restricted to the API host. The existing site's public health endpoint
does not expose session/QR data.

## Session storage and hosting requirements

Baileys **7.2.4** was checked against the live npm registry before locking; its
installed exports/types and an offline import smoke verified `makeWASocket`,
`BufferJSON`, `initAuthCreds`, `generateMessageIDV2`, messageId options and delivery
event/status APIs. The lock includes registry integrity. Current references:
[authentication](https://baileys.wiki/docs/intro),
[session management source](https://github.com/WhiskeySockets/docs/blob/main/authentication/session-management.mdx),
[Baileys](https://github.com/WhiskeySockets/Baileys),
[npm release](https://www.npmjs.com/package/@whiskeysockets/baileys/v/7.2.4).
Production uses custom SQL auth state, not `useMultiFileAuthState`.

Use a persistent Node 22.20+ or Node 24 host with process supervision, automatic
restart, outbound WhatsApp access, locked dependencies, and private HTTPS ingress.
Install at repository root with
`npm ci --workspace @royal-fusion/whatsapp-service --include-workspace-root=false --omit=dev --ignore-scripts --no-audit --no-fund`,
then `npm start --workspace @royal-fusion/whatsapp-service`. Do not change the existing
Belmo API command, Vercel routes or root deletion to host this service.

`whatsapp-service/.env.example` documents separate host variables. Runtime deliberately
does not auto-load a local .env. Provide protected values via the host secret manager.
Never set VITE variables for the gateway secret, database login or encryption key.

Credentials and Signal keys are AES-256-GCM encrypted before SQL writes, with row-name
AAD and fresh nonces. Buffer/protobuf formats use installed Baileys serializers;
key batches commit before resolving and credentials writes serialize. The encryption
key is exactly 32 bytes, held outside PostgreSQL. Invalid/missing keys fail closed.
Back up the auth database and its matching key privately, test restoration, and retain
the original key for all saved rows; no implicit rotation or plaintext fallback exists.

`whatsapp_private.auth_state` is outside exposed API schemas, has RLS and starts with
no application grants/policies. In a separately authorized hosting step, provision
a dedicated non-superuser LOGIN with no role memberships, CREATEDB, CREATEROLE or
BYPASSRLS. Grant only CONNECT to this database, USAGE on `whatsapp_private`, and
SELECT/INSERT/UPDATE/DELETE on that table, with a table RLS policy for this dedicated
role using/checking true. It needs no public table or commerce RPC privileges. For
example, after securely provisioning `royal_fusion_whatsapp_auth`:

```sql
-- Hosting operator template only; not executed by the application or migration.
GRANT USAGE ON SCHEMA whatsapp_private TO royal_fusion_whatsapp_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_private.auth_state TO royal_fusion_whatsapp_auth;
CREATE POLICY whatsapp_auth_gateway_019 ON whatsapp_private.auth_state
  TO royal_fusion_whatsapp_auth USING (true) WITH CHECK (true);
```

The runtime rejects privileged logins. Use a **direct dedicated connection**, not a
transaction/session pooler: a PostgreSQL session advisory lock protects the single
auth session for the process lifetime. A second instance fails before opening a
WhatsApp socket. Database loss halts the socket; ownership is checked again before
sending. Remote database TLS validates certificates and URL SSL overrides are denied.
For the outbox's separate REST client, supply the existing server-only Supabase
service-role credential; only three new public RPCs have EXECUTE, with no new direct
service-role table rights. Restrict host/secret access accordingly.

Existing valid auth is restored on startup. Temporary disconnects reconnect at
1/2/4/8/16 seconds, at most five consecutive attempts. Replaced sessions stop.
Logout clears auth and requires fresh Owner QR pairing. Offline logout can be
unconfirmed remotely; inspect Linked Devices and unlink there when required.

Monitor connection/reconnect count, worker state, queue ages/state counts, failures,
uncertain outcomes, database/auth availability and process resources using private
monitoring. Do not log raw library exceptions, incoming message bodies, session rows,
request headers or QR images. Library logging is silent; no incoming content handler
or history synchronization is enabled.

## Proposed migration, verification and recovery

`backend/supabase/release-migrations/019_whatsapp_order_confirmations.sql` is additive
and **unapplied outside disposable fixtures**. It adds three private-by-ACL/RLS public
tables, one non-exposed auth table, three service-only definer RPCs and three owner-only
invoker helpers. It strips inherited custom creation grants without changing existing
default ACLs. No browser policies or direct service-role table grants are added.

Before separate installation, independently review the exact file/hash and run
`docs/whatsapp-release019-pre.sql` read-only. Require PG17/postgres, installed
prerequisites and no 019 object collisions. Save inventories privately and quiesce
affected writers during the approved window. Execute the whole migration once;
never edit/rerun prior migrations or apply fragments. Run the read-only POST and
compare its old functions/tables/policies/triggers/defaultAcls to this PRE exactly.
Require four RLS tables, six correctly owned/narrow functions, disabled control and
zero initial notification/consent/auth rows. New FK internal triggers are expected.

If installation fails, verify complete transaction rollback. If installation succeeds
but no new rows/actions exist, separately review dependency-ordered removal of only
019 objects; never CASCADE or delete audit history. Once any consent/message/auth row
exists, prefer pausing/quarantining and preserving evidence. Stop gateway and API
activation, reconcile sending/uncertain jobs, and retain snapshots/session key/rows.
Never reset state to pending, create another event ID, recreate an order, alter
inventory/payment, or retry an uncertain message. A confirmed later provider receipt
can reconcile the saved provider identity. Otherwise retain uncertainty for review.

A frontend rollback must not drop this storage. Keep the compatible API/wrapper
available for explicit saved attempts already in browsers until those attempts are
resolved. Keep paused queued intents durable and review any backlog before enabling;
enabling can send all eligible consented pending orders, including orders captured
while paused. No old order is backfilled by the migration.

## Remaining authorized-pairing/activation steps

1. Accept the local candidate and independently review migration/security/source pins.
2. Separately authorize installation with PRE/POST/recovery evidence and session-role
   provisioning, protected encryption/API secrets, backup/restore and host networking.
3. Deploy the compatible application and persistent gateway with worker and database
   automatic confirmations paused. Ordering/Resend/guest-linking controls stay as-is.
4. Authorize a real Owner Linked Devices QR pairing and restart/session-restoration
   check. Verify connected phone and session ownership. No such check was done here.
5. Separately authorize the fixed self-test and real-recipient delivery acceptance,
   including receipt evidence, then worker enablement and the Admin enable action
   after backlog review. Verify monitoring and pause/recovery procedures.

Local simulation is not proof of real account compatibility, live delivery, provider
protocol uptime, end-to-end live TLS hosting or production Supabase/PostgREST behavior.
No such production acceptance is claimed. Existing account/policy retention rules
also apply to saved notification PII and backups; no retention deletion was added.

## Local verification and file inventory

See `WHATSAPP_RELEASE019_VERIFICATION.md` for exact final results, evidence locations,
initial failures/corrections, test boundaries and the complete changed-file inventory.
`WHATSAPP_RELEASE019_REVIEW.md` explains the single intentional protected-source
fingerprint update. It is not a bypass or an approval to deploy.
