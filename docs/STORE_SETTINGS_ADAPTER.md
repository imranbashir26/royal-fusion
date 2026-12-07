# Guarded Store Settings adapter and six-tab workspace

## Current checkpoint — 5 December 2026

Release 014 is installed in connected Supabase. The owner reports that both post-migration diagnostics passed independent baseline comparison and the authenticated Owner GET returned HTTP 200, a valid non-null revision, and RELEASE_014_READY with writeAccess.enabled true. Local backend recovery previously verified sustained health, service-role RPC discovery, snapshot validity and unchanged settings; the original browser session was revoked, then the owner separately confirmed authenticated access. No live write was performed for this interface implementation.

The six-tab redesign reuses the guarded adapter. The separately authorized backend restart has now loaded the protected read-only shipping-configuration route (last verified backend PID 12844). Owner access, anonymous denial, the six tabs and sustained backend/Supabase health passed the preceding runtime checkpoint. The first Owner-authored contact save is now independently verified below. The writer contract and installed migration are unchanged. This read-only milestone verification did not restart services or perform any business/settings mutation.

## Original adapter foundation files

- `shared/storeSettings.js`
- `shared/storeSettings.d.ts`
- `backend/server/routes/settingsV1.js`
- `backend/server/schemas/settingsV1.js`
- `backend/server/services/settingsV1Service.js`
- `backend/server/tests/settings-v1.test.js`
- `frontend/src/admin/AdminSettingsPage.tsx`
- `frontend/src/services/adminSettingsApi.ts`
- `frontend/src/services/settingsEditorState.ts`
- `frontend/src/services/publicSettingsMapper.ts`
- `frontend/src/services/storefrontService.ts`
- `frontend/tests/settingsIntegration.test.mjs`
- `docs/STORE_SETTINGS_ADAPTER.md`
- `docs/STORE_SETTINGS_RELEASE014.md`

## API and authority

Existing `/api/v1/admin/settings` authentication, `settings.manage`/wildcard RBAC,
Origin guard, CSRF middleware, no-store responses and application rate limiter remain.
No new permissions are accepted. Identity/request IDs are bound from `req.administrator`
and the server-generated request context, never payload fields or client correlation headers.

GET uses `settings_snapshot_014()` once. Private/public DTO mapping, opaque revision,
public projection visibility and validation context come from that same snapshot.
Only allowlisted fields are returned: unknown private keys, private payment metadata,
raw public rows and unrelated settings are excluded. The existing authorized private
contact receiver value remains visible read-only; it is never in public validation context.

When the RPC is absent/unavailable, existing table reads preserve the read experience:

```json
{"revision":null,"writeAccess":{"enabled":false,"code":"RELEASE_014_UNAVAILABLE"}}
```

The response also contains existing settings/homepage/shipping/payment DTOs and a
safe validation context. No synthetic revision is constructed. Malformed guarded
snapshots fail closed; authorization failures are not converted into a fallback.

PUT `/api/v1/admin/settings/{settings|homepage|payments}` accepts exactly:

```text
{ patch: <supported dirty fields or canonical payment array>,
  expectedRevision: <opaque revision from the original GET> }
```

The backend reads one current guarded snapshot for merged-content validation and
requires equality with the caller's original revision. It does not substitute that
snapshot's token. It then calls only:

```text
update_site_settings_section({
  p_section, p_patch, p_expected_revision,
  p_actor_id: trusted administrator.userId,
  p_request_id: trusted server requestId
})
```

The SQL writer performs the final locked compare, projection and mandatory audit.
There are no direct mutation queries, historical RPC calls, automatic retries or
duplicate/best-effort audit inserts in the application service.

Confirmed results return contractVersion=14, section, changed, revision, updatedAt,
auditId, requestId and sanitized validationContext. No fresh GET is used to silently
acknowledge unseen edits. Response validation rejects missing/invalid metadata and
revisions acknowledging unrelated projection changes. No-op responses keep the token.

