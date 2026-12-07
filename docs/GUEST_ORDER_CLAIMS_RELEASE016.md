# Release 016 — atomic guest-order claims

Updated 7 December 2026 (Asia/Karachi). **Release 016 and its Release 017 delivery
foundation are installed per the Owner's independent POST verification. The
application workflow is implemented and locally accepted; live activation remains
held.** See `GUEST_ORDER_CLAIM_APPLICATION.md` for the current checkpoint.

## Review status and artifacts

Current verdict: **PASS for local application acceptance; live activation held**.
The Owner confirms the corrected migration is installed: all nine POST hashes,
four functions, two evidence triggers, 45 table security configurations, existing
object fingerprint and nine business data fingerprints passed independent review;
zero guest claims exist at that checkpoint. These are supplied release results,
not connected checks repeated in this application preflight. The migration-specific
writer hold may end; this task does not resume writers or change any release flag.

The original failed-installation/correction and blocked application findings below
are retained as history. The final application checkpoint supersedes those verdicts.

- Migration: `backend/supabase/release-migrations/016_atomic_guest_order_claims.sql`.
- PRE: `docs/guest-order-claims-release016-preflight.sql`.
- POST: `docs/guest-order-claims-release016-post.sql`.
- Tests: `backend/server/tests/guest-claims016-native.test.js`.
- Owned runner entry: `backend/server/scripts/test-guest-claims016-disposable.mjs`.
- Acceptance checkpoint: `docs/CHECKOUT_FINAL_ACCEPTANCE.md`.

Migration SHA-256:
`696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5`.
Recheck this fingerprint before review/installation; any edit invalidates approval.
The superseded failed artifact has SHA-256
`c793bfc7f6d5913bc681d3220fc8c2de882b5aacaaf77b0f94e7e6717ba0ee12`;
its protected recovery copy is retained unchanged.
Release 016 was the next unused number in the separate release-migration stream.
Historical Migration 016 numbering is unrelated. Historical migrations and other
release migrations remain unchanged, including Release 015.

## Existing approved contract

This consumes the existing guest-claim table and authentication contract, not a new
ownership mechanism. A verified authenticated customer needs a cryptographically
random one-time token **and** proof of the original contact. Email equality, an order
number, local storage or device identity cannot authorize a claim alone.

The future protected HTTP interface remains
`POST /api/v1/customer/order-claims` with `{claimToken}` only. The backend must enforce
customer session class, expiry/revocation, verification, Origin, CSRF, body limits and
the documented account/IP and claim-signal rate limits. It binds customer identity
and request correlation from trusted context. SQL does not replace those controls.

## Database contract

| New function | Purpose and execution |
| --- | --- |
| `issue_guest_order_claim_016(uuid,text,text)` | Register a token hash at the trusted checkout-confirmation boundary. SECURITY DEFINER, owned by postgres; service_role EXECUTE only. |
| `claim_guest_order_016(text,uuid,text)` | Consume proof, assign ownership, increment order revision and write history/audit atomically. Same restricted execution. |
| `guest_order_original_customer_016(uuid,uuid)` | Private, stable SECURITY INVOKER evidence resolver. No application-role EXECUTE. |
| `guest_order_claim_evidence_guard_016()` | Private SECURITY INVOKER trigger guard. No application-role EXECUTE. |

All four have empty `search_path`; the RPCs additionally set a five-second lock
timeout. They require `auth.role() = 'service_role'`. Creation strips every
non-owner default EXECUTE grant, including custom-role grants, before granting only
the two RPCs to service_role. Browser roles receive no new privileges. Existing
table/column privileges, RLS policies, defaults and old function ACLs are unchanged.

Two new triggers on `guest_order_claims`:

- `guest_order_claims_evidence_016`: BEFORE INSERT/UPDATE/DELETE; rejects consumed
  inserts, non-owner direct consumption and any change/deletion of consumed evidence.
- `guest_order_claims_no_truncate_016`: BEFORE TRUNCATE; rejects truncation, including
  by the owner. Database owners remain trusted release operators, not an API bypass.

Exactly five existing function bodies receive pinned, single-anchor changes:

1. `checkout_snapshot_write_guard_013()` — V2 ownership transition exception.
2. `guard_v1_confirmation_007()` — equivalent V1 confirmation exception.
3. `create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)` — compare
   replays to the evidenced original customer, not the new account owner.
4. `fulfillment_v2_snapshot_014(uuid)` — validate frozen identity against that same
   original customer after an evidenced claim.
