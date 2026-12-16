# Local policy preparation — content approved, activation held

## Owner-approved fragrance-request privacy amendment — 13 December 2026

Local-only amendment: the Privacy Markdown and its matching Portable Text proposal
now cover customer fragrance inquiries/product demand research, required name/email,
optional WhatsApp, request evaluation/relevant communication, no automatic marketing
consent, authorized Admin access and Owner-controlled manual review. Retention is
**two years from submission**, with documented legitimate exceptions; it is separate
from support correspondence's two years after resolution. No automatic deletion.
Other policy bodies, routes, effective dates and release controls are unchanged.

Request a Fragrance local acceptance is complete: 10 focused application tests
passed, 0 failed, 0 skipped, plus 3 smoke checks; build/typecheck evidence is retained
in `docs/FRAGRANCE_REQUESTS_RELEASE018.md`. No tests were repeated for this content
amendment. That document now contains the manual retention/deletion procedure.

Current local amendment fingerprints (raw UTF-8 file bytes):

- privacy-policy.md: `2917e891ef154186dfd894147eeb76455c4f04116eefaaafb75dcab466c8038a`
- sanity-content.proposed.json: `a7500bfc267baf7fc21d3160c6f931697e5860a525a9310c839e87da6e9d9018`

These replace neither historical snapshots nor their recorded hashes. The previous
native-draft/proposal match was verified before this amendment; do not assume the
saved Sanity draft matches the new proposal. No Sanity read/write or publication
was performed. Preserve prior approved recovery copies, then use the existing
fixed identity/revision-aware workflow during a separately authorized editorial
update/cutover. Read back and fingerprint the amended Privacy document, preview its
exact content, assign effective dates only under the coordinated activation rule,
and refresh release evidence. Do not recreate other policy documents or alter their
approved content. This Owner-approved amendment requires no additional content
review; it still requires controlled publication execution, not automatic importing.

The currently active static Privacy source remains unchanged and does not yet
contain these fragrance-request provisions. Keep the feature's public rollout
coordinated with accurate privacy delivery under the existing runbook. This task
publishes nothing, changes no feature flag and does not authorize a release.
The proposal review envelope remains historical, not live inventory/configuration.

Local review files only. These drafts apply the owner's approved decisions and do
not replace the current storefront policies. Effective dates remain unassigned and must match the actual public activation date in Asia/Karachi. This
preparation does not certify legal compliance or change any commerce workflow.

**Current stage:** the Owner-authorized Studio-only entry is complete. Four native
unpublished drafts now exist with the exact approved content, no effective dates
and no published versions. Studio editing is enabled; public delivery and both
discovery publication holds remain disabled. See the executed-stage checkpoint
below. The proposal's review envelope remains an unchanged historical input, not a
live inventory report or permission to publish.

## Draft inventory

| Draft | Established public route | Proposed native draft ID |
|---|---|---|
| `privacy-policy.md` | `/privacy-policy` | `drafts.policy.privacy-policy` |
| `terms-and-conditions.md` | `/terms-and-conditions` | `drafts.policy.terms-and-conditions` |
| `shipping-policy.md` | `/shipping-policy` | `drafts.policy.shipping-policy` |
| `returns-refunds.md` | `/returns-refunds` | `drafts.policy.returns-refunds` |

The existing `/terms`, `/terms-of-service` and `/return-policy` aliases are unchanged.
Source snapshots and their manifest in the parent folder remain untouched.

## Consolidated changes

All five technical corrections are applied, without reopening the approved decisions:

1. Standard shipping is PKR 200; free shipping applies at a merchandise subtotal
   of **PKR 5,000 or more after discounts**, excluding delivery charges. Exactly
   PKR 5,000 qualifies; a lower after-discount subtotal does not qualify under the
   standard threshold.
2. A bank-transfer order can be Confirmed while payment remains unverified.
   Administrative payment verification is required before Processing/Shipped.
3. Supported unpaid cancellation states are Pending, Confirmed and Processing
   before dispatch. Paid pre-dispatch requests go to support for manual handling;
   neither a customer cancellation button nor an automatic paid-refund action is
   promised.
4. The unsupported universal 120-second quote claim is removed. The drafts describe
   checkout revalidation and reconfirmation without promising price/stock reservation.
5. Production access/refresh/session cookies are described as Secure, HttpOnly and
   SameSite=Lax. The CSRF cookie is deliberately readable by the application.
   Blanket cookie/password encryption claims are removed; identity-provider handling
   is described without exposing security credentials.

The approved business decisions are applied consistently:

- Return/exchange requests within 15 days after physical delivery.
- At least 98% original fragrance volume remaining for both perfumes and attars,
  with the same original-packaging/integrity
  conditions. The old 97–98% range and an assumed 1–2-spray allowance are removed.
- Damage reporting within 48 hours, with the existing photographs-or-video evidence.
- Ordinary change-of-mind requests are exchange only when the merchandise subtotal
  after discounts, excluding delivery charges, is strictly above PKR 10,000, subject
  to applicable consumer rights. Exactly PKR 10,000 does not trigger this rule. The
  restriction is not applied to incorrect/damaged-delivery remedies.
- Approved refunds by bank transfer; product-return refund processing targets
  approximately 14 days **after inspection**, replacing the old one-week statement.
- Unopened testers and unopened Discovery Packs are eligible under standard return
  conditions. Opened testers and opened packs are excluded from ordinary change-of-mind
  returns/exchanges; damaged/incorrect-delivery remedies remain separate.
- Approved paid pre-dispatch cancellation refunds are handled manually by bank
  transfer with a 14-day processing target beginning upon cancellation approval. This is distinct from product-return
  refunds, which target approximately 14 days after inspection.
- Customer-paid courier charges for change-of-mind returns; Royal Fusion-paid
  applicable courier charges for incorrect/damaged deliveries. Existing ordinary
  outbound-charge and replacement-dispatch conditions are retained, not expanded.
- Manual inspection, refund handling, payment verification and paid cancellation
  are distinguished from automated website functions.

Existing valid content is retained: nationwide coverage, the 3–4-day delivery
estimate and its caveats, courier/tracking guidance, customer-address responsibilities,
guest-order claiming, fragrance variability, PKR pricing, coupon restrictions and
the existing governing-law/consumer-rights reservation. The payment-verification
caveat makes clear that the delivery estimate is not a dispatch guarantee.

Privacy wording also describes refund bank details and moderated public reviews,
avoids unsupported confidentiality/encryption guarantees, and applies the Owner-approved
retention schedule: orders/invoices and payment/refund records for six years after
the relevant tax period; accounts while active, subject to legitimate deletion
requests; support correspondence for two years after resolution unless needed for
transactions/disputes; outstanding disputes/legal records until resolved and
retention obligations are satisfied. Reviews and deletion requests are handled
manually, with applicable legal exceptions. No automatic deletion is promised or
implemented.
The owner-confirmed business address, billing email and WhatsApp are retained.
All four drafts cover Royal Fusion's website, its temporary Vercel address and any
future official Royal Fusion domain. Canonical configuration is unchanged; no
future domain or legacy contact placeholder is invented. Email addresses are plain text in the proposed rich text, so unsupported
mailto annotations are not introduced.

## Confirmed support procedures and retained business details

| Detail | Exact existing value or instruction | Evidence and treatment |
|---|---|---|
| Business name | Royal Fusion | Existing policy source copies and shared policy layout. |
| Business address | Shop #544, Saddar Bazar, Attock Cantt, Pakistan | Existing Privacy/Terms copies and `frontend/src/components/layout/PolicyPageLayout.tsx`; retained in all four drafts and confirmed by the owner. |
| Policy/support email | billing@royal-fusion.com | All four policy source copies and shared policy layout; retained as confirmed by the owner; mailbox delivery was not tested. |
| WhatsApp display | +92 3278647667 | Existing policy source copies; retained exactly as confirmed by the owner. |
| WhatsApp destination | https://wa.me/923278647667 | Existing policy links; preserved in proposed Portable Text. |
| Existing website reference | royal-fusion.com | Privacy and Terms source copies. Confirm preferred customer-facing reference. The previously approved temporary canonical origin is https://royalfusion.vercel.app; no canonical configuration is changed here. |
| Payment destination instruction | Transfer the quoted order amount to the designated Pakistani bank account. | Existing Terms source. Authorized Royal Fusion WhatsApp/email support provides the bank-transfer instructions. No bank name, account title, IBAN or account number is invented in these files. |
| Legacy transfer instruction | "Transfer to the listed account after checkout." | `backend/server/data/db.json`, Bank Transfer instructions. This is prototype wording, not proof that current checkout displays bank details; do not carry that promise into the drafts. |
| Current customer payment feedback | "Your bank transfer payment is awaiting verification." | `frontend/src/pages/CheckoutSuccessPage.tsx`; describes payment state, not a complete payment-evidence submission process. |
| Staff verification instructions | "Reason / verification note"; "Payment reference"; "Verify Bank Transfer"; confirmation: "Confirm that the funds have actually been verified?" | `frontend/src/admin/AdminOrderActions.tsx`. Staff workflow has a required verification reason and an available reference field; it is not a customer proof-upload interface. |
| General return request | Order Number, item name and reason for return | Existing Returns source; retained. |
| Damage evidence | Clear photographs **or video** of the parcel and defective/affected item, within 48 hours of delivery | Existing Returns source. No mandatory unboxing video, label photograph, receipt upload or additional evidence requirement has been invented. |
| Return shipping destination | Support confirms eligibility and provides the authorized return shipping address | Existing Returns source. The business premises are not automatically designated as the returns address. |
| Refund recipient details | Bank Name, Account Title and IBAN for the customer's designated Pakistani bank account | Existing Returns source; retained. These are required customer details, not Royal Fusion payment-account details. |