| Condition | Response |
|---|---|
| Missing revision | 428 `SETTINGS_REVISION_REQUIRED` |
| Malformed envelope, unsupported fields, invalid effective copy | 400 `INVALID_SETTINGS_REQUEST`, safe fieldErrors where available |
| Stale base | 409 `SETTINGS_REVISION_CONFLICT` |
| Projection lock/deadlock conflict | 409 `SETTINGS_LOCK_CONFLICT` |
| Shipping mutation | 409 `SETTINGS_READ_ONLY` |
| Permission failure | 403, existing auth code or `SETTINGS_WRITE_DENIED` |
| Missing RPC | 503 `SETTINGS_RELEASE_UNAVAILABLE`; GET can retain read-only legacy data |
| Invalid snapshot/configuration | 503 `SETTINGS_SNAPSHOT_INVALID` / `SETTINGS_CONFIGURATION_UNAVAILABLE` |
| Unresolved transport/response outcome | 503 `SETTINGS_UPDATE_UNCONFIRMED` |

Errors do not include provider diagnostics, submitted values, credentials or SQL.
An uncertain save may already have committed: retain edits, inspect authorized current
state/audit through approved procedures, and never automatically retry with a fresh token.

## Shared validation foundation

`shared/storeSettings.js` plus its declaration file are used by both the backend and
the actual frontend editor state. Existing Zod validation adds the original structural
checks. Database storage limits remain unchanged; application mutation limits are tighter.

| Field | Application constraint |
|---|---|
| Hero eyebrow | 24 characters, one mobile line budget |
| Hero heading | 40 characters, at most two explicit lines; three mobile/two desktop rendered-line budgets |
| Hero subtitle | 100 characters; three mobile/two desktop line budgets |
| Primary/secondary CTA labels | 20 each; individual mobile and combined 372px tablet budgets |
| Hero alt text | 160 characters, one explicit line |
| Footer description | 160 characters, four-line budget at 265px |
| Announcement | 36 characters without CTA or 26 with CTA; label at most 16; combined 288px mobile budget |
| Phone/WhatsApp | 40 characters, 10–15 valid digits and supported punctuation |
| Email | 254-character format ceiling plus three-line contact budget |
| Business address | 250 characters, six-line contact budget |
| URLs | 2,048 characters; safe site routes or conservative credential-free HTTPS; social-host and Maps restrictions |
| Mutation payload | 32 KiB UTF-8 ceiling |

Budgets reference the measured 320/640/768/1024/1280/1440px storefront, Cormorant
Garamond/Manrope typography and existing padding. The shared advance/wrapping model
is **conservative estimation, not an exact font renderer**. Real-font responsive
previews and media crop qualification remain part of a later design-controlled UI phase.
No text is silently truncated and no storefront font size is changed. Counters do not
truncate pasted input; validation blocks unsafe saves. Unsupported image changes are disabled.

Validation covers the complete affected effective unit, not only incoming keys:
announcement enabled/message/CTA pairing, both hero buttons and their destinations,
headings/subtitles plus unchanged defaults. Deactivation remains possible for unsafe
legacy announcements. New legacy sentinel phrases that render as fallback are rejected;
existing records are preserved. Intentionally edited private/inactive text also receives
individual layout checks.

Missing values are not populated into mutation patches. Explicit empty text retains
existing renderer fallback semantics, including primary-URL `||` versus secondary-URL
`??`. Inactive public rows remain inactive; they are not implicitly published. Campaign
priority and bundled hero artwork/video remain unchanged. Homepage defaults are shared
with the existing storefront fallback; sparse projections overlay only present fields.

Read-only controls: shipping and delivery/policy fields; bundled/partially connected
branding/logo/favicon/currency/copyright; unconnected contactReceiverEmail; hero image
until an authorized media/crop workflow exists; unused collection/promotional fields
and raw product/category merchandising IDs. Existing saved values remain visible.
No bank-instruction keys, new payment methods, discounts or upload facilities are supported.

## Initial revision adapter foundation

The original long form has been replaced by the six-tab workspace described below. The editor retains a snapshot-bound revision,
compares input with the original values and sends only intentional dirty fields.
Fields are locked while a save is active so later input cannot be accidentally cleared.
Loaded records/edits are not replaced by background/session refresh. Identity/permission
changes reset protected state; expired access triggers session refresh.

All pending sections validate before the first write. Sequential saves are independent
transactions: each confirmed result advances the token; successful sections clear only
their submitted dirty state. A later failure stops the sequence, retains remaining edits
and reports which sections completed. Ambiguous/conflicting saves pause further writes.
Reload/discard is explicit and asks confirmation when edits exist; no automatic rebase.

Older backend GET responses without revision capability are also treated read-only,
preserving local readability until a separately approved backend restart.