5. `apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)` —
   when checking cancellation replay, ignore only the ownership-history row whose
   UUID is recorded in the immutable consumed claim, with matching customer,
   same-status transition and exact note. All actual cancellation-ledger assertions
   remain; matching forged text without the evidenced UUID does not qualify.

Each replacement requires the exact approved predecessor body hash, postgres owner,
security mode and empty search path. It preserves the other body text, signature,
configuration and ACL. No compatibility overload, arbitrary SQL RPC, new table,
ownership GUC or general customer-ID update privilege is introduced.

## Credential format and issuance

The future backend generates 32 random bytes, encoded as 64 lowercase hexadecimal
characters. Its internal RPC argument is:

`SHA256(UTF8("rf:guest-token:016:" + rawToken))`, lowercase hexadecimal.

The raw token never goes to SQL or an order/public DTO. Treat the internal hash as
sensitive too: exclude both from logs, URLs, analytics, audit metadata and plaintext
outbox storage. Only an approved confirmation-delivery boundary may deliver the raw
credential; this migration sends no email and chooses no new delivery provider or
credential-storage architecture. Secure delivery/recovery remains an application
integration prerequisite.

The contact binding is
`SHA256(UTF8("rf:guest-contact:016:" + lower(trim(originalOrderEmail))))`.
This binding alone is not authorization: the token and independently confirmed
current Auth email are both required.

Issuance locks the order, then its claim. It accepts only an unowned V1/V2 order with
a valid original email, created no more than seven days ago; validates V2 snapshots;
and uses **order creation + seven days** as expiry. Delayed issuance cannot extend
the approved lifetime. Same-order/same-hash retries return `issued:false`, without
another audit. A different hash cannot replace an existing claim. Existing claims
are never rotated, deleted or silently converted.

Success returns only contract version, claim UUID, expiry and an issued boolean.
It never returns raw tokens, hashes, email or customer data.

## Atomic consumption and durable ownership evidence

The claim RPC locks Auth and profile rows FOR SHARE, independently checks confirmed
email and active profile, and excludes canonical active administrators. Contact
verification/deactivation updates must wait until the transaction finishes.

It discovers only the immutable target order ID from the hash, then locks **order
before claim**, consistent with fulfillment order locking. It re-reads the proof,
ownership and contact after acquiring locks and checks expiry with
`clock_timestamp()`, not transaction-start time. Invalid accounts/contact/hash or
already-associated orders fail without returning order details. Used proof returns
`CLAIM_ALREADY_USED`; repeated consumption never returns a second success. Expired
proof returns `CLAIM_EXPIRED`; malformed/unauthorized-contact proof is `CLAIM_INVALID`.

In one transaction it:

1. Consumes the claim and binds `linked_customer_id`.
2. Updates only `orders.customer_id` and its concurrency revision (plus the existing
   updated-at trigger). Any stale Admin mutation must reload the new revision.
3. Appends visible ownership history with equal from/to status; it invents no status.
4. Preserves the existing automatic `guest_order_claim.linked` audit and adds
   `guest_order_claim.completed` with the actual customer actor, request ID, claim ID,
   changed key and before/after revisions. Issuance has its own correlated audit.

The consumed claim also freezes the UUID of its ownership-history row. This allows
claiming an already-cancelled order without inventing a business eligibility rule or
weakening the existing exactly-once cancellation ledger.

Both history and audit failures roll back all four effects. Failure attempts produce
no partial durable writes; the future backend must log sanitized failure categories
and correlation without credentials. Responses contain contract version, claimed
boolean, owned order identity, existing statuses and revision only; the existing
owned-order service supplies details afterward.

The original canonical request, fingerprints, item/component snapshots, amounts,
coupon records, payment status, inventory and fulfillment status remain unchanged.
V2 replay continues comparing the original canonical request directly. V1 replay
resolves original null ownership from the consumed claim. It cannot replay the
original guest checkout under a newly substituted account identity.

The V1/V2 write guards permit only a postgres-executed null-to-owner transition
backed by matching consumed 016 evidence, with no simultaneous frozen-field change.
Ordinary service-role direct writes remain denied. Consumed evidence cannot later
be edited/deleted/truncated to invalidate the original identity relationship.

## Disposable verification

Run from the repository root, using the existing installed PostgreSQL 17 and pg
driver (adjust only local absolute binary/module paths):

```powershell
node backend/server/scripts/test-guest-claims016-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --output "<new owned local evidence directory>"
```

The wrapper reuses the existing owned native runner without modifying its source or
group configuration. It permits only the documented local arguments, scrubs the
environment, creates a fresh marked loopback cluster and stops it afterward. There
is no dotenv, connected provider URL or application service restart.