Other customer-facing values found only in **legacy prototype JSON** are
hello@royalfusion.pk, +92 300 0000000, WhatsApp +923000000000 and "Karachi, Pakistan".
They conflict with the policy contact block and appear to be placeholders. They
are reported as existing legacy values only; none is adopted as current business
information or copied into these drafts. No additional policy-specific email address
was found in the inspected policy sources.

The inspected current payment settings contract supports payment-method names and
activation, not a complete bank-instruction field. Current checkout has no dedicated
customer payment-proof upload. The approved operating procedure now supplies bank instructions through authorized
support; customers submit Order Number plus transaction reference or evidence by
WhatsApp/email, and staff verify funds received. Return requests use the same
channels; support reviews eligibility and supplies the authorized return address.
No bank-account values or extra evidence requirements are invented. Configurable
instructions and existing fallback/announcement inconsistencies are tracked in
`STORE-SETTINGS-FOLLOW-UP.md` for the separate Store Settings phase.

## Contradictions intentionally left in other sources

| Source | Remaining wording / inconsistency | Later authorized correction needed |
|---|---|---|
| `frontend/src/data/faqs.ts` | 15 days with 97–98% perfume remaining | Change the volume condition to at least 98%; preserve the approved 15-day period and original packaging. |
| Same FAQ file, bulk-order answer | Free shipping and exclusive packaging options | The standard shipping rule is approved; a separate exclusive-packaging offer has not been confirmed in these decisions. Confirm that offer separately; no packaging entitlement is added to these drafts. |
| `shared/metadataPolicy.js`, shipping description | Free delivery "strictly over PKR 5,000" | Use the inclusive after-discount merchandise-subtotal rule, excluding delivery charges. |
| Same file, returns description | 97–98% perfume remaining | Use at least 98%. |
| `backend/server/data/db.json`, legacy Return Policy | 7-day return policy on eligible unused products | Retire or reconcile separately; never restore this as production policy authority. |
| `frontend/src/pages/ProductDetailsPage.tsx`, Returns information card | 7-day return policy on eligible items | At coordinated cutover replace with a neutral reference to the approved Returns policy; no change applied now. |
| `frontend/src/services/publicSettingsMapper.ts`, shipping text | Can project historical `returnPolicyText` into the storefront DTO | At cutover stop projecting the obsolete text, using the existing empty-string DTO representation. Preserve saved rows and other shipping fields. |
| Same JSON, legacy contact/payment content | Conflicting contact placeholders, incomplete transfer instructions and payment-provider placeholders | Owner confirmation and a separately authorized cleanup; do not treat prototype payment providers as available. |
| Historical shipping/announcement fallback findings | The subsequent Store Settings correction removed active PKR 250 / PKR 7,000 bundled claims | See `docs/STORE_SETTINGS_ADAPTER.md`; do not repeat that implementation or change saved announcements during policy cutover. Legacy JSON is preserved. |
| Current four public React policy pages | Still contain the original technical/return wording, including one-week refunds | Intentional until a reviewed, separately authorized cutover. No current public page is modified here. |

The About page's general 15-day assurance is consistent with the approved period;
no new contradiction is asserted merely because it omits detailed eligibility rules.

## Remaining launch prerequisites

The website scope, confirmed contacts, support/payment submission procedure,
return-request channel, threshold basis, unopened eligibility and paid-cancellation
refund timing are approved. Do not request those decisions again.

1. Retention content approval is complete. Authorized staff must carry out the
   approved manual retention reviews and deletion-request handling; these periods
   are policy commitments, not automatic deletion implemented by the application.
2. Keep effective dates unassigned until actual public activation. Use the actual
   Asia/Karachi calendar day; do not use this review date, a planned/rehearsal date
   or a native update timestamp. Review dates again if activation crosses midnight.
