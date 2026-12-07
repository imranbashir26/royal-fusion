# Store Settings Release 014

Current status — 5 December 2026: installed by the owner in connected Supabase; both post-migration diagnostics passed independent comparison against the approved baseline. The owner has confirmed authenticated Owner GET with a non-null revision and RELEASE_014_READY. Do not reapply this migration. The corrected SQL remains unchanged (SHA-256 ed54ee22666685dfe5d7c22317c57dbb8e8455b5002ddabdc4be06fdf2f8cdf5).

The approved six-tab Store Settings workspace now reuses the guarded adapter; see docs/STORE_SETTINGS_ADAPTER.md. Its additional authoritative shipping reader is protected/read-only and needs a backend restart. No connected mutations, configuration changes or restart were performed for the UI task.

The following architecture, preparation evidence, installation and recovery instructions are retained as the historical release record. References below to unapplied/local preparation describe that earlier phase, not the current installed state. No additional SQL execution or business mutation is authorized by these documents.

## Files and baseline

- `backend/supabase/release-migrations/014_revision_aware_settings_writer.sql`
- `docs/store-settings-release014-readonly-verification.sql`
- `backend/server/scripts/test-settings014-disposable.mjs`
- `backend/server/tests/settings014-disposable.test.js`

Release 014 is the next unused **release-stream** number after release 013. Historical
`migrations/014_tester_pack_fulfillment.sql` is a different stream and is not changed.
Historical `008_settings_projection_rpc.sql` is reference material, not an installation prerequisite.
Release 014 has no dependency on the held media Release 012 and does not authorize
applying it, enabling media V2 or replaying either migration stream automatically.

Baseline references: historical 001/002 for storage, policies and grants; release
001/003 for active single-admin authority and immutable audit; release 004 for
browser ACL hardening; release 005 for future table defaults only; releases 007/010
for authoritative checkout shipping/payment reads. The reviewed release fixture
does not install historical settings 008. Existing legacy service-role ALL table
privileges are preserved rather than normalized to the newer CRUD-only table pattern.

The owner confirmed four table baselines, absent writer/overloads, matching private/public
200/5000 display configuration, active 200/5000 standard shipping and both payment
methods enabled. Reconfirm the full read-only capture if those prerequisites change.

## Contract and implementation

Two new functions, owned by postgres, security invoker, empty search path:

```text
public.settings_snapshot_014() -> jsonb
public.update_site_settings_section(
  p_section text,
  p_patch jsonb,
  p_expected_revision jsonb,
  p_actor_id uuid,
  p_request_id text
) -> jsonb
```

Both deny EXECUTE to PUBLIC/anon/authenticated; only service_role receives EXECUTE
without grant option. They also require current_user=service_role AND auth.role()=service_role.
The writer verifies and share-locks the actor's active `admin`/wildcard assignment,
profile, role and permission records, matching the approved single-admin baseline.
The HTTP layer must independently authenticate the session, enforce RBAC/Origin/CSRF,
and bind actor/request IDs from trusted server context. Neither is client-controlled.

The snapshot reader returns current supported private fields, public rows and revision
from one statement snapshot. It excludes unknown private keys and private payment
metadata. It is **server-only**, not a new public endpoint: retain the existing backend
DTO whitelist/validation and never blindly forward its publicRows or revision payload
to unauthenticated clients. The public storefront must continue reading its approved
public projection. No additional table/column or global setting is introduced.

The opaque revision is `{site: <SHA256>, public: {seven keys: <SHA256 or null>}}`.
Fingerprints cover the complete private singleton and each approved public row,
including activation flags and unrelated legacy fields, without returning their values.
Timestamp canonicalization uses UTC, so time-zone changes do not invalidate an unchanged
token. Revisions are concurrency markers, not authorization credentials.

Writer sequence:

1. Validate service context, section, bounded request ID, revision shape and 32-KiB patch.
2. Verify/share-lock the active authorized actor. Lock singleton `site` FOR UPDATE,
   acquire SHARE ROW EXCLUSIVE on `public_site_settings` with NOWAIT, then lock
   existing approved public rows FOR UPDATE in deterministic key order. The table
   barrier protects missing and untouched keys against every ordinary INSERT/UPDATE/DELETE,
   including privileged SQL, until the caller transaction ends. If a competing DML
   transaction already holds a conflicting table lock, fail immediately with 40001 /
   RF_SETTINGS_PROJECTION_WRITE_CONFLICT rather than waiting while holding the singleton.
3. Compare the expected revision **after acquiring locks**, including inactive rows.
   Stale state raises SQLSTATE 40001 / RF_SETTINGS_STALE_REVISION before any DML.
4. Validate allowlisted keys, JSON types, lengths, PKR currency, UUID array syntax,
   phones/emails and a conservative safe-link subset. Derive projection internally;
   caller-supplied public JSON is not accepted. Full existing Zod validation remains required.
5. Shallow-merge the selected private object. Preserve unknown private fields,
   unrelated sections, payment metadata, method ordering and unrelated public keys.
   `contactReceiverEmail` is private-only. Public payments contain only supported names/booleans;
   unknown public payment structures fail closed instead of being erased or copied.
6. Choose each INSERT/UPDATE branch from the validated expected revision, never a
   fresh existence query. Update existing public values without changing `active`. An intentionally missing
   projection row is created active with only approved fields; the expected token must
   identify its absence. ON CONFLICT DO NOTHING plus stale rejection remains a
   defensive guard for unexpected same-transaction trigger insertions. A newly
   appearing row cannot be converted into an UPDATE target. No upsert overwrites it.
7. Advance the existing singleton timestamp monotonically (clock_timestamp or prior+1us),
   even for repeated calls in the same transaction. No-op requests leave records/revision/audit unchanged.
8. Require every untouched projection fingerprint to remain equal to the accepted
   base, including absent keys. Append a mandatory existing `admin_audit_logs` event in the SAME transaction.
   Audit failure rolls back private and public writes. Metadata contains section, key
   names and revision tokens, never setting values, contacts or payment instructions.
   Check the full revision again after audit insertion: unexpected trigger side
   effects roll back both settings and the inserted audit, rather than being acknowledged.
9. Return contractVersion, section, changed, new revision, updatedAt, auditId,
   requestId and affected public keys. A revision is committed only when the caller's
   transaction commits; an outer rollback also rolls back the audit and result state.

No blanket exception handler swallows database failures. Existing triggers/constraints
remain effective. A missing singleton or malformed existing selected section is rejected;
the writer never inserts/resets `site`, coerces legacy objects or resets other sections.

Shipping mutation is **entirely rejected**, including display-only shipping amounts and
copy, with 55000 / RF_SETTINGS_SHIPPING_MANAGED_SEPARATELY. Neither shipping table is
written. Future authoritative shipping administration requires separately reviewed
transaction, destination/rate ambiguity, RBAC, cache/quote and snapshot requirements.

### Concurrency boundary and trade-off

The earlier row-lock/ON-CONFLICT-only implementation was insufficient: an external
insert could commit after revision validation but before the existence SELECT and
become an UPDATE target; a final fresh snapshot could also silently acknowledge an
untouched new row. The revised table barrier closes both READ COMMITTED phantom windows.
Expected-state branching and revision checks add defense against same-transaction triggers.

The barrier is deliberately coarse for this small, low-frequency Admin configuration
table: all public-setting DML, including unrelated keys, serializes behind a successful
writer. ACCESS SHARE and ROW SHARE remain compatible at the table-lock level;
existing row-lock conflicts for `SELECT ... FOR SHARE` still apply normally.
Existing checkout follows singleton-then-public row order; that leading order is retained.
NOWAIT avoids a lock-upgrade wait against an external writer that might need the singleton.
Arbitrary unsupported reverse-order row-lock clients can still cause PostgreSQL to abort
a deadlock; errors must roll back and be reported, never bypassed or blindly retried.

Keep RPC transactions short. The barrier persists until COMMIT/ROLLBACK, not merely
until the function returns. An external insert can proceed **after** that commit;
its new value is intentionally absent from the earlier client's returned revision.
The next attempted save with that older token is stale. No client is told it has
seen external values that were never returned/read.