The fixture creates a real historical order **before** installing checked/V2 fences,
then installs the approved checkout chain through Releases 009–011, Fragrance Finder
013, Store Settings 014 and SEO 015. Media 012 remains an unapplied release. Its Auth
stub adds the actual Supabase `email_confirmed_at` column locally; production schema
is not altered. Extra default EXECUTE grants test that the new functions remove
unexpected inherited defaults while preserving the defaults themselves.

**19 TAP checks passed (18 named scenario groups plus the parent), zero failures,
skips or cancellations**, on native PostgreSQL **17.11**. Both standalone diagnostics
executed successfully in the disposable environment; exact PRE/POST function hashes,
new permissions, original-object fingerprints and complete data fingerprints passed.
No connected production diagnostic was executed.

Coverage includes authorized ownership/history visibility, browser-role and spoofed
JWT denial, custom default-grant removal, matching-contact verification/profile
requirements, malformed/tampered/random/expired/revoked proof, conflicting issuance,
direct-write and evidence-tampering protection, duplicate/simultaneous claims,
post-lock expiry, stale concurrent Admin cancellation, mandatory history/audit and
installation rollback, checked and genuine grandfathered V1 replay, V2 mixed fixed/
configurable snapshots, frozen cancellation, COD fulfillment, bank verification and
manual paid-cancellation restrictions. Already-cancelled claims and rejection of
forged extra cancellation history are explicitly covered.

