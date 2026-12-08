# Custom Policy Pages preparation

## Release holds and existing delivery

`shared/policyPages.js` defines the four fixed singleton IDs and exact established
routes. `policyRelease.studioEditingEnabled` and `publicDeliveryEnabled` are both
false. No environment flags, permissions or records were changed. No browser/query
parameter can enable them. Separate approval is required before changing a hold.

All existing static policy bodies, aliases, Footer/registration/checkout links and
policy layout remain intact. The inert route wrapper returns the original static
component without a CMS public request. Blog, testimonial and review ownership is
unchanged. No Supabase schema or migration is introduced.

## Prepared CMS workflow

The existing unregistered policy starter is replaced by a constrained text-only
Portable Text schema: fixed identity/route validation, title, required owner-supplied
effective date, native drafts/publication and native `_rev`/`_updatedAt` metadata.
There is no independent custom status, arbitrary slug, HTML, CSS, script, SEO owner
or initial effective date. The registration branch remains inactive.

Prepared singleton Studio navigation and fixed initial-value templates supply each
route/title. Generic policy creation/templates are removed. Policy actions are
entirely unavailable while held; after separately approved activation only the
allowlisted native publish/discard-changes/restore actions remain. Delete,
duplicate, unpublish and other actions are excluded. Existing non-policy document
actions are unchanged. Native validation and revision-aware editing are retained.

These are Studio workflow safeguards, **not server-side Sanity ACLs**. Existing
Sanity editors may have direct API capabilities to mutate, create, delete or
unpublish policy documents. No role was broadened or modified. Before activation,
the owner must review the actual Sanity roles, direct API access, publish authority,
history/retention availability, and required approval/audit guarantees. This phase
does not claim immutable audit history or a server-enforced two-person approval.
The application readers independently reject unknown IDs, route mismatches,
duplicates, release versions, invalid bodies and oversized snapshots; they never
make arbitrary documents/routes public. Missing/unpublished documents fail closed.

## Royal Fusion Admin and authorization gap

`/admin/editable-pages` is a dedicated fixed listing. The updated cards are Total
Policy Pages, CMS Published (published-only), Draft Only, Published with Unpublished
Changes, and Static Content. Native publication state is distinct from the delivery
selected by the frontend/backend release settings; mixed versions warn explicitly. The API also retains total published/draft version counts for compatibility.
Static Content counts routes selected by the disabled frontend; aligned enabled
releases select valid published CMS content or report it unavailable, never static
fallback. The current release controls remain disabled. Metadata
is fetched through the existing authenticated, raw-perspective, CDN-bypassing
server reader after token identity validation. No bodies are returned by the
listing, even though its bounded source snapshot validates preview availability.

`GET /api/v1/admin/policies` and `GET /:key/preview` require the existing authenticated
administrator session/MFA path and **Owner wildcard `*`**. No existing staff key
explicitly authorizes policies; `seo.manage`, `blogs.manage`, `homepage.manage` and
the legacy undefined `editablePages.manage` are not accepted. Staff policy access
requires a separately approved permission/role plan. Owner access does not grant
Sanity editing rights. No new privileged token or write HTTP endpoint exists.

Private previews load only through the protected endpoint into a modal; no bearer
preview URL, draft public route, provider identity or Viewer token is exposed.
Responses are private/no-store, query overrides are rejected and reads are limited.
No mutating endpoint exists, so no CSRF bypass is introduced. Existing audit and
authorization infrastructure is preserved; no publication audit record is invented.

Loaded metadata remains visible during background revalidation. Requests are
abortable and sequenced; focus/visibility refresh is throttled and does not reset
the modal or scroll. Authentication denial clears private content. Preview content
is read-only and is not automatically refreshed/replaced behind the reviewer.

## Public preparation and failure behaviour

The separate token-free reader reuses the existing published-only client,
bounded deadline and `published` perspective, and explicitly excludes draft/release
IDs. The prepared public route returns 404 while disabled and constructs no client.
It has no administrative metadata or arbitrary GROQ/perspective override.

After a separately reviewed cutover:

- Reads are no-store at HTTP/CDN level; the visible browser revalidates every 60
  seconds and on focus/visibility, deduplicated with a 15-second minimum interval.
- The request timeout is 8 seconds. An accepted policy may be retained in memory
  for at most 5 minutes (expiry checked every 5 seconds), with an explicit warning
  if refresh fails. After that, an unavailable message replaces it.
- A missing, deleted, unpublished, malformed or unavailable CMS policy never
  silently restores the obsolete static body. With no accepted document, show a
  clear unavailable/concierge message; never expose drafts as a substitute.
- A definitive public 4xx response clears an accepted CMS policy immediately;
  bounded retention applies to transport/server failures, not a confirmed removal.
- There is no persistent browser cache or cross-user draft cache. A webhook is
  unnecessary for this initial no-store strategy; no webhook is installed.
- Existing canonical-origin configuration is reused; SEO metadata precedence and
  `/admin/seo` writes/permissions are unchanged. A future policy SEO refinement is
  a separate task. Article SEO stays in Sanity; commerce SEO stays commerce-owned.

