# Release 017 — encrypted guest-order confirmation outbox

Updated application checkpoint, 7 December 2026 (Asia/Karachi). **Installed and
independently POST-verified per the Owner.** The guarded dispatcher/claim application
passed local acceptance; see `GUEST_ORDER_CLAIM_APPLICATION.md`. Dispatch and linking
remain disabled by default. The migration-preparation evidence below is history.
No live Resend setup, email, key generation or production mutation occurred here.

## Artifact and prerequisites

- Migration: `backend/supabase/release-migrations/017_encrypted_guest_confirmations.sql`.
- PRE: `docs/guest-confirmations-release017-preflight.sql`.
- POST: `docs/guest-confirmations-release017-post.sql`.
- Native coverage: `backend/server/tests/confirmation017-native.test.js`.
- Owned runner: `backend/server/scripts/test-confirmation017-disposable.mjs`.
- Approved architecture: `GUEST_ORDER_CONFIRMATION_DELIVERY_DESIGN.md`.

Migration SHA-256:
`b948dc2c16ee8ff1845f0e9a3cc7d47a70b5486a1f1fffedbe158c21951e5593`.
Any migration edit requires renewed review/fingerprinting. Release 017 is the next
unused number in the **release-migrations** stream; historical numbering is separate.

Owner evidence establishes installed Release 016, nine approved function hashes,
four functions/two evidence triggers, unchanged 45 table security configurations and
nine business fingerprints, and zero claims at that checkpoint. A service-role REST
schema discovery attempt in this task failed; no connected SQL or business reads
were used as a workaround. REST absence would not prove catalog absence anyway.
The fresh standalone PRE is mandatory before production installation. Require:

- postgres on PG17, READ COMMITTED installation, no unexpected outbox objects or
  overloads, correct nine Release 016 bodies/modes/ownership/search paths, original
  claim and immutable-audit guards, and no privileged browser-role inheritance.
- Existing canonical active Admin/wildcard relationships and postgres read/row-lock
  privileges for authorization/audit; no personal identities appear in diagnostics.
- A quiescent separately authorized installation window. The migration takes bounded
  NOWAIT locks and aborts on conflicts rather than racing affected order writers.
- Fresh complete PRE inventories for comparison with POST. This diagnostic defines
  its own existing-object fingerprint format; do not compare that hash literally to
  a different release's fingerprint algorithm. Compare the nine explicit 016 hashes
  to their approved constants and 017 PRE/POST inventories to each other.

The installed Release 016 file remains byte-identical at
`696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5`.
No historical or other release migration is changed.

## Exact new database surface

One postgres-owned table, `public.guest_order_confirmations`, with its native
composite row type, primary key, unique order/token-hash/provider-key identities,
restrictive FKs to `orders` and `guest_order_claims`, state/proof/lease/attempt/acceptance
constraints, due/expiry indexes and a partial unique key-ID/nonce index. Seven indexes
in total include the four uniqueness indexes. FK enforcement adds only the necessary
internal RI triggers/dependencies; these do not modify existing table ACLs or policies.

Three user triggers:

| Relation | Trigger | Event |
| --- | --- | --- |
| `orders` | `guest_confirmation_intent_017` | AFTER INSERT, row |
| `guest_order_confirmations` | `guest_confirmation_guard_017` | BEFORE UPDATE OR DELETE, row |
| `guest_order_confirmations` | `guest_confirmation_no_truncate_017` | BEFORE TRUNCATE, statement |

Eight callable RPCs, all postgres-owned SECURITY DEFINER, empty search path,
five-second lock timeout, `auth.role() = service_role` admission and trusted request
IDs matching `[A-Za-z0-9_-]{8,80}`:

| Signature | Contract |
| --- | --- |
| `guest_confirmation_lease_017(uuid,integer,text)` | Lease 1–10 due jobs for 120 seconds with a generation fence. Same live batch ID recovers a lost response. |
| `guest_confirmation_prepare_017(uuid,uuid,bigint,jsonb,text)` | Persist one structurally validated encrypted candidate; exact replay is read-only, replacement rejected. |
| `guest_confirmation_register_017(uuid,uuid,bigint,text)` | Require previously committed preparation; atomically invoke unchanged Release 016 issuance and record registration/audit. |
| `guest_confirmation_attempt_017(uuid,uuid,bigint,uuid,text)` | Record a bounded send authorization and immutable first-attempt time. Exact request replay does not spend another slot. |
| `guest_confirmation_snapshot_017(uuid,uuid,bigint,uuid,text)` | Valid-lease encrypted recovery read; non-null attempt additionally requires a prior committed attempt and live dispatch deadline. Never forward this response publicly. |
| `guest_confirmation_result_017(uuid,uuid,bigint,uuid,text,uuid,integer,text)` | Record accepted/uncertain/permanent result. Accepted message ID and credential purge commit together. Fenced exact result replay is read-only. |
| `guest_confirmation_recover_017(uuid,uuid,bigint,text,uuid,text)` | Canonical Admin/wildcard admission locked FOR SHARE, revision protection; inspect, bounded resume, independently confirmed acceptance or abandonment. Sanitized output only. |
| `guest_confirmation_purge_017(integer,text)` | Process at most 50 eligible jobs: expiry/consumption/revocation purge and exhausted-window review. No arbitrary purge target or fresh proof. |

Eight owner-only SECURITY INVOKER helpers, empty search path, no application EXECUTE:
`guest_confirmation_service_017`, `guest_confirmation_dto_017`,
`guest_confirmation_audit_017`, `guest_confirmation_guard_017`,
`guest_confirmation_save_017`, `guest_confirmation_intent_017`,
`guest_confirmation_locked_017`, `guest_confirmation_refresh_017`.
Full signatures/definitions are in the migration and standalone POST diagnostic.

New-table RLS is enabled, FORCE RLS disabled, and no policies are added. **No table
privileges are granted to service_role, anon, authenticated, PUBLIC or custom roles.**
All non-owner inherited creation ACL entries on the new table/functions are explicitly
stripped without changing default ACLs. Only the eight RPCs receive service-role
EXECUTE; helpers receive none. Direct application SELECT/INSERT/UPDATE/DELETE/TRUNCATE
is denied. postgres remains the trusted release operator, as with Release 016.
Existing table/column grants, RLS, default ACLs, function definitions and triggers
remain unchanged except the explicitly added order-intent trigger/internal FK support.

## Enforced safety boundaries

Intent creation is token-free and belongs to the original checkout transaction. It
has one unique order identity and no backfill. Null/blank/invalid/overlength email,
registered orders, unsupported versions and ineligible dates skip intent creation.
The trigger does not introduce an email requirement. Current checked V1/V2 contact
validation is preserved: the V1-to-V2 bridge already rejects a blank checkout email.
Native tests distinguish that existing rejection from schema-valid phone-only order
rows, which the new trigger accepts without creating a claim intent. No checkout
validation was weakened to manufacture a phone-only checkout PASS.

Preparation accepts only seven encrypted-envelope fields; no recipient/raw token/body
input is stored separately. Ciphertext is 32–32768 bytes, nonce 12 bytes, tag 16 bytes,
format version 1, bounded key ID and lowercase SHA-256 digests. SQL validates envelope
structure and identity, **not AES correctness**: the encryption keys remain outside
the database. The later trusted dispatcher must authenticate/decrypt/verify AAD,
recipient, request digest and token hash before using it. Native fixtures use real
AES-256-GCM to verify byte-exact recovery; no production key is generated.

The server records `prepared_xid`; registration requires that transaction to be
different and already committed according to PG17 `pg_xact_status`. A same-transaction
prepare/register batch fails and cannot register an undurable token. Missing/aged-out
transaction status fails closed; it never generates or replaces proof. The same
prior-commit check protects attempt-to-dispatch sequencing. The prepared hash, envelope
binding, key ID, format, request digest, expiry and provider key cannot be replaced.

Commerce operations lock **order → outbox → claim** and recheck lease/time after
waiting. Lease-only SKIP LOCKED acquisition never subsequently waits on an order;
purge acquires order then outbox. No network operation occurs under database locks.
Same-hash registration is idempotent through Release 016; conflicting existing proof
is not rotated. Independent workers serialize preparation/registration and cannot
use an expired/superseded lease. Revision/lease generations never reset. A namespaced
transaction-scoped advisory try-lock serializes overlapping acquisition retries with
the same batch UUID; it returns `OUTBOX_LEASE_BUSY` instead of allocating extra jobs.
Different batch IDs still use SKIP LOCKED. Hash collisions cause a safe retry, not
cross-job ownership. No existing advisory-lock namespace or writer is modified.

