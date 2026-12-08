# Release 015 — guarded SEO preparation

Status: **prepared locally for independent review; not installed on connected Supabase**. No adapter changes, live SEO records, indexing activation, domain changes or service restarts are included.

## Numbering, baseline and artifacts

`015` is the next unused **release-migration** number after `014_revision_aware_settings_writer.sql`. Historical migrations use a separate stream; neither historical Migration 008 nor Release 014 is an SEO writer. Release 014 and the independently reviewed SEO diagnostic remain unchanged.

- Migration: `backend/supabase/release-migrations/015_guarded_seo_writer.sql`.
- Read-only PRE/POST diagnostic: `docs/seo-settings-release015-readonly-verification.sql`.
- Full prerequisite diagnostic: `docs/seo-settings-readonly-verification.sql` (already independently reviewed against connected PostgreSQL 17.6).
- Native runner: `backend/server/scripts/test-seo015-disposable.mjs`.
- Native test: `backend/server/tests/seo015-disposable.test.js`.

Migration SHA-256:

```text
d902544b610c83c30c97eeb6aece71ad60b921fb248308fbfa6dfbd184867bd1
```

The accepted baseline is postgres ownership; SEO RLS on/FORCE off; 14 columns and four valid unique indexes; browser SELECT only with no mutation rights/grant options/explicit column grants; established policies and enabled timestamp trigger; canonical Admin/wildcard authorization; protected audit UPDATE/DELETE; preserved service grants; zero SEO/audit records; no SEO-specific RPC. Future function defaults may grant PUBLIC execution. Migration 002, releases 001/003/004/005 and the SEO assessment supply the baseline, not Release 014's settings contract.

The migration creates **two functions only**. It performs no INSERT/UPDATE/DELETE, table alteration, helper replacement, existing-object privilege change or global/default-ACL modification. Preflight fails closed on important table/role/column/index/trigger/privilege drift and collisions with either new function name. The complete independent diagnostic remains necessary: preflight is not a full release-manifest replacement.

## Contract

### Service-only revision read

```sql
public.seo_snapshot_015(p_actor_id uuid, p_canonical_origin text) returns jsonb
```

The actual database role and trusted JWT role claim must both be `service_role`. The actor must be an active profile with an active canonical `admin` assignment, active role and wildcard permission binding. `seo.manage` by itself does not broaden the current canonical administrator admission model. Actor eligibility, rows and fingerprints are read in **one SELECT snapshot**. The reader takes no write locks and is usable in a read-only transaction.

Response: `contractVersion: 15`, `canonicalOrigin`, and six ordered `pages`. Each page contains `pageKey`, `routePath`, the five editable `metadata` fields, informational `readOnly` fields (`active`, `robots`, existing OG image URL/public ID), UTC `updatedAt`, and a revision. No arbitrary table columns, profile details or private metadata are returned.

Exactly six page identities:

| Page key | Immutable route |
| --- | --- |
| home | `/` |
| shop | `/shop` |
| collections | `/collections` |
| attars | `/attars` |
| about | `/about` |
| contact | `/contact` |

A mismatched key/route, including case-only identity drift or another row occupying a supported identity, fails closed. Policy rows and other unrelated records are not editable. Their existence does not expand the contract.

Absent revision example:

```json
{"contractVersion":15,"pageKey":"home","routePath":"/","state":"absent","token":null}
```

Present revision has the same exact five keys, `state: "present"` and a lowercase 64-character SHA-256 token. The fingerprint includes the **complete saved row**, including ID and protected/unexposed fields, with known timestamps normalized to UTC microsecond strings. Thus protected/unrelated metadata edits invalidate an older token without exposing those values. IDs also distinguish ordinary deletion/recreation. Tokens are concurrency evidence, not authentication credentials. A future schema change requires renewed review; no permanent revision counter/table is introduced.

The reader is deliberately VOLATILE so the writer can see its own preceding writes when rereading. It performs no data mutation. Existing field values are returned through a whitelist; future HTTP/client DTO validation and safe rendering remain required, particularly for informational image URLs. No image selection/upload/ownership workflow is implemented here.

### Intentional-field writer

```sql
public.update_seo_page_015(
  p_page_key text, p_patch jsonb, p_expected_revision jsonb,
  p_actor_id uuid, p_request_id text, p_canonical_origin text
) returns jsonb
```

Only these patch keys are accepted: `title`, `description`, `canonicalUrl`, `ogTitle`, `ogDescription`. Patch must be a nonempty JSON object of string values, no larger than 16 KiB. Unknown fields, nulls, arrays, malformed revisions and unsupported page identities are rejected.