Evidence directory outside Git:
`C:\Users\DCS\AppData\Local\RoyalFusion\runtime\guest-claims016-20261206\final\`.
The final native result records successful owned-cluster shutdown and cleanup.
Earlier attempts are retained for diagnosis; fixture setup/selector/cleanup errors
are not counted as passing tests. Assertions and runner deadlines were not weakened.
The full unrelated 590-check suite was not repeated. No frontend/application source
changed; no TypeScript or application build was needed for this SQL/test-only phase.

## Line-ending correction after failed installation — 6 December 2026

### Confirmed cause and minimal correction

The saved production `fulfillment_v2_snapshot_014(uuid)` definition reproduced the
failure in owned PostgreSQL. The archived approved migration with CRLF input raises
`RF_CLAIM016_PATCH_ANCHOR` and rolls back. Its compat1 multiline anchor matches once
with LF and zero times with CRLF against the LF-normalized definition. PostgreSQL
dollar-quoted strings preserve physical input line endings: the old implementation
normalized the definition, but not its anchor or replacement. The predecessor hash
check correctly passed because it already normalizes CRLF to LF.

Only the five compatibility text-matching blocks changed. Each now normalizes the
definition, anchor and replacement consistently with `replace(..., E'\r\n', E'\n')`.
There is no fuzzy/whitespace-insensitive matching. Exact predecessor hashes and the
exactly-one-anchor requirement remain unchanged. Literal anchor/replacement content
and every byte outside these five blocks match the archived approved artifact.
Transaction boundaries, function bodies after normalization, permissions, locking,
claim behavior and audit requirements are unchanged.

All anchor errors retain `RF_CLAIM016_PATCH_ANCHOR` and identify the block and exact
function signature:

| Block | Function |
| --- | --- |
| compat0 | `public.checkout_snapshot_write_guard_013()` |
| compat1 | `public.fulfillment_v2_snapshot_014(uuid)` |
| compat2 | `public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)` |
| compat3 | `public.guard_v1_confirmation_007()` |
| compat4 | `public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)` |

### Actual focused verification

The existing owned runner and deadlines remain unchanged. Tests restore all five
exact predecessor definitions from the protected production PRE export into local
fixtures, checking the export fingerprint and each normalized body hash first.
No connected database was queried or mutated. Local PostgreSQL was 17.11; production
PRE reports 17.6, so deployed installation/POST verification remains a separate gate.

| Final run | TAP passed | Failed / skipped / cancelled |
| --- | ---: | --- |
| Production predecessor reproduction, four-way LF/CRLF matrix and negative gates | 13 | 0 / 0 / 0 |
| Existing migration acceptance with LF input | 19 | 0 / 0 / 0 |
| Existing migration acceptance with CRLF input | 19 | 0 / 0 / 0 |

Counts include parent containers and repeat coverage across line-ending variants;
they are not 51 distinct business scenarios. All nine resulting function hashes
match the **previously approved** POST hashes in both full acceptance runs and all
four definition/input combinations. PRE/POST diagnostic files remain byte-identical
to their protected reviewed copies; no expected hash was regenerated to pass tests.
Tests also preserve existing ACLs/object fingerprints and all nine data inventories.
Every deliberately corrupted anchor reports its specific function, then rolls back
all prior definitions, permissions, new objects and data. Actual non-EOL predecessor
drift still fails the exact-hash gate. Existing 19-check security, concurrency,
history/audit rollback, replay, fulfillment and cancellation assertions are retained.

Evidence outside Git:
`C:\Users\DCS\AppData\Local\RoyalFusion\runtime\guest-claims016-lineendings-20261206\`:
`matrix-corrected`, `acceptance-lf`, `acceptance-crlf`. Each result records exit 0,
successful shutdown and complete cleanup. The initial uncorrected matrix failure is
retained separately as diagnostic evidence and excluded from final counts.

Repeat sequentially (the owned runner uses one dedicated fixture port):

```powershell
# Substitute the existing protected PRE CSV and a fresh output directory for each run.
node backend/server/scripts/test-guest-claims016-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --production-pre "<protected PRE CSV>" --case line-endings --output "<fresh matrix directory>"
node backend/server/scripts/test-guest-claims016-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --production-pre "<protected PRE CSV>" --input-style LF --output "<fresh LF directory>"
node backend/server/scripts/test-guest-claims016-disposable.mjs --pg-bin "C:/Program Files/PostgreSQL/17/bin" --pg-module "D:/Web-Dev-Projects/Royal Fusion/node_modules/pg/lib/index.js" --production-pre "<protected PRE CSV>" --input-style CRLF --output "<fresh CRLF directory>"
```

Additional test files are `backend/server/tests/guest-claims016-line-endings-native.test.js`
and `backend/server/tests/support/guestClaim016ProductionEvidence.js`; the existing
19-check test and its wrapper gain explicit local evidence/input-style options.
No application source, historical migration or release control changed. JavaScript
syntax and scoped diff validation passed; no unrelated checkout suite/build ran.

**GO for independent review of the revised fingerprint only.** Release 016 remains
uninstalled; writers remain paused. Retained original recovery evidence is untouched.
Renewed independent review and separately authorized installation followed by exact
POST comparison are mandatory. The original artifact's approval does not authorize
installation of this revised fingerprint. Overall checkout acceptance remains FAIL
until the separately scoped application claim workflow is implemented and accepted.

## Production preflight and post-migration procedure — not executed in this correction

1. Obtain separate installation authorization after independent review. Keep
   ordering and all existing policy/SEO/media release restrictions unchanged. Quiesce
   order/claim/Admin fulfillment writers for the short migration window.
2. Run the entire PRE file as postgres in Supabase SQL Editor. Save the single
   `guest_claim016_verification` JSON cell outside Git with restricted access. Save
   the five original affected function definitions **and ACLs**, plus diagnostic
   fingerprints, as recovery evidence. Do not publish private backup contents.
3. Require PG17, exact predecessor hashes/modes/ownership, all four new names absent,
   no consumed legacy claims, confirmed-contact column and postgres contact-lock
   privileges, no privileged browser inheritance, enabled original guards/audit,
   and complete inventories. Review any unused pre-existing claim separately;
   issuance will not overwrite it. Any mismatch/error is NO-GO, not a repair prompt.
4. Reconfirm the migration SHA. An authorized operator may then run the whole file
   once. It uses one transaction, bounded locks and NOWAIT table acquisition; failure
   aborts atomically. Never apply historical migrations as a workaround.
5. Run the entire POST file. Require exact nine function bodies, correct new ACLs/
   modes, two enabled evidence triggers, and **identical** existing-object and data
   fingerprints to PRE. Compare only the same database, not fixture fingerprints.
6. Every data inventory is capped at 100,000 rows with an explicit `complete` flag;
   exceeding it produces no fingerprint and is NO-GO, never silent truncation.
7. Read-only service-role REST discovery may confirm the RPC signatures afterward.
   Do not invoke a live claim/issuance writer or change provider configuration as a
   discovery test. Backend/UI/notification integration and its isolated security
   acceptance are a separate authorized step. No backend restart is needed merely
   to review these local artifacts.

The diagnostics use one REPEATABLE READ, READ ONLY transaction ending in ROLLBACK.
They return definitions, ACL/RLS metadata, counts and hashes, not customer identities,
claim credentials or business values. They do not call the claim functions.
Deployed definitions/privileges remain unverified by this task.

## Recovery

- Installation failure: confirm the transaction rolled back and rerun PRE; do not
  weaken guards or keep a partial installation. The disposable suite injects a late
  installation failure and checks complete restoration.
- Installed but unused: keep application claiming disabled. Only after confirming
  **zero consumed 016 claims**, separately review a recovery transaction restoring
  the five exact saved predecessor definitions/ACLs, then removing only the two new
  triggers and four new functions. Preserve all orders, unconsumed claims and audit
  records. This document does not authorize or execute rollback SQL.
- Any consumed claim exists: **do not restore old identity checks or delete evidence**;
  that would break fulfillment for legitimately owned orders. Stop new claim entry,
  retain compatibility functions/evidence guards, and prepare a reviewed forward
  fix. Do not reset ownership, snapshots, stock or audit records to simulate rollback.
- Unknown transport outcome: do not issue a replacement token or replay blindly.
  Inspect authorized order history and immutable claim/audit evidence through the
  approved recovery operator. Successful claims are single-use, not a silent retry.

Production installation and independent PRE/POST review have passed according to
the Owner's latest checkpoint. Secure application/delivery integration and end-to-end
guest-claim acceptance remain outstanding. The installed migration alone does not
change the overall checkout FAIL verdict or enable ordering.

## Application integration preflight — delivery prerequisite blocks implementation

The Owner authorized the remaining application workflow after installation, with an
explicit stop condition if no approved secure token-delivery mechanism exists.
Inspection confirms that condition. Only this document and the checkout acceptance
checkpoint changed; no partial claim issuance, endpoint or UI was added.

Verified repository evidence:

- `AUTHENTICATION_IMPLEMENTATION_PLAN.md`, section 16, requires one-time proof sent
  through the post-commit confirmation boundary and manual Owner-reviewed, separately
  audited recovery. `AUTHENTICATION_BRANCH_ROADMAP.md`, Branch 8, prohibits email
  provider redesign and requires checkout success to survive delivery failure.
- `ROYAL_FUSION_PRODUCTION_BLUEPRINT.md`, sections 6–7, and
  `ORDER_CHECKOUT_AND_INVENTORY_LIFECYCLE.md` describe a Supabase outbox/event record,
  Resend dispatcher and bounded retries as the intended architecture. Repository
  inspection finds no implemented order-email dispatcher, template, durable delivery
  queue/retry/dead-letter implementation or credential-safe recovery integration.
  No outbox schema appears in the inspected historical/release migrations. This is
  repository evidence, not an assertion about uninspected external services.
- `RESEND_API_KEY` exists as an example/recommended environment **name** in
  `backend/.env.example` and `check-production-env.mjs`; configuration scaffolding
  does not constitute a delivery service. No credentials were read or exercised.
- `supabaseAuthGateway.js` delegates signup verification, verification resend and
  password recovery to Supabase Auth. It does not provide arbitrary order-confirmation
  or guest-claim delivery. Those identity workflows cannot be repurposed as proof
  delivery without a separately approved design.
- `ordersV1Service.js` and `ordersV2Service.js` validate the committed checkout RPC
  receipt and return the existing public response. Their routers contain no secure
  confirmation dispatch boundary. `customerAccountV1.js` and `customerOrdersService.js`
  enforce verified customer/owned-order reads but have no claim endpoint.

The recovery gap is material: Release 016 stores only the token hash, cannot recover
the raw token and refuses a different token for an existing claim. If issuance commits
but the application loses its response or delivery fails, generating another token
cannot safely replace it. A memory-only callback or a mock dispatcher would not prove
durable recovery. Returning proof in the public checkout DTO, logging it, putting it
in a URL, browser storage or a plaintext outbox would violate the approved contract.
Matching email/order number is not a substitute.

**Required next controlled action:** establish/approve the planned transactional
confirmation-delivery boundary and a credential-safe delivery/retry/recovery design,
including how the same one-time proof survives ambiguous issuance and delivery
failure without plaintext persistence. Resend is the planned provider, not a newly
selected provider; no provider integration was introduced here. Any necessary storage
or database contract must receive separate migration review before implementation.
The existing manual Owner-review requirement also needs a concrete separately
audited recovery operation; it is not permission to overwrite a claim directly.

No new tests, TypeScript checks or build ran: implementation stopped at this mandatory
prerequisite, and documentation-only changes cannot certify a missing workflow. Prior
13/19/19 SQL results remain historical results, not end-to-end application acceptance.
Scoped documentation diff validation and migration/excluded-file preservation checks
were performed. No connected orders/claims, email dispatch, database writes, service
restarts, configuration changes or release activations occurred. Overall checkout
acceptance remains **FAIL**, with this delivery/recovery prerequisite and the dependent
application/security/checkout acceptance still outstanding.