## Verification and activation

Only isolated/mocked writes are used. Focused command:

```powershell
node --test backend/server/tests/settings-v1.test.js backend/server/tests/public-settings-contract.test.js frontend/tests/settingsIntegration.test.mjs
node node_modules/typescript/bin/tsc -p frontend/tsconfig.app.json --noEmit
```

The client transport fixture uses Vite SSR with config/env loading disabled and a
mocked protected transport. It does not contact existing servers or load private env
files. Backend fixtures use ephemeral loopback HTTP and in-memory database/RPC models.
The independently reviewed SQL migration and its native test suite are unchanged.

Actual adapter results (2026-12-04): **32 passed, 0 failed, 0 skipped** across the
focused backend, public settings and client contract files above. Frontend TypeScript
(`tsc -p frontend/tsconfig.app.json --noEmit`) passed. Scoped diff/whitespace checks
cover only the affected files. No native database suite, full regression suite or
production build was run in this adapter phase.

Activation still requires separate migration approval/execution, the existing post-migration
read-only verification, and loading this prepared backend code through an explicitly
authorized restart/deployment. No live settings smoke writes are authorized here.
Ordering, policy CMS controls, media V2, shipping/payment values and unrelated working-tree
changes remain untouched. Exact-font previews/image ownership workflows are not introduced.

## Six-tab workspace implementation

- General & Branding: bundled Royal Fusion logo/favicon previews, PKR, and clearly read-only branding. Existing saved branding metadata is retained.
- Contact & Social Media: existing supported address/WhatsApp/phone/email/Maps/social fields, purpose-specific shared validation, counters, read-only unconnected receiver email, and real Footer/contact rendering.
- Header & Footer: accessible announcement switch, message/optional CTA pair, footer copy, retained copyright template, and accurate explanation that settings and campaign announcements coexist/rotate.
- Homepage Content: supported eyebrow/heading/subtitle/alt/CTA fields, actual static Hero rendering with bundled media, and links to existing collections/products/campaign modules instead of ineffective controls. Current hero campaign overrides are identified. The preview deliberately qualifies default copy even while a campaign overrides it; it does not edit campaign content. Existing artwork, video and responsive media behavior on the storefront are unchanged.
- Shipping & Delivery: authoritative protected read-only methods and override count; private/public snapshot display amounts are identified separately. No shipping mutation path is added.
- Payment Methods: structured canonical COD/Bank Transfer switches; no JSON editor, bank account fields, evidence upload or new gateway. Configuration never enables global ordering.

Tab labels are persistent and keyboard navigable using arrows/Home/End; panels retain draft state. General and Shipping are read-only. Editable tabs have independent Save and Discard. Contact and Header share the settings endpoint but submit only their own dirty keys. A confirmed save advances the one coordinated revision and clears only submitted keys; other tab drafts remain. Original conflict/lock/uncertain-result protection, explicit reload and transactional auditing remain intact. No automatic rebase, retry, publication, direct write or duplicate audit is introduced.

Effective defaults are a display operation only. Opening a tab, previewing, reverting to its baseline/default or saving another tab never writes defaults. Source badges distinguish Saved, Bundled default, Campaign override, Read-only, Not connected, Not configured and Unsaved. Inactive public projections stay inactive. Draft source values are not silently replaced by public refreshes.

Reload/discard require explicit confirmation when applicable. Browser reload/leaving links and BrowserRouter Back/Forward are guarded. The settings-specific popstate boundary is installed in main.tsx before BrowserRouter mounts: an ordinary page-local listener could otherwise be removed by Router’s earlier listener before it can protect a draft. The boundary stores only route metadata, is inert without an actively edited Settings page, and clears on unmount/authorization loss; it does not retain private drafts globally. Normal tab switching retains drafts without discarding them. Authorization loss still clears protected state and requests session refresh; drafts are never persisted to browser storage. Stable identity/permissions across session refresh do not recreate the editor.

The action footer stays in document flow, and mobile tabs are not sticky; controls cannot float over form fields. Desktop tab navigation stays beneath the existing Admin header and uses a focus/scroll offset. No global Admin redesign is included.

## Read-only shipping supporting API

