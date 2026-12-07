# Policy authorization and publication safeguards

Assessment: 3 December 2026, Asia/Karachi. This is not a policy effective date.
Read-only assessment only; no document, role, token or release control was changed.

## Evidence and boundaries

- Inspected the policy routes/service, Admin dashboard, authentication middleware,
  prepared Studio schema/workflow, shared registry and public renderer.
- Read project `6n1y88j4` with the existing server-side Viewer credential through
  the installed SDK's `projects.getById()` API. Two memberships were returned:
  one human Administrator and one robot Viewer. Personal names, identifiers and
  credentials are deliberately not reproduced here.
- Read the applicable role definitions with GET on the Sanity Access API at
  `/v2025-07-11/access/project/6n1y88j4/roles`. Administrator has
  `sanity-all-documents` / `mode` / `publish`, with history; Viewer has the same
  resource in `read` mode, with history. This management read did not change the
  application's configured Content API version `2025-01-01` or environment.
- Read dataset metadata: `production` currently reports `aclMode: public`.
- Current anonymous HTTP reads returned 401 for both `/api/v1/admin/policies`
  and `/api/v1/admin/policies/privacy-policy/preview`, with private/no-store.
  The public policy route returned 404 / `POLICY_DELIVERY_DISABLED` / no-store.
- The latest check used the existing signed-in Chrome Owner session to open
  `http://localhost:5173/api/v1/admin/policies` through the frontend proxy. The
  protected read succeeded with a fresh JSON result: four static routes, zero CMS
  published/draft documents and disabled editing links. No session material was
  extracted or fabricated. That historical read initially used the previous DTO;
  the later Owner runtime checkpoint confirmed the corrected source-reporting DTO.

These observations do not enumerate every organization-level grant, pending invite,
other credential, or out-of-band automation. The human Sanity Administrator has not
been independently linked to the Royal Fusion Owner account. Memberships and the
current roles' grants were inspected; no destructive capability was tested by writing.

## Who can do what

| Principal / boundary | Read and preview policies | Create / edit | Publish | Unpublish / delete |
|---|---|---|---|---|
| Anonymous Royal Fusion visitor | Existing static pages only while held; no private preview | No | No | No |
| Royal Fusion authenticated customer | No Admin policy access | No | No | No |
| Royal Fusion staff with SEO/Blog/Homepage permissions only | No policy API access under the existing gate | No policy API writer | No | No |
| Royal Fusion administrator with existing `*` wildcard | Protected listing/private preview; own authenticated session required | API remains read-only; a Studio link does not grant Sanity rights | No Royal Fusion publishing endpoint | No Royal Fusion mutation endpoint |
| Observed Sanity human Administrator | Native dataset reads, including drafts | Full content authority under its returned role | Yes | Direct API capabilities remain; UI restrictions do not revoke them |
| Observed Sanity robot Viewer | Dataset reads, including authorized draft/history reads | No mutation grant in the inspected role | No | No |