- Title/OG title: at most 70 UTF-16 units; description/OG description: at most 160. Supplementary Unicode characters count as two units, matching the existing JavaScript/Zod limits.
- Plain text excludes `<`, `>`, ASCII control characters and DEL. Database trims surrounding ASCII spaces; the future HTTP adapter should preserve its existing string-trim normalization before submission.
- Canonical: empty for normal fallback, or **exactly** the approved trusted origin plus that page's immutable route. No alternate host, path, credentials, query or fragment is accepted. URL length remains bounded at 2048.
- Validation covers the merged editable unit, including unchanged canonical data. If existing editable content is invalid, an owner must explicitly correct it; the writer does not silently repair unrelated fields.
- Missing revision, invalid revision, stale state, expected-absent conflict, authorization failure or lock conflict never triggers an automatic reload/retry.

Success returns `contractVersion`, `pageKey`, `changed`, the **target page only**, its updated `revision`, `auditId` and server `requestId`. It does not acknowledge new revisions for other pages while the client retains older values. Future adapters must replace only the acknowledged target baseline after a confirmed committed response.

## Canonical configuration boundary

The current owner-approved temporary origin is `https://royalfusion.vercel.app`. This release pins that exact value in both functions. The future backend must pass it from the already approved trusted server configuration, never from request JSON, query parameters, Host/Origin headers or browser settings. A mismatch fails rather than substituting a guessed domain.

This is not a domain switch. Connecting the future official domain requires a separately reviewed function replacement and coordinated server/public canonical configuration, routing and content release. The database pin prevents a service caller's accidentally wrong configuration from authorizing another canonical host. No environment variable is introduced or changed by this migration.

## Activation and ownership holds

New rows explicitly use `active=false`, overriding the table's historical active=true default. Initial row creation therefore cannot publish a static SEO override. Existing rows preserve their actual activation and robots values. Neither field can be patched.

Cloudinary public ID and URL are also unpatchable. New records initialize empty image references; existing identities/URLs remain unchanged. Policy metadata, catalogue-owned metadata, Sanity articles, existing contacts, campaigns, pricing, inventory and ordering settings are untouched. Static-page fallbacks and current technical indexing defects are not fixed or activated by this database release.

## Concurrency and authorization

1. Check service role/claim, the READ COMMITTED transaction requirement and strict input contract.
2. Validate and lock the qualifying authorization rows `FOR SHARE OF ur,r,pr,rp,pe`, using the existing Release 014 authorization footprint/order. Locks last until the **caller transaction ends**, protecting assignment, profile, role and wildcard-binding state during the write.
3. Acquire `LOCK TABLE public.seo_settings IN SHARE ROW EXCLUSIVE MODE NOWAIT` before reading or accepting any metadata revision.
4. Read the target revision and compare the complete expected revision. Only then decide create versus update. Expected-absent uses an INSERT branch exclusively; there is no race-driven UPDATE fallback or upsert.
5. Mutate the five-field unit, preserve other row fields, validate the saved result and insert mandatory audit evidence in the same transaction.
6. Re-read and verify the result after audit insertion; return the target acknowledgement only.

The table barrier protects existing **and absent** identities against ordinary INSERT/UPDATE/DELETE from other transactions, including privileged callers that do not take advisory locks. ACCESS SHARE public reads remain compatible. NOWAIT avoids waiting on a metadata writer that might itself need the held authorization rows. A competing operation receives SQLSTATE 40001; it must stop, preserve edits and require an explicit refresh/review. This serializes writes across all six pages, a deliberate low-volume trade-off.

The writer requires **READ COMMITTED**, PostgREST's usual write mode. Under a pre-established repeatable-read snapshot, a no-op could otherwise acknowledge stale state even after obtaining the write barrier. Other isolation levels are rejected explicitly. The reader remains valid for consistent read-only snapshots.

Metadata locking occurs after authorization locking. Release 014 subsequently locks settings/projections, and checkout does not write SEO, so this introduces no reversed settings/checkout lock sequence. Unreviewed external transactions can still cause lock waits/deadlock aborts around authorization rows; caller transaction/statement timeouts remain necessary. No timeout or service configuration is changed here.

This contract does not prevent a trusted database owner or later direct service-role write from replacing data after its transaction commits. The existing legacy/direct SEO adapter is **not removed by this preparation**. Its eventual guarded cutover and prohibition of competing unguarded mutation paths are activation prerequisites. No function can prove an HTTP session from a UUID alone; the future protected backend must still bind the actor from authenticated, authorized server context.

## Audit, no-op and failure semantics

Every actual create/update inserts `seo.update` into the existing immutable audit table:

- `admin_id`: trusted validated actor UUID; `request_id`: trusted server correlation ID.
- `resource=seo_settings`, resource ID of the saved row, `permission_key=seo.manage`.
- Metadata: `contractVersion=15`, operation, fixed key/route, sorted **actually changed** keys, before revision and after revision.