GET /api/v1/admin/settings/shipping-configuration uses the SAME authenticated settings.manage/wildcard gate, no-store responses and existing service-role client. It selects only approved public shipping method fields and shipping-rate identities; no private destinations or configuration is returned. Results are deterministically ordered and bounded (100 methods, 500 rate identities); excessive/malformed results fail closed instead of silently truncating. Client-side shape validation rejects malformed/non-finite amounts. This route neither calls a settings RPC nor writes/audits anything. Existing GET snapshot and all guarded mutation envelopes are unchanged.

The previously authorized backend restart loaded this shipping reader, and authenticated Owner access passed runtime verification. No additional restart or migration is needed for this read-only milestone.

## Real-font preview and save qualification

AdminSettingsPreview renders the actual HeroSection, Footer and AnnouncementBar components into same-origin sandboxed iframes using copied active application styles. The preview resolves the existing production public mapper defaults before applying effective content; it does not mistakenly display prototype Footer/announcement fallback copy. The form and public Footer editorial fallback are asserted to match. Private saved values that differ from public content are identified without publishing or overwriting them. StorefrontPreviewProvider is a read-only context boundary: no catalog refresh, cart reconciliation, business request or storage mutation is started. HeroSection's optional preview mode suppresses entrance/product animation and video playback only for the Admin canvas; ordinary storefront behavior is unchanged. The existing poster and actual bottle asset are used. Preview links are blocked in capture phase before React Router can navigate.

Every relevant draft is measured at 320, 375, 640, 768, 1024, 1280 and 1440 CSS pixels. Each frame waits for declared, loaded Manrope and Cormorant Garamond faces; fallback fonts do not qualify. Range glyph rectangles detect actual lines, horizontal overflow and unbroken/wide words. Heading, subtitle, eyebrow, CTA labels/pair, announcement/pair, Footer copy, email, phone and address use the existing budgets. Hero content height is also checked. Hidden/inactive staged copy is checked independently from effective public content where needed. Measurements and results are keyed to the exact draft; Save locks input, requalifies, and checks mounted identity before issuing any mutation.

Save is blocked while checks are pending, fail or cannot load fonts. Client geometry supplements the unchanged conservative shared/server validation; it is not server-side font enforcement. Preview scaling only fits an accurately measured fixed-width canvas into the Admin column. It does not shrink storefront typography to pass validation. The iframe's unused blank document area is cropped to the measured component root; text overflow is rejected, never truncated to pass. The real Hero's existing crop/overflow rules are unchanged.

The preview requires the existing external font stylesheet/resources to load; unavailable fonts intentionally block editable content saves. Retry recreates only the isolated preview documents, allowing failed font resources to load afresh without reloading the settings snapshot. A separate targeted browser recovery check passed: font requests were initially blocked, then restored; Retry qualified the same retained draft with unchanged revision, no additional snapshot read and no mutation. Current campaign records are preserved and can override these defaults; campaign-specific layouts are governed by the existing Banners & Campaigns workflow.

## Files changed for this interface checkpoint

- backend/server/routes/settingsV1.js
- backend/server/services/settingsV1Service.js
- backend/server/tests/settings-v1.test.js
- frontend/src/admin/AdminSettingsPage.tsx
- frontend/src/admin/AdminSettings.css
- frontend/src/admin/AdminSettingsPreview.tsx
- frontend/src/admin/useSettingsNavigationGuard.ts
- frontend/src/main.tsx
- frontend/src/services/adminSettingsApi.ts
- frontend/src/services/settingsEditorState.ts
- frontend/src/services/settingsWorkspace.ts
- frontend/src/services/settingsPreviewGeometry.ts
- frontend/src/storefront/StorefrontProvider.tsx
- frontend/src/components/home/HeroSection.tsx
- frontend/tests/settingsIntegration.test.mjs
- frontend/tests/adminSettingsBrowser.test.mjs
- docs/STORE_SETTINGS_ADAPTER.md
- docs/STORE_SETTINGS_RELEASE014.md

Verification results and screenshot paths are recorded after the final focused run below. All mutation checks are isolated/mock fixtures; public font resources are the only allowed external browser-test requests. Connected Supabase records, the Release 014 SQL, shipping/payment values, configuration files, ordering restrictions, policy CMS holds, media V2 and intentional working-tree exclusions are preserved. No SQL, migrations, commits, pushes or deployments were performed.

## Final focused verification — 5 December 2026

All final checks passed:

- Contract checks: 38 passed, 0 failed, 0 skipped across settings-v1.test.js, public-settings-contract.test.js and settingsIntegration.test.mjs. Includes authentication/RBAC/Origin/CSRF, guarded envelopes, trusted identity, stale/lock/ambiguous responses, private-data whitelists, bounded authoritative shipping reads (including malformed/oversized rejection), draft-scoped patches, shared revisions, default preservation, font-gate failures and actual Hero campaign precedence.
- Isolated browser checks: 5 passed, 0 failed, 0 skipped. All six tabs and 320/375/640/768/1024/1280/1440px layouts; declared loaded Manrope/Cormorant faces and approved public contact details; unbroken/wide glyph overflow and combined CTAs; independent saves/discard and payment switches; three real tab returns with unchanged draft/scroll; preview links blocked; confirmed/cancelled reload; both cancelled Back and Forward; stale revision retention; unavailable-font fail-closed behavior.
- Frontend TypeScript compilation passed via tsc -b and the standalone application noEmit check; final frontend build passed. The existing greater-than-500kB chunk warning remains non-blocking; no unrelated bundling refactor was attempted.
- Scoped whitespace/diff checks passed for all 18 changed/new files. The Release 014 SQL, protected environment files, policy holds, ordering policy and excluded checkoutIntegration.test.mjs fingerprints match the initial checkpoint. The root vercel.json remains deleted.

Final isolated screenshots and non-private geometry evidence:
C:/Users/DCS/AppData/Local/Temp/rf-settings-workspace-cIUcT1/

- tab-1-desktop.png through tab-6-desktop.png: all six tabs at 1440px.
- homepage-320.png, homepage-375.png, homepage-640.png, homepage-768.png, homepage-1024.png, homepage-1280.png, homepage-1440.png: responsive Admin/real Hero previews.
- rendered-geometry.json: loaded font families and actual frame/media dimensions at each width.

Screenshots use an isolated Owner fixture and the owner-approved public contact details; they do not claim a connected database mutation or a new authenticated live-save test. All other external browser requests were blocked except fixed Google font resources. No connected Supabase writes, live settings writer invocation, SQL, migrations, feature activation, restart, commit, push or deployment occurred in this interface phase.

Current operational limitations: the shipping reader is loaded; real-font resources must be available for content saves; exact responsive qualification is a client gate in addition to unchanged conservative server rules. Direct artwork editing, unconnected fields, shipping writes, policy activation and ordering remain unavailable.

Known existing storefront fallback inconsistencies remain separately tracked: storefrontService.ts retains prototype shipping defaults of 250/7000 and legacy announcement copy mentioning 7000. This interface phase preserves bundled storefront defaults rather than rewriting commercial content or checkout behavior. The protected Shipping tab reads authoritative configuration, and preview defaults follow the production public mapper; it does not use that prototype announcement/footer copy. Reconcile the existing fallback text/amounts through the coordinated Store Settings/policy release process before public launch.

## First connected Contact save — read-only verification, 5 December 2026

Result: PASS. The Owner saved the approved business contact information through Contact & Social Media. This verification used only existing authorized GET access: service-role REST table reads, the existing read-only settings_snapshot_014 RPC, an anonymous/public contact read using the application’s resolved public configuration, and the existing authenticated localhost Admin session. The writer was never invoked by the verifier. No ad-hoc SQL, migrations, application/configuration changes, additional business mutations, restarts, tests, commits, pushes or deployments were performed. Only this requested development document was updated.

### Persisted contact information

| Private settings key | Saved value | Active public contact field |
|---|---|---|
| businessAddress | Shop #544, Saddar Bazar, Attock Cantt, Pakistan | businessAddress |
| whatsappNumber | +92 3278647667 | whatsapp |
| phoneNumber | +92 3278647667 | phone |
| emailAddress | billing@royal-fusion.com | email |

All four private values match exactly. The new public contact row is active and contains the matching four approved fields. An anonymous REST read returned HTTP 200 and the same active contact values, with no extra fields in its value object. The authenticated GET /api/v1/admin/settings through the existing localhost Admin proxy returned the saved values, a valid non-null revision, writeAccess.enabled=true and RELEASE_014_READY. No credentials, unrelated private values or private metadata are recorded here.

The Owner has separately confirmed successful manual visual verification of the storefront Footer, Contact page and WhatsApp destination. That manual result is recorded as Owner-provided evidence; no repeated storefront inspection or form submission was needed in this technical check.