## Application compatibility — guarded adapter prepared locally

The guarded backend and minimal frontend revision transport are now implemented in
source; see `docs/STORE_SETTINGS_ADAPTER.md` for API contracts, shared validation,
read-only controls and focused adapter verification. No services were restarted and
Release 014 remains unapplied. The owner confirmed deployed authorization/audit
prerequisites have passed review; no connected database requests were made in the adapter task.

The backend uses `settings_snapshot_014()` and only the five-argument writer. GET
retains legacy table reads as an explicitly read-only fallback when the RPC is
unavailable; revision is null. It never creates a token or falls back to a mutation.
PUT requires `{patch, expectedRevision}`; actor/request IDs come only from authenticated
server context. The backend compares the validation snapshot with the original token,
then passes that original token to the transactional writer. No conflict retry, fresh
replacement token, post-save re-read or duplicate best-effort audit is performed.

The existing form retains edits/revisions across tab focus and failed requests.
Sequential section saves advance only after valid acknowledged results and clearly
report partial completion. Authorization loss clears protected state and refreshes
the session. Explicit reload/discard requires confirmation when edits exist.
Shipping and ineffective/unconnected settings are read-only; stricter shared rules
validate intentionally edited fields and merged effective content. No Admin redesign,
bank instruction fields, uploads, publication-state changes or ordering changes were introduced.

Activation still requires separately approved migration execution, post-migration
read-only verification and loading the prepared backend application code. Until then
both new and older backend responses keep the frontend read-only without fabricating revisions.

## Controlled installation and read-only verification (historical procedure; already installed)

1. Obtain separate approval for this exact migration and coordinated backend adapter.
   Keep all settings writes disabled/unavailable during the compatibility gap.
2. Re-run `docs/store-settings-readonly-verification.sql` manually as postgres. Retain
   the complete security/configuration capture and an access-controlled approved-content
   backup of current private/public settings for recovery; do not put secrets in Git/reports.
   Also run `docs/store-settings-release014-readonly-verification.sql` **before installation**:
   missing Release 014 functions are expected at that stage. It now establishes
   aggregate active-admin/wildcard/profile relationships, required authorization-table
   SELECT/UPDATE and audit SELECT/INSERT, inherited table/column privileges, RLS/policies,
   all prerequisite triggers, and full immutable/audit/authorization helper definitions.
   It returns counts and permission keys, never administrator UUIDs/names/emails or audit-event contents.
   Review one eligible active administrator, one active admin/wildcard bundle and no invalid assignments;
   review owner/RLS state, service-role bypass configuration and any inherited privileged roles.
   Confirm absent named functions, active immutable audit trigger and required authorization
   table access (SELECT/UPDATE for authorization row locks; SELECT/INSERT for audit RETURNING).
   Validate the immutable function really rejects UPDATE/DELETE (postgres owner,
   SECURITY DEFINER, empty search path, approved RF_AUDIT_LOG_IMMUTABLE raising body),
   rather than trusting trigger/function names or attachment flags alone. Review all
   INSERT triggers for side effects. No prerequisite is certified from names alone.
3. Review functions/ACLs and fixture evidence independently. Recheck production-specific
   triggers and dependencies; the fixture is not a complete hosted Supabase reconstruction.
4. Only after approval, run Release 014 once in SQL Editor as postgres. DDL is transactional;
   any pre/postcondition failure rolls back installation. No business records are changed.
5. Run the standalone post-migration read-only script. Expect two invoker functions owned
   by postgres, empty search paths, service-only EXECUTE, exactly one guarded writer overload,
   no historical three-argument overload, unchanged 200/5000, payments and active flags.
   Compare full pre/post baseline captures for unchanged RLS/table ACLs, not just selected flags.
   The older general capture still describes the historical three-argument writer: its
   absence is intentional after 014; use the new postcheck for writer readiness, not that old field.
6. Deploy/restart a separately approved adapter only after compatibility is ready.
   PostgREST may need an approved schema-cache refresh; neither this migration nor the
   verification script sends NOTIFY or proves HTTP exposure. No live mutation smoke test
   is authorized here; do not test with customer settings or payment/shipping changes.