No customer/profile details or full SEO/private metadata values are copied into the audit payload. Audit insertion is mandatory, not best effort. Exceptions, constraints, a trigger silently returning NULL, or altered audit evidence all abort the entire call. The writer checks that its returned audit ID exists with exactly the required actor/request/resource/evidence. A post-audit re-read also rejects unexpected result changes. Caller rollback removes both metadata and audit.

No-op still requires current authorization, a valid original revision and valid merged content. It does not UPDATE, change timestamps/revisions or create an audit. For an absent page, a patch normalizing entirely to empty defaults stays absent; it does not create an empty inactive record. Return `changed=false`, unchanged revision, `auditId=null`. A stale request cannot turn into a no-op acknowledgement.

| SQLSTATE / fixed message | Intended future API behavior |
| --- | --- |
| 42501, `RF_SEO_SERVICE_REQUIRED` / `RF_SEO_ACTOR_DENIED` | Deny; do not expose privileged data or retry with another actor |
| 22023, `RF_SEO_INVALID_*`, `RF_SEO_UNSUPPORTED_FIELD`, canonical configuration | Reject request; safe field feedback/configuration error |
| 40001, `RF_SEO_WRITE_CONFLICT`, `RF_SEO_STALE_REVISION`, `RF_SEO_CREATE_CONFLICT` | Conflict; retain unsaved edits, require explicit refresh; never auto-retry |
| 25001, `RF_SEO_READ_COMMITTED_REQUIRED` | Service transaction configuration unsupported; do not retry under a guessed mode |
| 55000, identity/protected-field/result/audit invariant | Stop mutation workflow; investigate exact server evidence |
| Audit/provider/database error | Transaction abort; sanitized service failure, preserve original client baseline |

Request IDs must match `[A-Za-z0-9._:-]{1,128}`. They are not idempotency tokens. After a lost HTTP response, the backend must not silently replay the patch against a new revision. A later request with the old revision conflicts if the earlier call committed; use authorized read-only reconciliation and existing audit evidence.

## Function security and preservation

Both functions are postgres-owned, SECURITY INVOKER, with function-level `search_path=''`. Objects are schema-qualified. Runtime service-role and role-claim guards apply even to direct owner invocation. Database owners/superusers retain their inherent administrative powers; this is not protection against a compromised privileged database owner.

Explicit REVOKE covers PUBLIC/anon/authenticated/service_role on the **new functions**. A new-object ACL normalization loop also removes unexpected default grantees before granting only service_role EXECUTE without grant option. Postflight checks owner, invoker/search_path, ACL entries and effective browser denial. Existing object privileges, role memberships, function defaults, RLS policies, table shape and helpers are not changed. Function ownership retains PostgreSQL owner authority; only service_role receives an application execution grant.

Service-role SELECT/UPDATE on authorization tables is required for row locking; SELECT/INSERT/UPDATE on SEO and SELECT/INSERT on audit are required. Preserve reviewed grants rather than broadening them. Audit row UPDATE/DELETE immutability is not a TRUNCATE prohibition and does not itself provide transaction atomicity; atomicity here comes from the function's single transaction.

## Focused native verification

Run only the dedicated isolated command:

```powershell
node backend/server/scripts/test-seo015-disposable.mjs --pg-bin 'C:\Program Files\PostgreSQL\17\bin'
```

The runner creates a uniquely owned temporary PostgreSQL 17 cluster on an ephemeral loopback port, verifies its data directory/marker and strips database/provider environment variables. It imports no dotenv/application runtime and uses no connected Supabase configuration. Synthetic fixtures copy the relevant table/helper/policy definitions from reviewed repository artifacts; they are not a claim to reproduce all Supabase-managed objects. Logs, version, migration SHA-256 and result status are written outside Git, and the owned cluster is stopped.

Disposable initialization uses `initdb --no-sync` to avoid slow Windows bootstrap syncing; runtime database durability settings are unchanged. This suite verifies transaction/locking semantics, not crash or power-loss durability. A retry that timed out during initialization ran no test assertions.

Coverage includes existing-object/schema/RLS/ACL/default/data preservation; read-only PRE/POST diagnostic; function/default-grant safety; service/browser/invalid-actor denial; six-page creation/update; strict malformed-field/value/revision rejection; stale/absent conflicts; no-op rules; independent-connection creates/updates; deterministic pause **after revision validation** proving an external insertion cannot cross the table barrier; authorization revocation blocking until commit; protected/private/unrelated preservation; timezone-stable tokens; audit exception/skipping/tampering rollback; outer rollback; invalid saved identities.