### Committed audit evidence

Exactly **one** committed Release 014 settings.update event was found for this milestone; it covers all four fields in a single intentional save. No additional committed contract-14 settings save was found. This accounts for the actual audit records rather than assuming multiple commits from individual field edits; a no-op or discarded edit is not a committed settings change.

- Audit ID: 11cb9e39-4f81-467a-88f7-aabfb23fad4c.
- Request ID: req_98887a1b-06fe-4685-8f84-db27f3036f7a.
- Audit time: 2026-12-05 05:49:43.973951 UTC (10:49:43 PKT).
- Action/resource/identity: settings.update / site_settings / site.
- Permission and section: settings.manage / settings.
- contractVersion: 14.
- Exact sorted keys: businessAddress, emailAddress, phoneNumber, whatsappNumber.
- Actor: the current active Owner/admin with the approved wildcard permission. The authenticated session’s administrator identity was matched exactly to the audit actor and the deployed active role/profile/permission relationships. Personal identity details are intentionally omitted.
- Metadata contains only contractVersion, section, keys, beforeRevision and afterRevision; it contains no submitted values or credentials.

### Revision and preservation checks

The audit’s complete before revision matches the encrypted pre-migration recovery baseline. Its complete after revision matches the current guarded snapshot; a final read after authenticated verification still matched all seven public fingerprints and the singleton fingerprint. The authenticated settings response also returned the valid updated site/contact revision. There is no revision gap or duplicate committed update in the inspected contract-14 audit chain.

For traceability, shortened site fingerprints are d6d4f71305d5… before and d98e04145f3d… after. The contact fingerprint changed from absent (null) to 8405d407ce31…. The other six projection fingerprints remained unchanged. Full revisions remain available in the protected audit record; they are not copied into this document.

The verifier reproduced the current PostgreSQL JSONB/UTC-microsecond fingerprints offline and calibrated them against the existing server snapshot before comparing the old backup. Full-row comparison preserved raw JSON numeric literals. Two complete read passes were stable during inspection.

Compared with the protected recovery baseline, only the four approved private contact fields and the singleton updated_at changed; the approved active contact projection was added. Every unrelated settings value, homepage field, private metadata field, private payment property, existing public row/value/activation flag/timestamp and both authoritative shipping tables remained unchanged. No bundled defaults or unrelated tab drafts were persisted by this save.

### Commerce and release holds

- Active Standard delivery - Pakistan remains PKR 200, with free shipping at PKR 5,000 or more after merchandise discounts, excluding delivery charges.
- There are still no destination-specific shipping-rate overrides.
- Private display shipping amounts also remain 200/5000.
- Cash on Delivery and Bank Transfer remain enabled; payment configuration and its private metadata match the baseline.
- Ordering remains restricted. Policy Studio editing/CMS delivery and media V2 remain disabled.

### Legacy fallback issues identified at the Contact-save checkpoint

These are pre-existing source-level fallbacks, not failed persistence or audit checks:

1. storefrontService.ts still contains prototype shipping fallback amounts of PKR 250 and PKR 7,000, differing from the authoritative 200/5000 configuration. They require a separately controlled fallback correction; this verification did not change them or checkout calculations.
2. The same bundled fallback still contains the legacy announcement “Free nationwide shipping on orders above PKR 7,000”. Its amount and “above” wording differ from the approved inclusive PKR 5,000 threshold. Coordinate its retirement with the existing announcement/campaign precedence and policy-content cutover.
3. Keep prototype fallback copy distinct from production public defaults. The Admin preview already uses the production public-default mapper and actual editorial renderer fallbacks; this milestone does not rewrite other bundled storefront content.

No contact persistence, projection, actor, audit, revision-chain or unrelated-data integrity blocker was found. The outstanding fallback corrections and existing production release prerequisites remain separate work; this verified contact save does not authorize enabling ordering, policy CMS or media V2.

## Shipping and announcement fallback correction — 5 December 2026

The three source-level fallback issues above are now corrected locally. No connected settings, projections, campaigns or other business records were modified. Release 014, its revision adapter and its transactional audit contract are unchanged.

### Display source and unavailable behavior