The prior-commit gate applies to this guarded outbox registration path. Release 016's
original service-role issuance grant remains unchanged, as required. The future
trusted backend must route confirmation issuance through this path; privileged direct
016 calls are not retroactively prohibited by an unchanged installed RPC.

Dispatch slots: first send, then 1/5/30 minutes, 2/6/12/22 hours from the original
first attempt; at most eight durable attempt authorizations. A failed/crashed attempt
spends its slot. Caller must make at most one provider request per authorization;
SQL does not make or count external HTTP calls. Exact unknown begin-response recovery
does not authorize an additional send after a previous send was attempted. Retry-After
can delay a slot but cannot pass the earlier of original expiry and first-attempt +
23 hours. The dispatch read reserves a ten-second deadline margin. No fresh provider
key, attempt-budget reset, seven-day extension or replacement token is supported.

Acceptance requires a provider message UUID, is not proof of inbox delivery, and
atomically clears ciphertext/nonce/tag. Consumed/revoked/expired jobs also purge;
exhausted/unresolved jobs enter review, keeping encrypted proof only until terminal
resolution or original expiry. Cleanup is bounded and caller-driven, not a scheduled
database deletion service. A future worker must keep polling/draining due cleanup
and monitor backlog; no outage/backlog-independent purge-time guarantee is claimed.
Hash/evidence/audit rows remain. Backups/provider/mailbox retention boundaries from
the approved design still apply.

Every changed job state, lease, attempt and manual decision writes mandatory
`guest_confirmation.*` audit metadata in the same transaction: actual system/Owner
actor, request ID, event/order IDs, state, attempts, before/after revision and lease
generation. No raw proof, encrypted payload, nonce, hash, recipient or provider error
body enters audit/ordinary DTOs. Owner inspection is read-only. The snapshot RPC is
an explicitly secret-bearing **backend-only** interface; logging/HTTP serialization
controls remain mandatory application work.

## Focused verification

Use fresh output directories and run sequentially against the existing owned PG17
runner (port 59705). It verifies its marker, loopback address and data directory,
scrubs provider environment variables and stops its cluster in finally. The original
runner source, selection configuration and 10/15-minute bounds are unchanged.

```powershell
node backend/server/scripts/test-confirmation017-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --output "<fresh LF evidence directory>"
node backend/server/scripts/test-confirmation017-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --input-style CRLF --output "<fresh CRLF evidence directory>"
```

The fixture installs the approved checkout chain, Releases 013/014/015/016 and the
real verified-contact column locally. Held Media 012 is not activated. The migration
adds complete function definitions, with no multiline anchor patching; predecessor
and diagnostic hashes normalize CRLF to LF consistently.

Final native PostgreSQL **17.11** results:

| Final input | TAP passed | Failed / skipped / cancelled |
| --- | ---: | --- |
| LF | 30 | 0 / 0 / 0 |
| CRLF | 30 | 0 / 0 / 0 |

Counts include 29 named groups and the parent per run; these are repeated line-ending
variants, not 60 distinct commercial scenarios. The entire 590-check suite and
unrelated migration suites were not repeated. Both standalone diagnostics executed
successfully in the disposable environment. Native assertions verify all nine old
hashes, all 16 new hashes/security contracts and exact pre-existing object/data
preservation at installation, including custom default-grant stripping for both
ordinary and quoted role identifiers.

Coverage includes late installation rollback; unexpected-overload PRE rejection;
real V1/V2 guest checkout and replay; nullable-email trigger compatibility; mandatory
intent/audit rollback; disjoint and same-batch worker races; preparation races;
same-transaction preparation rejection; disconnected worker recovery; registration
and issuance/audit atomicity; lease expiry after a real order-lock wait; committed
attempt fencing; uncertain results; atomic acceptance/purge and exact result replay;
immutable proof/expiry/evidence; canonical Owner admission/revision checks and audited
reconciliation rollback; all eight slots, Retry-After and 23-hour exhaustion;
seven-day expiry, consumption and revocation purge; cross-customer history isolation;
five-type mixed carts, pack-parent/component stock behavior, shipping 200/5000, frozen
cancellation, bank verification and manual paid-cancellation restrictions.