The Administrator/Viewer interpretation follows Sanity's
[role definitions](https://www.sanity.io/docs/content-lake/roles-concepts).
Publish-level content permissions include document management; Sanity's
[permission-level guide](https://www.sanity.io/learn/course/introduction-to-users-and-roles/defining-roles)
also explains the create/edit/delete/publish/unpublish scope. No new writer token
is required or proposed: initial editing must use the existing authorized Studio
sign-in after explicit authorization.

## Royal Fusion Owner gate

`backend/server/routes/policiesV1.js` applies `createAdminIdentity()` before checking
the server-resolved administrator permission list for `*`. Neither a displayed
role name nor a client-supplied role claim is sufficient. The middleware restores
the session, requires the administrator session class, and enforces AAL2 when
`adminMfaEnabled` is configured. This assessment does not change that setting.

The frontend uses `can('*')`; the server independently enforces the same boundary.
`seo.manage`, `blogs.manage`, `homepage.manage` and the legacy undefined policy key
do not grant policy access. The staff authorization gap remains deliberate.
Listing and preview are GET-only, private/no-store and rate-limited. Query/perspective
overrides and mutation methods are denied. No CSRF-protected write path is replaced
or bypassed by these reads. Session expiry/denial clears private dashboard content.

Royal Fusion Owner authentication and Sanity project membership are separate.
Approval of a policy in a local review file does not grant a Studio account access,
and a Sanity Administrator is not thereby a Royal Fusion Owner.

## Fixed identities, actions and direct API limitations

The four IDs/routes in `shared/policyPages.js` are the only application identities.
Prepared Studio singleton navigation and templates provide their route/title;
route is read-only, schema validation checks the ID-to-route match, generic policy
creation/duplication is unavailable, and the action allowlist omits delete/unpublish.
The schema has no arbitrary slug, custom status, HTML, script or CSS field.

Both release controls are still false. Policy schema registration, singleton
navigation and policy document action hooks are not activated in the current
Studio. Normal Blogs/Authors/Categories editing is preserved.

**These are workflow protections, not dataset write constraints.** An authorized
Administrator or equivalent credential can bypass this Studio, create other IDs,
alter routes/content, or delete/unpublish a document directly. Studio schema rules
are not a server-enforced approval workflow. The application independently rejects
unknown IDs, duplicates, mismatched routes and invalid content on reads, but cannot
prevent provider-side mutation by an Administrator. An invalid extra policy document
can make the bounded whole-policy snapshot fail closed for all four routes.

No two-person publication approval, immutable external audit trail or absolute
undeletability is implemented. If those are mandatory, keep activation held and
obtain a separately approved IAM/architecture change; do not advertise them as
existing controls or silently broaden staff permissions.

## Email links and safe rendering

The prepared Portable Text validator and renderer accept HTTPS and root-relative
links, not mailto annotations. The finalized proposals therefore keep
billing@royal-fusion.com as plain text and retain validated HTTPS WhatsApp links.
The shared static policy contact panel already contains a literal mailto link to
the confirmed billing address; that trusted code link remains unchanged.

Do not paste the old HTML or its mailto annotations into the CMS body. Doing so
would fail the current safe-link rules. Body email links would need a separately
approved validator/renderer extension if required; they are not necessary to use
the current plain-text proposals and existing contact-panel action. React renders
text; no raw policy HTML is interpolated.

## Draft isolation, dates and public exposure

Editorial reads use the server-only authenticated raw client without CDN caching;
private previews require Owner authorization. Public application reads use a
separate token-free published client plus explicit native draft/release exclusions.
The Viewer credential is never a frontend value or preview URL capability.

Sanity's default public-dataset behaviour allows anonymous reads of published
documents; application delivery flags do not make a natively published policy
private. Publish only in the approved activation window and do not put private
operational evidence or bank credentials in public content. See Sanity's
[authentication documentation](https://www.sanity.io/docs/content-lake/http-auth).

Effective dates are descriptive fields, not scheduling controls. The code validates
a calendar date but does not enforce that it equals the eventual public activation
date. The Owner/operator must enforce that rule. The private preview currently also
requires the date: perform preliminary undated review in Studio/local files, then
set the actual activation date and use the secure preview during the go-live window.
Do not fabricate a date to unlock a preview or backdate a delayed release.

## Delivery, failure and rollback limitations

Current public policy URLs still return their unchanged static components because
`publicDeliveryEnabled` is false. The public API does not initialize the CMS reader
while held. Changing a compiled control requires a separately authorized release;
these are not live Admin toggles or environment switches.

After an approved cutover, no-store public reads revalidate on a 60-second visible
interval and on focus (15-second request deduplication). Server/transport failures
can retain the last accepted policy temporarily with a warning, for a five-minute
in-memory window checked every five seconds; definitive 4xx removes it immediately.
With no usable policy the page shows an unavailable message, never an old static
body as an automatic substitute. Browser background throttling and in-flight reads
mean this is not an instant push-revocation guarantee.

Turning the delivery control off after cutover would select the original static
components, which contain superseded wording. It is **not a safe routine rollback**.
Restore the previous approved CMS revision through a controlled native draft/review/
publish sequence instead. If Sanity is down, a temporary static copy of the last
approved live CMS content requires a separate explicit emergency release; no such
snapshot switch or rollback service is currently implemented.

The source-reporting correction is now prepared locally. Native publication states
are separate from selected delivery: static, valid published CMS, or unavailable
CMS without fallback. Published effective dates do not come from private drafts.
The frontend compares its compiled delivery setting with the backend contract and
warns about mixed releases or an old backend that requires restart. The indicators
cannot certify all-browser freshness or live public provider availability. Existing
clients using an old disabled bundle still need a matching new bundle/reload.

The code change does not broaden authorization: Owner `*` remains the only allowed
policy administrator, the endpoint stays read-only, and previews remain private.
Only isolated fixtures may inject enabled release states; actual release controls
are unchanged. The Owner has now approved retention rules and manual review/request
handling; these do not create a new schema or automatic deletion mechanism.

No active anonymous draft exposure or unauthorized policy mutation path was found
in the inspected application boundary. **Activation remains held** until updated
adapter runtime verification, role-risk acceptance and release/
rollback readiness are complete. No permission changes or active safeguards were
weakened to complete this assessment.


## Current approved operating procedure

Authorized support supplies bank-transfer instructions through the confirmed billing
email/WhatsApp channel. Customers send their Order Number and transaction reference
or payment evidence; staff verify actual funds received before approval. Return
requests use those channels and support supplies the authorized return address after
eligibility review. The 14-day paid-cancellation refund target starts on cancellation
approval. No banking details, proof uploader, automatic approval or deletion is added.

Coordinated FAQ/SEO/legacy retirement is a saved cutover proposal only. Shipping
fallback amounts, announcements and configurable bank instructions belong to the
separate Store Settings follow-up. The prior read-only Sanity membership/grant
findings remain the recorded evidence; no membership or credential changed here.


## Latest local-preparation verification

Three focused backend checks passed for listing states/sources and Owner-only
read/preview authorization. Two source-presentation checks and three isolated
browser checks passed, including a mixed-release warning and unchanged static
routes. Frontend TypeScript, proposal/Portable Text validation and scoped diff
checks passed. All four actual localhost policy URLs returned HTTP 200 and their
static source hashes still match the original manifest.

The in-app browser service initially timed out (`service_info`). The supported
Windows accessibility controls then reached the existing authenticated Chrome
session and opened the protected endpoint in a temporary tab. A fresh successful
Owner JSON response was observed and the temporary tab was closed, returning to
the original policy dashboard. No authentication was bypassed and no token/session
was extracted. This live Owner read is separate from the passing isolated checks.
That response used the previous DTO; the subsequent Owner runtime checkpoint
verified the corrected contract. This phase adds only the held CMS-aware sitemap
adapter, which needs a separately authorized backend reload and runtime checks
before publication. Both release controls remain false, and all schema, permission,
credential and commerce restrictions remain intact.

## 6 December 2026 preparation update

Approved Privacy retention wording is now present in the local Markdown and
Portable Text proposal. Reviews and deletion requests are manual and retain legal
exceptions. No records are deleted or retention enforcement system introduced.
The existing authorization boundaries are unchanged: Owner-only private reads,
separate native Sanity Administrator authority, token-free published public reads,
and a server-only Viewer credential. No new IAM/provider read was made in this
phase; membership findings above remain dated evidence and require operator/risk
confirmation before release. The sitemap adapter adds no mutation or preview path.