The deterministic pause replaces the function only inside the disposable test database and restores it afterward. No production or prepared migration instrumentation is added. Tests stop at the first failed group. No full regression suite, build or application adapter test is implied.

Final local results, 5 December 2026: **12 TAP tests passed, 0 failed, 0 skipped** (11 focused groups plus their parent), native **PostgreSQL 17.11**. The first group also executed the targeted diagnostic before/after installation and verified unchanged existing-object/data fingerprints and correct absent/present function/security results. The supplied connected baseline is PostgreSQL 17.6; these isolated same-major tests do not constitute a connected installation or cross-version catalog fingerprint comparison.

Evidence outside Git: `C:\Users\DCS\AppData\Local\Temp\rf-seo015-disposable-s2kLhD\result.json` and `focused-tests.log`. The runner recorded the same migration SHA-256 above, remoteAccess=false and status=0; the owned cluster was stopped. One earlier first-pass run also passed all 12 tests; a later retry timed out during temporary initdb syncing before assertions, followed by this successful final run with disposable-only `--no-sync` initialization.

## Installation prerequisites and controlled sequence

**Do not execute this sequence until the migration has independent approval.**

1. Freeze/review this exact migration fingerprint; verify release number 015 is still unused at installation time. Retain the approved independently reviewed SEO diagnostic output and an access-controlled recovery snapshot outside Git before any later SEO mutation activation.
2. Run the existing full SEO diagnostic and the targeted Release 015 PRE script manually as postgres when read-only access is authorized. Expect both new functions absent, approved schema/security/authorization and unchanged zero-count checkpoint, or review any legitimate drift. Save the complete JSON.
3. Review canonical/server configuration agreement and the disabled activation/media/policy boundaries. Confirm service-role locking/audit prerequisites without changing grants. If anything differs, stop; do not weaken preflight or apply historical migrations to make it pass.
4. Only after explicit release approval, execute the complete release SQL once as postgres. It is one transaction, creates two functions, closes their default grants, runs postflight and commits. It deliberately refuses reinstallation/name collisions and does not populate SEO records.
5. Run the targeted POST script and full diagnostic. Expect exactly the two signatures, invoker/empty search_path/owner/ACL matches, unchanged existing-object and data fingerprints, and unchanged counts. Compare pre/post from the **same database/version**; source definitions still need independent review. The POST script invokes neither RPC.
6. Separately approved service-role REST schema discovery may confirm function advertisement; this is not a writer test. Do not issue a write RPC or patch records to test deployment. Review any schema-cache delay through the established approved operational process; no cache reload is included here.
7. Keep existing adapters unchanged in this phase. The future backend/frontend revision adapter must bind actor/request/origin exclusively from trusted server context, preserve original per-page revisions/dirty fields, fail read-only if the new RPCs are unavailable, and remove old direct/legacy mutation fallbacks. That phase needs its own review and backend restart authorization. Installing SQL alone requires no backend restart for the currently unchanged adapters and does not activate them.
8. Only after guarded adapter/security/read-only runtime verification may an owner separately authorize sample metadata writes. Publication/robots/image controls and policy metadata remain unavailable. Rendering/indexing/domain activation is a separate release.

## Failure handling and rollback

- Installation error: the transaction aborts; issue ROLLBACK in the same session if needed. Do not rerun partial statements or use CREATE OR REPLACE to bypass collision checks. Compare read-only state before deciding recovery.
- RPC error: no successful acknowledgement; preserve the original client revision and edits. Mandatory audit failure rolls back metadata. An unresolved transport outcome requires read-only reconciliation, not a new-revision replay.
- Rollback of an installed release requires separate approval, a pause of new guarded writes, and dependent adapter handling that remains read-only when the RPCs disappear. Inspect dependencies first; no CASCADE.

```sql
begin;
drop function public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text) restrict;
drop function public.seo_snapshot_015(uuid,text) restrict;
commit;
```

Drop writer before reader, including textual PL/pgSQL call dependencies that PostgreSQL may not list as formal dependencies. Do not drop tables, constraints, policies, helpers or audit history; do not delete saved SEO records or Cloudinary assets. Function rollback does not restore old content automatically. If any later approved content needs recovery, use the approved snapshot and a separately authorized audited procedure; never delete audit evidence or reactivate an unguarded writer to recover.

Remaining release prerequisites: independent migration/source/fingerprint approval; fresh same-database PRE/POST comparison at the actual release; verified trusted canonical configuration; separately reviewed adapter cutover and removal of direct/legacy writes; owner-approved metadata operations; separate activation/ownership review for robots, publication, policy SEO and images; rendering/indexing/domain decisions remain outside this release. Ordering stays restricted and policy CMS/media V2 stay disabled.