3. The support team must have actual authorized bank instructions and a return
   destination available for the approved manual process. No account value belongs
   in this preparation. Retained return evidence is Order Number, item name and
   reason; damage reports within 48 hours include photographs **or video** of the
   parcel and affected item. No unboxing-video, label or receipt-upload requirement
   is added. Customers must use the confirmed WhatsApp/email support channels.
4. The corrected dashboard DTO and local backend reload have passed the Owner
   runtime checkpoint. The CMS-aware sitemap adapter is loaded in the serving
   local backend; enabled-source behavior remains fixture-verified while discovery
   is held. Actual production deployment, routing and published-document delivery
   remain separate from isolated fixture checks. Preserve the Owner wildcard gate and
   private/no-store preview; do not create staff permissions or bypass authentication.
5. Apply `coordinated-content-corrections.proposed.json` only as part of the eventual
   authorized cutover. Its exact-match/source-hash preconditions prevent blind
   overwrites. FAQ, bundled SEO and retired legacy text are unchanged now. Preserve
   historical snapshots, and do not use legacy seven-day wording as a fallback.
6. Studio-only creation is complete. Separately approve native publication, public release-control activation,
   approved-content snapshots and the recovery procedure. The existing Sanity
   Administrator is already designated as content/recovery operator. Direct API
   authority remains distinct from Studio button restrictions. Restore approved
   CMS revisions during recovery; disabling delivery would restore obsolete static
   components unless a separately approved emergency snapshot release exists.

The existing 3–4-day estimated delivery wording and caveats are retained. Shipping
fallback values, announcement inconsistencies and future configurable bank copy are
tracked separately, not silently changed during policy preparation.

See `AUTHORIZATION-ASSESSMENT.md` and `ACTIVATION-RUNBOOK.md` for boundaries and the
controlled sequence. Those documents describe future authorized operations; they
do not authorize shared-dataset writes or activation now.

## Proposed Sanity content

`sanity-content.proposed.json` contains four fixed native-draft document proposals
with `_type: policyPage`, the prepared IDs, exact routes, titles and text-only
Portable Text. It is a local review envelope, not an executable mutation script or
an import-ready NDJSON file. It deliberately omits `effectiveDate`, `_rev` and
`_updatedAt`; Sanity supplies revision/update metadata, and effective dates must
be assigned to the actual public activation date, only during authorized activation. There is no custom publication status or competing SEO.

The body content matches the Markdown drafts, excluding front matter and the H1
used as the document title. Only prepared headings, paragraphs, bullet lists,
strong emphasis and validated HTTPS/root-relative links are used. No raw HTML,
JavaScript, CSS, image uploads or unsupported mailto links are included.

Because effective dates are intentionally missing and activation is held, these
are **not publishable documents yet**. No Sanity write, content transfer, activation, public policy edit,
commerce change, migration, build, restart or deployment has been performed.

## Final consistency and safeguard checks

The four proposed bodies are checked against the existing Portable Text validator, fixed-ID/title/
route checks, body bounds and approved-rule checks. The two return-related drafts
now use the same after-discount merchandise-subtotal basis excluding delivery,
strictly-above-PKR-10,000 boundary, unopened eligibility and 14-day paid-cancellation
refund target starting upon cancellation approval. Perfumes and attars have the same
98% minimum-volume and original-packaging requirements. Product-return refunds retain
approximately 14 days after inspection.
All four retain the confirmed address, email and WhatsApp. Dates remain unassigned.

The original public policy sources and byte-for-byte review copies still match
their saved manifest hashes. Both release controls remain false. Read-only Sanity
metadata/role checks and anonymous HTTP protection checks are recorded in
`AUTHORIZATION-ASSESSMENT.md`. The latest existing-Owner browser request succeeded;
no mutation verification is claimed. No full suite, build, migration, restart or document write was run.


## Dashboard source-reporting correction

The updated service reports native publication counts separately: published-only,
draft-only, published with a draft, and no CMS document. Total published versions
and total drafts remain explicit API totals for compatibility. The dashboard has
five cards: Total Policy Pages, CMS Published (published-only), Draft Only,
Published with Unpublished Changes, and Static Content.

Static Content is selected only by a disabled frontend delivery build. With aligned
enabled releases, valid published documents select CMS Published and a draft-only,
missing or invalid published document selects CMS Unavailable; there is no static
fallback. The published effective date is kept separate from draft metadata.
Backend and frontend control mismatches trigger a warning, and an old backend
contract explicitly asks for restart. These indicators describe the selected source,
not proof of all-browser freshness or a live provider-availability guarantee.

## Earlier preparation file scope