- `shippingDisplay.ts` reads only `base_fee`, `free_shipping_threshold` and `active` from active `shipping_methods`, plus a bounded existence check for active `shipping_rates`. It uses the existing browser Supabase client and SELECT/RLS permissions (`002_launch_schema_foundation.sql`, `rf_shipping_methods_public_read` / `rf_shipping_rates_public_read`); it does not call or expose the protected Admin shipping endpoint, use a service key, or change grants.
- A single active method with valid nonnegative amounts and no active rate overrides supplies product-page shipping copy. With the verified configuration this means PKR 200 standard delivery and free shipping on merchandise subtotals of PKR 5,000 **or more after discounts, excluding delivery charges**. Checkout still determines final charges; no calculation or snapshot has changed.
- Missing configuration, failed/denied reads, malformed values, multiple active methods or destination-rate overrides produce neutral checkout-confirmation messaging. An absent threshold does not become zero; an explicit zero remains zero. Numeric legacy public-settings projections never establish authoritative charges.
- `storefrontService.ts` loads this read independently of public contact/homepage settings and applies it in every data-source branch. Bundled shipping no longer invents 250/7000 amounts. `publicSettingsMapper.ts` represents absent display amounts as null, preserving valid explicit values without turning them into authoritative shipping claims.
- The product Shipping information card now uses the validated display message. The active shipping FAQ no longer promises free delivery or special packaging without qualification. Cart/drawer already defer delivery charges to checkout; checkout and historical order displays continue using their existing server quotes and saved order snapshots.

### Announcement and preview behavior

- Bundled announcement activation is false; text and CTA are empty. Legacy JSON/prototype announcement fields are excluded from the fallback path, so an unavailable production configuration cannot resurrect old marketing copy.
- Explicitly saved active public settings remain eligible to display their message. Disabled announcements render nothing. Active campaign announcements retain the existing ordering/rotation alongside settings; hero campaigns retain their existing precedence. No campaign record or scheduling behavior changed.
- The Admin preview continues to use the actual announcement renderer and public defaults. Its hidden-announcement explanation now explicitly confirms that no bundled shipping announcement is substituted. Isolated renderer checks cover both inactive and explicitly enabled announcements, campaign content and saved contact rendering. The existing staged typography qualification remains separate from actual activation.

### Focused verification

- `node --test --test-concurrency=1 frontend/tests/shippingDisplay.test.mjs frontend/tests/promotions.test.mjs frontend/tests/settingsIntegration.test.mjs backend/server/tests/public-settings-contract.test.js`: **37 passed, 0 failed**. These use isolated read/client fixtures and server-rendered real components, without connected mutations. Coverage includes authoritative retrieval, unavailable/invalid/inactive/ambiguous reads, zero/null semantics, stale projection exclusion, prototype/offline fallbacks, independent settings failure, inactive announcements, schedule transitions, campaign precedence, preview consistency, saved contact rendering and guarded revision/edit retention.
- `node node_modules/typescript/bin/tsc -p frontend/tsconfig.app.json --noEmit`: passed.
- `npm run build --workspace frontend` (`tsc -b && vite build`): passed. Vite emitted its existing non-blocking warning for chunks larger than 500 kB; no bundle-splitting changes were made for this focused task.
- Scoped tracked/untracked whitespace diff validation passed. SHA-256 comparisons confirmed that backend/frontend environment files, Release 014, the intentionally modified checkout test, order routes, the legacy JSON data and all four static public policy components retained their pre-task contents. The intentional root `vercel.json` deletion was preserved.

### Intentionally retained references and release boundaries

- `backend/server/data/db.json` still has legacy prototype shipping settings/rates (250/7000), an historical order shipping snapshot and prototype promotional copy. These data were not rewritten; the active storefront no longer consumes them for shipping claims or bundled announcements. Legacy order calculations were not changed.
- Historical SQL migrations and isolated checkout fixtures retain their original amounts. The Shop maximum price of 7000 is a catalogue price filter, not a delivery threshold; 250px layout values and 250ms debounces are unrelated.
- The unchanged static Shipping Policy and its bundled SEO metadata still say “strictly over PKR 5,000”. Their coordinated content/SEO correction remains part of the prepared policy CMS cutover, not this shipping-display task. Existing return-policy/FAQ wording also remains in that separate content checkpoint.
- No backend file changed; no backend restart is required. Vite applies the frontend changes normally. No environment, permissions, feature flag or service lifecycle changes were made. Ordering stays restricted; policy CMS and media V2 stay disabled.