Long time horizons use a fixture-only clock replacement in the **new local** function
definitions, with exact originals restored and final hashes rechecked. Production
SQL contains no clock override/GUC. A real wall-clock lock-wait test independently
checks expiry after blocking. Synthetic AES keys/tokens never leave local fixtures;
the encrypted-envelope recovery is tested using actual AES-256-GCM.

Evidence outside Git:
`C:\Users\DCS\AppData\Local\RoyalFusion\runtime\confirmation017-20261207\`:
`security-final-lf` and `security-final-crlf`. Both `native-result.json` files record
exit 0, complete TAP counts, successful cluster shutdown and complete cleanup.
Earlier development attempts are retained separately and excluded from final counts.
They exposed SQL parsing/canonical-base64 formatting issues and fixture expectations/
setup mistakes, corrected before these final runs. Assertions/deadlines were not
weakened. JavaScript syntax and scoped whitespace/diff checks passed. No application
source changed, so TypeScript/application builds were not required or run.

**GO for independent migration review only.** Production installation remains gated
on fresh catalog PRE/security review, protected recovery evidence, separate execution
approval and exact POST comparison. Local PG17.11 is not a claim of production17.6
execution. All existing services, configuration and release restrictions are retained.

## Installation and manual verification — not authorized/executed here

1. Independent review binds the exact migration SHA and POST function hashes. Obtain
   a fresh complete read-only PRE result as postgres; resolve any unexpected object,
   security/configuration/hash drift or incomplete inventory before installation.
2. Preserve PRE/recovery evidence outside Git with established restricted access.
   No unnecessary customer-data export is needed for this additive empty outbox.
   Separately authorize/quiesce affected writers and installation. Keep ordering,
   dispatcher, policy/SEO/media controls unchanged. Do not run historical migrations.
3. Apply the entire migration once. Any error aborts the single transaction; do not
   execute fragments, bypass prerequisites or change existing function definitions.
4. Execute the entire POST file, as postgres, in its REPEATABLE READ, READ ONLY
   transaction ending ROLLBACK. Require exactly 16 new functions, correct hashes/modes/
   ACLs, one safe new table, three exact enabled triggers, empty outbox and unchanged
   nine business fingerprints/existing-object fingerprint compared with this PRE.
   Fingerprints cap each inventory at 100,000 rows, report incomplete explicitly,
   and must never be treated as complete after truncation.
5. Do not invoke a production lease/prepare/issue/claim/send as a discovery test.
   Existing orders are not automatically backfilled. Outbox/provider activation,
   dispatcher integration and controlled delivery acceptance are separate steps.

PRE/POST emit one consolidated JSON cell, not customer rows or credential values.
They report effective ACLs, definitions, table shape, new-trigger identity and
authorization/audit prerequisites. Catalog-only probes never invoke a writer.

## Recovery and rollback

- **Installation fails:** verify the whole transaction rolled back and compare fresh
  PRE against saved evidence. Native late-failure tests cover complete restoration.
  Keep Release 016 installed and unchanged; do not rerun it as recovery.
- **Installed, no outbox work/claims issued:** after separately reviewed quiescence,
  a rollback may remove only the new order trigger, new outbox triggers, eight new
  RPCs/eight helpers and the empty new table, in dependency order. Do not use CASCADE,
  delete audit records or restore unrelated functions/privileges. This document is
  not permission to execute rollback SQL.
- **Any intent/prepared/registered/attempted job exists:** stop new dispatch, preserve
  encrypted rows and the protected keyring, and reconcile first. Do not drop storage,
  reset attempts/expiry, generate replacement proof, delete installed claim evidence
  or recreate an order. Any producer pause/removal requires explicit review so new
  committed orders do not silently lose their confirmation intent.
- **Provider acceptance uncertain:** keep the same proof/request/key only within its
  remaining budget/window. Afterward, Owner reconciliation may acknowledge independently
  confirmed acceptance or abandon/purge; it cannot send under a new key. Do not
  mistake an expired/revoked/consumed proof for recoverable purchasing authority.
- **Key unavailable:** restore the approved protected key. Missing GCM verification
  or unavailable transaction status fails safely; no plaintext support workaround.

No restart is needed for local migration review. A later application deployment/
worker activation will require separately approved configuration/reload and secure
delivery checks. Overall checkout acceptance remains FAIL until the missing
application workflow is implemented and accepted; this database release does not
enable ordering or any other release feature.