Policy/release-related code changes: `backend/server/services/policySource.js`,
`shared/contracts/policyV1.ts`, `frontend/src/admin/AdminPolicyPages.tsx`,
`frontend/src/admin/AdminPolicyPages.css`, and the new
`frontend/src/services/policyDeliveryPresentation.ts`. Focused checks are in
`backend/server/tests/policies-v1.test.js`,
`frontend/tests/policyDeliveryPresentation.test.mjs` and
`frontend/tests/policyPagesBrowser.test.mjs`.

Local review files: the four Markdown drafts, this README,
`sanity-content.proposed.json`, `AUTHORIZATION-ASSESSMENT.md`,
`ACTIVATION-RUNBOOK.md`, `coordinated-content-corrections.proposed.json`, and
`STORE-SETTINGS-FOLLOW-UP.md`. Original source copies remain unchanged. No active
FAQ/SEO/legacy content, commerce function, permission, credential or release control
is changed. The historical `docs/POLICY_PAGES_PREPARATION.md` also records the latest source
contract preparation. That DTO's runtime checkpoint is complete. A separately
authorized backend restart is required to load this phase's new sitemap adapter.


## Earlier focused verification (historical)

- Three targeted backend checks passed for native-state counters, static/CMS/
  unavailable selection (including invalid published content), and Owner-only
  read/preview authorization with write/query denial. Enabled modes used isolated
  injected fixtures only; the actual release controls were not enabled.
- Two presentation checks passed for aligned static/CMS configurations, mismatched
  releases and an old backend contract.
- Three isolated browser checks passed for dashboard/private-preview behaviour,
  source/mismatch indicators and unchanged static policy routes/aliases.
- Frontend TypeScript validation passed. Local proposal bodies pass the existing
  Portable Text validator and approved-rule consistency checks. Original policy
  source copies and the active FAQ/SEO/legacy source hashes remain unchanged.
- The existing authenticated Owner session successfully read the protected endpoint
  through the frontend proxy. Its fresh result reported four static routes, zero
  CMS documents and disabled editing links. This is separate from isolated fixtures;
  the subsequent Owner runtime checkpoint confirmed the corrected DTO. This is
  historical evidence, not a new authenticated browser check in this phase.

No full suite, production build, migration, document write, permission/credential
change, commerce change or release-control activation was performed.

## Authorized publication preparation — 6 December 2026

Only the unresolved Privacy retention paragraph and its review status were updated
in the approved Markdown. The structured proposal contains the same five approved
periods and manual-review wording. The other three proposed policy bodies are
unchanged; no effective date, native revision or native update timestamp is assigned.

The CMS-aware sitemap dependency is implemented locally. The existing public policy
service now supplies one bounded published-only snapshot; after a future cutover
all four fixed policies must have valid identities, routes, dates and safe bodies.
The sitemap revalidates the CMS source and canonical identities and uses actual
published update timestamps. Missing, invalid, unpublished or unavailable policies
fail generation; no obsolete static content or partial XML is substituted. With
delivery disabled, policy reads are skipped and static sitemap behavior is unchanged.

The coordinated proposal now targets `shared/metadataPolicy.js` and records fresh
SHA-256 fingerprints for all seven current source files. FAQ copy specifies at least
98% remaining fragrance volume for perfumes and attars; shipping SEO specifies the
inclusive PKR 5,000 after-discount merchandise threshold excluding delivery; returns
SEO specifies at least 98%. Legacy suppression is prepared for the existing public
projections only: omit `shipping.returnPolicyText` and exclude the `return-policy`
page; the frontend legacy-text mapper must also stop projecting that field. Replace
the product details card's separate seven-day claim with the neutral policy
reference in the proposal. Historical records remain untouched, including any
directly readable public settings rows; presentation suppression does not erase or
privatize historical storage. These replacements are **not applied**
to current public sources and require the coordinated activation release.

Changed files in this phase:

- `backend/server/services/policySource.js`
- `backend/server/services/siteDiscoverySource.js`
- `backend/server/services/siteDiscovery.js`
- `backend/server/tests/policy-publication-preparation.test.js` (new)
- `docs/policy-content-review/revised/privacy-policy.md`
- `docs/policy-content-review/revised/sanity-content.proposed.json`
- `docs/policy-content-review/revised/coordinated-content-corrections.proposed.json`
- This README, `ACTIVATION-RUNBOOK.md`, `AUTHORIZATION-ASSESSMENT.md` and
  `STORE-SETTINGS-FOLLOW-UP.md` in the same directory
- `docs/POLICY_PAGES_PREPARATION.md`
- `docs/SEO_SITEMAP_ROBOTS.md`

Focused checks:

| Check | Actual result |
|---|---|
| Backend `node --test backend/server/tests/policy-publication-preparation.test.js backend/server/tests/policies-v1.test.js backend/server/tests/site-discovery.test.js` | 28 passed, 0 failed |
| Frontend `node --test tests/policyDeliveryPresentation.test.mjs tests/metadataFoundations.test.mjs` | 12 passed, 0 failed |
| Frontend `RF_BROWSER_CHANNEL=msedge node --test tests/policyPagesBrowser.test.mjs` | Final full run: 5 passed, 0 failed. An initial permission-message timeout passed on isolated retry and full rerun; no application/test assertion was changed. |
| `node --experimental-strip-types --test sanity/tests/policy.test.mjs` | 1 passed, 0 failed; Studio hold and existing schema/workflow preservation |
| Frontend `npx tsc -b --pretty false` | Passed |
| `npm run build --workspace frontend` | Passed; existing Vite warning for chunks larger than 500 kB |
| Final scoped validation | `git diff --check` and explicit checks of all 13 changed/new files passed; all seven staged source hashes, four public policy files and four source copies match their recorded hashes |

After extending the staged proposal to cover the additional product-card claim and
frontend projection, the six new preparation regressions were rerun: 6 passed,
0 failed. No broader regression suite was run.

All mutation/provider scenarios use isolated fixtures, not the connected dataset.
The static policy route/alias browser check also confirms the four public source
files and historical source copies remain byte-identical to their manifest hashes.
No connected records, permissions, credentials, environment values, commerce logic
or existing services were changed. Studio editing, policy delivery, sitemap and
robots holds remain disabled. Release 015 retains its approved fingerprint; the
intentional checkout test change and deleted root `vercel.json` are preserved.

**GO for local publication preparation; publication remains held.** Next mandatory
action: Owner authorization for the Studio-only draft-entry stage and its narrowly
required service/configuration steps, with an identified authorized Sanity operator
and approved recovery procedure. Keep website delivery static during draft review.
Actual dates, publication, coordinated public-copy/projection edits, serving-adapter
runtime verification and CMS delivery require the later controlled activation gate.
The new sitemap code needs a separately authorized backend reload/deployment before
that gate; no service was restarted here. No further content rewrite is required.

## Executed Studio-only draft-entry checkpoint — 6 December 2026

**GO — authorized draft-entry stage complete. Public publication remains held.**

Preflight used the existing authorized editorial read service and confirmed zero
policy documents. The existing Owner session and signed-in Sanity Administrator
were verified before entry; the Owner designated that Administrator as content and
recovery operator. The existing project/dataset remain `6n1y88j4` / `production`.
No role, credential, token or provider permission was changed.

Only `shared/policyPages.js` changed application behavior:
`studioEditingEnabled: true`, `publicDeliveryEnabled: false`.
The current fixed schema/Studio navigation was reused. Four native drafts were
entered through Studio's existing Portable Text editor and autosave, using rich
text derived from the frozen approved proposal. No document mutation API, import,
custom editor or credential extraction was used. Titles/routes were the fixed
singleton template values. Publish was never clicked; all dates remain null.

| Native draft ID | Verified native revision | Blocks | Approved-content SHA-256 |
|---|---|---:|---|
| `drafts.policy.privacy-policy` | `b337aeb5-7c42-4531-bb8b-f29c850244d4` | 32 | `418ab480703cf123db30e36bbae3f39f72a1628379d39bc485f8c94c1cb46ada` |
| `drafts.policy.returns-refunds` | `0b13ffb9-b228-463a-b1f5-06c946993108` | 35 | `5da53c02ed6853b2e4b2a94baf8c5766f3eac9a646425a561291ada6bff3f04f` |
| `drafts.policy.shipping-policy` | `8c7968c1-ca66-4171-9326-f55fcd79fe33` | 22 | `ff263ede71a37dec6c2a7b1ff2f824c329153cc6f788e9e03b224d50ebdc31fe` |
| `drafts.policy.terms-and-conditions` | `3205a028-a7ce-478f-9b22-97472ef85e73` | 33 | `5bf84b6fc049888fce1365992450db60deed1cac297c8112578fdbe3fe9b2001` |

The fingerprints above cover exact title, route, block order/styles/list levels,
text, decorators and resolved link destinations. Studio-generated block/span and
annotation keys are normalized solely for this semantic comparison; they are not
forced to the local proposal's sample keys. All four normalized bodies equal their
approved proposals. The raw native snapshots and their separate SHA-256 values are
retained in `verification-4.json`; a final independent editorial read confirmed
unchanged native revisions and content. There are exactly four fixed native drafts,
zero published policies, no alternate identities and no assigned effective dates.

### Services and actual runtime evidence