## Recovery

- A failed migration transaction installs nothing. Diagnose without editing business data;
  do not run historical 008 as a fallback or force a rerun over an unexpected function.
- If postchecks fail, keep mutations unavailable. No automatic content restore is needed
  because installation modifies no business records. Do not delete audit history or settings.
- Under separately approved recovery, revoke service_role EXECUTE from the guarded writer
  and snapshot reader first. If removing these two exact functions is necessary, check
  dependencies and use explicit signatures with RESTRICT, never CASCADE. Restore the prior
  application in read-only mode; its old mutation RPC was already absent.
- If legitimate future updates require content recovery, compare the restricted approved
  backup and request/audit revisions first; obtain explicit owner approval and restore
  through the guarded writer with current revision. Never restore an entire stale singleton,
  overwrite publication flags, alter checkout shipping, or delete Cloudinary assets.
- Preserve MEDIA_V2_ENABLED, policy CMS holds and ordering restrictions throughout.

## Reproducible isolated verification

```powershell
node backend/server/scripts/test-settings014-disposable.mjs --pg-bin 'C:\Program Files\PostgreSQL\17\bin'
```

The runner starts a fresh owned loopback PG17 cluster on an ephemeral port, validates
its data-directory marker, uses explicit credentials for that fixture, never loads dotenv
or connected database settings, runs only this test file and stops its own cluster.
The minimal fixture reproduces relevant table shapes/roles/grants/RLS and audit behavior;
it deliberately does not run unrelated releases or native acceptance tests.
Evidence is retained outside the repository in the printed temporary directory.

### Actual focused results — 2026-12-04

Native PostgreSQL 17.11, after independent-review concurrency corrections:
**20 tests passed, 0 failed, 0 skipped** (19 focused scenarios plus their parent test).
Final evidence: `C:/Users/DCS/AppData/Local/Temp/rf-settings014-disposable-KVHsAg/`.

Verified: installation preserves business rows/table ACLs/RLS/policies; atomic merges;
inactive flags and private fields; stale and malformed requests; mandatory audit rollback;
projection rollback; deterministic concurrent-writer wait/stale rejection; external insertion
paused exactly after revision acceptance and before existence branching; untouched absent-row
insertion serialized after commit without false acknowledgement; expected-absent rows created
by earlier same-transaction triggers; retained INSERT ON CONFLICT rollback; NOWAIT contention;
checkout-style FOR SHARE lock order; untouched trigger changes and post-audit revision changes;
same-transaction revision advancement; no-ops/caller rollback; external
projection edits; time-zone-independent tokens; payment metadata; forged browser claims;
missing singleton. The standalone prerequisite/post-migration SQL returned one read-only JSON
result both BEFORE installation (new functions absent) and AFTER installation, with aggregate
actor eligibility, privilege/RLS metadata, immutable audit definitions and no administrator
identities in relationship output. The owned cluster was stopped; no connected Supabase
requests or live settings mutations were made. No full suites or builds were run.

Remaining release blockers: separate production approval, post-migration read-only verification, and
loading the prepared guarded backend/client adapter. Deployed audit/actor prerequisites
have passed owner-confirmed review; the adapter is prepared locally only. No restart
was performed. Loading the backend adapter will require an explicitly authorized
restart at activation.

## Six-tab Admin interface checkpoint — 5 December 2026

The installed Release 014 SQL is unchanged. The independently approved guarded mutation contract is reused by the six-tab interface, with independent scoped patches and a coordinated revision. Real-font preview qualification is additional client protection; it does not replace shared/server validation or database authorization/concurrency/audit controls.

See STORE_SETTINGS_ADAPTER.md for the complete 18-file interface change list, 38 passing focused contract checks, 5 passing isolated browser checks, seven-width screenshots, TypeScript/build and scoped diff results. No new connected business mutation was performed. Existing shipping (200/5000) and COD/Bank Transfer states were not changed. The only new supporting backend behavior is a protected, bounded, read-only shipping-configuration query; loading it requires a backend restart, which was not performed here.