Safe rendering reuses existing Portable Text validation and React rendering, with
text-only blocks and validated HTTPS/root-relative destinations. Raw customer or
CMS HTML is never interpolated. The present renderer does not support mailto links;
see the initial-content review README before transferring existing email links.

## Initial content and remaining approval

`policy-content-review/manifest.json` identifies all four exact source copies and
locally rendered HTML files. No content was transferred into Sanity. The separate
`POLICY_CONTENT_CORRECTIONS_PROPOSAL.md` distinguishes observed software behaviour
from unresolved owner commitments. Initial policy text, link treatment, effective
dates, role/permission safeguards, rollback/recovery responsibility and each
release hold need explicit approval. Do not activate on schema preparation alone.

The production backend needs a restart to load the new read-only routes, when
requested. This task does not restart services. Studio policy registration remains
off even if Studio reloads. No build, deployment, dataset mutation or live checkout
verification is needed or performed for this preparation.


## Modified and added files

- `shared/policyPages.js`
- `shared/policyPages.d.ts`
- `shared/contracts/policyV1.ts`
- `sanity/sanity.config.ts`
- `sanity/schemas/index.ts`
- `sanity/schemas/policyPage.ts`
- `sanity/policyWorkflow.ts`
- `sanity/tests/policy.test.mjs`
- `backend/server/index.js`
- `backend/server/schemas/blogV1.js`
- `backend/server/services/sanityEditorialSource.js`
- `backend/server/services/sanityBlogSource.js`
- `backend/server/services/policySource.js`
- `backend/server/routes/policiesV1.js`
- `backend/server/tests/policies-v1.test.js`
- `backend/server/tests/sanity-editorial-read.test.js`
- `frontend/src/App.tsx`
- `frontend/src/admin/AdminRoutes.tsx`
- `frontend/src/admin/adminConfig.ts`
- `frontend/src/admin/AdminSeoPage.tsx`
- `frontend/src/admin/AdminPolicyPages.tsx`
- `frontend/src/admin/AdminPolicyPages.css`
- `frontend/src/services/adminPoliciesApi.ts`
- `frontend/src/components/policies/PolicyDelivery.tsx`
- `frontend/tests/policyPagesBrowser.test.mjs`
- `frontend/tests/support/policyDeliveryFixture.tsx`
- `docs/SANITY_AUTHENTICATED_READS.md`
- `docs/POLICY_PAGES_PREPARATION.md`
- `docs/POLICY_CONTENT_CORRECTIONS_PROPOSAL.md`
- `docs/policy-content-review/README.md`
- `docs/policy-content-review/manifest.json`
- `docs/policy-content-review/privacy-policy.html`
- `docs/policy-content-review/privacy-policy.source.tsx.txt`
- `docs/policy-content-review/terms-and-conditions.html`
- `docs/policy-content-review/terms-and-conditions.source.tsx.txt`
- `docs/policy-content-review/shipping-policy.html`
- `docs/policy-content-review/shipping-policy.source.tsx.txt`
- `docs/policy-content-review/returns-refunds.html`
- `docs/policy-content-review/returns-refunds.source.tsx.txt`

## Focused verification results

- Six policy backend checks passed: identities/routes, native version states,
  authenticated reads, actual GROQ draft/release exclusion, safe content and
  Owner-only HTTP access, disabled public delivery and sanitized failures.
- Forty-four existing scoped Sanity/Blog backend checks passed, including protected
  listing and the reused published reader, token isolation, deadlines and errors.
- Eleven Studio checks passed, including the prepared hold and preserved existing
  schema registration, authentication, native blog actions and safe links.
- Four isolated browser checks passed: fixed dashboard/private preview and retained
  refresh state; unchanged static pages/aliases and byte-identical source copies;
  bounded warned cache during outages; immediate retirement after confirmed 404.
- Frontend application and Studio TypeScript validation passed. Scoped Git diff
  checks passed. New/untracked preparation files also received whitespace checks.

Fixtures only: no connected document mutations, migrations, live checkout actions,
full suites, production builds, environment/permission changes or service restarts.


## Latest local preparation

The current source/counter contract, finalized support copy and Owner-approved
retention schedule are documented in `policy-content-review/revised/README.md`.
The corrected dashboard DTO passed its Owner runtime checkpoint. Retention wording
is now complete in the local Privacy Markdown and structured proposal; reviews and
requests are manual, with legal exceptions and no automatic deletion system.
FAQ/SEO/legacy changes remain cutover-only proposals, refreshed against the current
`shared/metadataPolicy.js` source and public-projection implementation points.

The local CMS-aware sitemap adapter reuses validated published-only policy reads
and requires all four fixed documents after future activation, without obsolete
static fallback. Disabled delivery preserves static behavior and makes no policy
provider reads. Its serving-process reload/runtime verification remains a future
separately authorized step. No public policy, permission, credential, commerce
rule or release control is changed. No existing service was restarted.