- Backend: previous PID **108**, replacement **11344**,
  `http://127.0.0.1:4177`; exactly one listener. Only the identified backend was
  stopped. It has no application shutdown/drain handler; the targeted process stop
  was followed by an independent persistent launch using the same executable,
  `node server/index.js`, working directory and unchanged environment files.
- Studio: listener PID **12436**, `http://127.0.0.1:3333`, started with
  the documented `npm run dev --workspace @royal-fusion/studio`; launcher PID 18688.
  The existing authenticated Administrator session remained available. The shared
  control was loaded by Studio reload; no second Studio instance was started.
- Frontend: existing PID **22208**, `http://localhost:5173`, retained
  without restart. The existing Owner session survived the backend restart.
- Three health checks at 11:28:14Z, 11:28:20Z and 11:28:25Z returned **HTTP 200**,
  configured authentication and **healthy Supabase connectivity**. The historical
  health provider label `json` was not treated as a Supabase failure. Startup stderr
  is empty; startup/process logs are preserved in the recovery directory.
- The real Owner protected policy GET returned the complete valid contract:
  total 4, published 0, draft-only 4, unpublished changes 0, missing 0, static 4,
  CMS selected 0, unavailable 0. All four native revisions match the editorial
  snapshots, editing is true, delivery is false, effective dates are null and
  secure preview availability is false. The Owner dashboard displays the same
  states and the four fixed Edit Policy links.
- Actual browser-rendered public routes retain the existing static pages:
  Privacy (5 sections), Terms (9), Shipping (6), Returns (7), with their unchanged
  original first headings. The new retention wording is not publicly exposed.
  Their source files still match the original review manifest.
- Anonymous policy GET and private preview GET both return **401**, private/no-store.
  All four public policy API routes return held **404**, no-store. Sitemap and
  robots return held **404**, no-store. Their publication controls remain false.
- Studio Validation shows **Effective date — Required** for the undated drafts.
  The settled Publish control is disabled. This expected validation also prevents
  the existing secure preview; it does not make the saved body invalid or authorize
  a temporary date. Review undated text in Studio/local files. Administrator direct
  API authority remains as documented; Studio validation is not server-side IAM.

### Recovery evidence and preservation

Access-controlled directory outside Git:

`C:\Users\DCS\AppData\Local\RoyalFusion\Recovery\policy-drafts-20261206\`

Inheritance is disabled; only the current Windows user and SYSTEM have FullControl.
Evidence includes the original empty inventory, approved proposal, prior policy
control, preservation baseline, service startup logs, all save checkpoints, native
revisions/raw bodies, final runtime verification and `recovery-plan.json`.

- Approved proposal file SHA-256: `7319a1d8bb7e97699650a0cbd8066af07a8934a2081e43a73384b87274c769ee`.
- Initial empty inventory SHA-256: `a751559648f998f9a771358ce3d855d36239c0cfcb337fc1b3fe3943a9de91f7`.
- Final native snapshot file SHA-256: `fffe34b741e405b9590ce4830e9cffd468fb324ab50a16ba2ae75b68daf76651`.
- Final verification file SHA-256: `f31acf3d31e553c5b29468f6c2eac76b9f240f7fdd720c6289ed05c149a3d004`.

The approved proposal itself is unchanged. All 15 protected baseline files other
than the explicitly authorized Studio control match their preflight hashes,
including both environment files, Release 015, the intentional checkout test,
metadata policy, discovery holds, legacy records, FAQ, public mapper, product card
and all four static policy sources. The seven staged-copy hashes still match.
The intentionally deleted root `vercel.json` remains absent. Ordering restrictions
and media V2 remain unchanged; no SQL, Supabase mutation, public copy correction,
SEO activation, hosting change, commit, push or deployment was performed.

For recovery, stop on an uncertain save or conflicting revision and read the same
fixed draft before any further write. Preserve partial work and the snapshots;
do not create an alternative ID, delete, publish or overwrite unknown content.
Use this same authorized Studio operator and approved snapshot only after the
state is reconciled. Public delivery stays on the original static source. No
recovery rollback was necessary in this stage.

### Focused checks and next mandatory gate

The two existing backend policy suites passed **13 checks**; the Studio workflow
check passed **1 check**. Their hold-specific assertions were updated only to the
now-authorized editing state, retaining disabled public delivery, fixed identities,
Owner access, safe media/content boundaries and forbidden generic/destructive
operations. No full suite or build was run for this runtime stage.

Scoped diff, whitespace and conflict checks passed for this stage's six files:
`shared/policyPages.js`, the two backend policy test files, the Studio policy test,
this README and the activation runbook. `evidence-manifest.json` fingerprints 17
stable recovery artifacts, excluding live service logs; its SHA-256 is
`a458bf59a1e93cf0169ae7ab910b622accad192782cddd6b9d629d40c23a9777`.

Next: Owner review of these saved undated drafts, then separate authorization for
the actual publication/cutover window. Assign effective dates only during that
window, review exact dated revisions through private preview, preserve new approved
snapshots, publish all four native documents, and apply the still-staged FAQ/SEO/
legacy-projection changes together with the approved CMS delivery release. None
of those publication actions is authorized or executed by this completed stage.

## Deployment preparation checkpoint — 7 December 2026

The existing finalized policy content is Owner-approved for the coordinated
pre-launch window; no additional content review is required. See
`ACTIVATION-RUNBOOK.md` and `docs/PRELAUNCH_DEPLOYMENT_READINESS.md` for the
committed-source checks, outstanding CI/hosting gates and dated-snapshot,
all-four-publication, matched-artifact cutover and recovery sequence. This task
does not date/publish drafts, apply staged wording corrections or enable delivery.
Earlier review/authorization requests above are historical and are superseded by
the 7 December Owner authorization checkpoint in the runbook.
The planned Belmo settings are Owner-reviewed but unsaved until the coordinated
window. Reviewed Vercel source configuration is included with the run-20 fixes;
it does not publish policies or activate delivery.


CI source fingerprints normalize CRLF to LF without changing other text bytes.
The private prototype database fingerprint remains in `privateRecoverySourceHashes`
in the coordinated correction proposal. It must still be checked against the
protected recovery copy at cutover; private business data is never packaged in CI.
Synthetic legacy projection fixtures verify suppression and exact preservation of
historical records. Public wording and delivery controls remain unchanged.


## Isolated policy-only artifact — 13 December 2026

This checkpoint supersedes the historical held-delivery statements only in this
isolated worktree. Live deployments and the original main checkout are untouched.
See `docs/POLICY_ONLY_RELEASE.md` for the exact baselines, inventory, verification,
publication gates, sequencing and rollback restrictions.

- Vercel production: `481c48647dfa39bedec7892f49bbba740fcc2898` (current Production
  Deployment source, verified read-only in the Vercel project dashboard).
- Belmo production: `b4cb10850a15cb78e17bce4602861813f3abbbc0` (Running deployment
  source, verified read-only in the Belmo dashboard; auto-deploy Disabled).
- Original main: `52a630c44973156f5ac8b01e129a836c36cab631`, preserved. The artifact
  starts at the deployed frontend commit; backend code matches the Belmo baseline.
  Their only shared runtime difference is the already-deployed Smart Finder title.
- The artifact sets public CMS policy delivery true and retains Studio editing true.
  The exact approved FAQ, shipping/returns shared metadata, product Returns copy
  and three legacy projection retirements are applied locally together.
- The amended Privacy Markdown and complete 36-block proposal are copied exactly
  from committed main; no approved policy is rewritten. The verified draft revision
  is `fb5157a1-d194-43c3-8491-e6be586ee041`; accidental published Privacy revision
  `M0n8eZKV3M6veliSVBw0sZ` remains part of the recovery history. This preparation
  does not re-read or mutate connected content or assign effective dates.
- Request a Fragrance application code, routes, API mounts, Admin module, navigation
  and homepage promotion are absent. No migration is added or executed.
- Sitemap/robots remain held; ordering, dispatch/linking, media V2, metadata
  activation, credentials and hosting settings are unchanged.

At the separately authorized release window, take fresh native snapshots, assign
actual PKT activation dates and verify exact dated draft revisions through Owner
preview before native publication. All four valid published policies must pass
readback before deploying the policy-enabled backend, then the matching frontend.
Do not return to obsolete static policies after cutover. Do not deploy the later
Request a Fragrance source until the approved CMS controls and coordinated copy
are carried forward into that source without regression.


### Policy-only artifact verification result

**POLICY-ONLY RELEASE READY FOR REVIEW** — 43 distinct focused checks passed
(30 backend, 12 frontend/presentation/browser, 1 Studio). TypeScript, frontend
production build, changed backend syntax and scoped diff validation passed.
The existing chunk-size warning is non-blocking. Initial failures were corrected
static-source/DTO fixture assumptions; public guards and assertions remain strict.
The artifact's exact 23-file inventory and detailed results are in
`docs/POLICY_ONLY_RELEASE.md`. Main and its unstaged root deletion, the excluded
checkout test, all live services, connected records and release controls remain
untouched. No commit was created. Dates, native publication, authorized deployment
and serving-site verification remain mandatory before public cutover.
