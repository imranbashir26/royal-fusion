# Proposal 012: atomic product media attachments and limits

Status: **reviewable migration candidate** at `backend/supabase/release-migrations/012_atomic_product_media.sql`. It has been applied and tested only in a disposable local PostgreSQL database. Production deployment requires a separate release decision.

## Existing representation

`public.product_media` already has `media_type in ('image', 'video')`, an HTTPS `secure_url`, Cloudinary public ID, display order, and product ownership. Product rows hold the main, gallery, card, and hover image URLs. No new database columns are required for MP4 delivery: a poster can be derived from the Cloudinary video URL, and duration can be verified before attachment.

## Required database change

Add service-role-only `attach_product_media_v2`, `remove_product_media_v2`, and `reorder_product_videos_v2` functions. Each function must run in one database transaction, lock its target `products` row with `FOR UPDATE`, update product image references and `product_media` together, and return the committed media snapshot. Reordering and replacement must use the same locked path. Revoke execution from `public`, `anon`, and `authenticated`; grant it only to `service_role`. The existing API must continue to perform administrator RBAC, origin, and CSRF checks before invoking these functions.

For an attachment, compute the projected state under the row lock and reject it before mutation when it exceeds:

| `commerce_kind` | Distinct image URLs across main, gallery, card, hover | Video rows |
| --- | ---: | ---: |
| `standard` | 10 | 2 |
| `tester`, `tester_pack` | 5 | 1 |

The main image is required and counts once. Repeated references to a saved URL count once. A video is never eligible for a main, card, or hover image slot. A replacement removes its superseded record only after the new attachment and product references commit. The function must reject a public ID already owned by a different product.

### Attachment and retry semantics

The product row is locked before attachment state is evaluated. When the same public ID, secure URL, media type, slot, metadata and explicitly supplied order already describe the committed state, `attach_product_media_v2` returns that row and the current catalogue revision with `idempotent: true`. This check happens before stale-revision rejection so a caller can recover a successful commit whose response was lost. The retry does not update timestamps, order, product fields or revision, and returns no retired asset IDs. A replacement retry is also accepted after its explicitly named old row or URL has already been retired.

A different slot, metadata value, explicit order, URL, media type, owner, or still-pending replacement is a mutation. It must pass the expected-revision check and increments the catalogue revision once. Ownership conflicts always fail. The backend retries one ambiguous attachment transport failure with identical RPC arguments. A definitive rejection of a retry cannot resolve an earlier ambiguous attempt. Only a confirmed successful attachment resolves that uncertainty; otherwise the provider asset is preserved, even after a negative reference lookup.

Staged claims pass `p_claim_only: true` to the eleven-argument attachment RPC. Under the product row lock, the function verifies that the exact URL remains saved in the requested main, gallery, card or hover slot. A missing reference fails with `CATALOG_STALE` before any mutation or idempotency return; replacements and videos are forbidden in this mode. Thus a delayed claim cannot restore an obsolete reference, retire a newer image or overwrite a more recent save. Successful identical claims remain idempotent. This mode needs no pre-read revision: its transactional precondition is the actual saved slot reference.

Add a deferred database constraint trigger for media-reference changes on `products` and media-row changes on `product_media`. It enforces the same counts at transaction end, under the product row lock, including writes from legacy endpoints. A second deferred guard rejects a newly inserted or reassigned image ownership row unless that URL is referenced by its owning product at transaction end. This closes direct unreferenced-row insertion without treating an older, deliberately preserved ownership row as safe to destroy. Existing over-limit rows remain readable and editable for unrelated metadata. Their media must be corrected to within the limit in one save transaction; the trigger rejects intermediate over-limit media changes. These triggers are final guards, not substitutes for the transactional functions.

At PostgreSQL's production-default `READ COMMITTED` isolation, every limit check takes the same product-row lock. Concurrent attachment transactions therefore serialize before counting. Tests cover concurrent image and video requests at their respective final available slot, with exactly one request succeeding.

### Ownership and cleanup rules

`product_media` is an ownership record. Absence from one product's current URL fields is insufficient evidence that its Cloudinary asset may be deleted. The attachment RPC never performs a general sweep of unreferenced image rows. Staged uploads remain provider-only until a signed, administrator-bound token is claimed; a staged save may leave its previous ownership row for later explicit correction.

Only explicitly superseded rows can be returned for retirement. The RPC returns each retired row's public ID, secure URL and media type. The inherited reference checker protects both public ID and secure URL ownership in `product_media`, plus main, gallery, card and hover URLs globally across products. V2 additionally checks category images, collection banners, promotions and SEO Open Graph media by public ID and URL. Query failures and incomplete identities produce an unknown reference state. Tests execute these implementations with query-evaluating fixtures, without substituting a boolean for the checker.

Reference lookups are evidence, not deletion authorization: they cannot exclude an uncommitted attachment, a delayed request, a still-valid staged token, URL aliases or other historical references. V2 therefore defers all provider deletion after ambiguous uploads, definitive rejections, explicit retirement/removal and staged cancellation, even when no saved reference is found. Structured reconciliation logs include public ID, secure URL, resource type, product ID when available, attachment outcome, reference state and the reason for deferral. Resource-type-aware deletion helpers remain available, but are not automatically invoked on these paths. Before manual deletion, quiesce media writes, drain in-flight requests, expire outstanding staged tokens, resolve ambiguous commits and recheck global and legacy references. Never treat an earlier negative lookup alone as proof of safety. Retained assets may incur storage costs until reconciliation.

## Application changes required with the migration

1. Route all saved-product uploads, replacements, removals, and ordering through the transactional functions. New-product and tester/pack images remain staged until their signed token is claimed after the revisioned product save using claim-only mode. Preserve provider assets after failed attachment and retirement for reconciliation.
2. Validate JPEG/PNG/WebP as today. For video, accept only verified MP4 bytes up to 20 MB and 30 seconds, with browser-compatible video encoding. Upload with Cloudinary `resource_type: 'video'`; verify the returned resource type, duration, secure URL, and format before attachment. Record rejected provider results for reconciliation in the correct namespace.
3. Expose ordered, approved video rows through the public product and pack catalogue reads. Derive a poster URL from the Cloudinary video asset; no auto-playing transformation is required.
4. Display separate image and video counts in Admin. The upload controls must disable at their respective limits. A saved legacy over-limit product must keep its media until an administrator deliberately corrects it.

## Main image and security invariants

The existing `products.main_image_url NOT NULL` column and `products_image_required` check reject null, empty and whitespace-only main images through direct product writes. Product creation and update schemas also require a non-empty image when it is supplied. `remove_product_media_v2` separately refuses to remove the row referenced as main. Migration 012 does not relax any of these controls.

All three mutation RPCs are `SECURITY DEFINER` with an empty search path. Migration ownership remains with the database migration owner; no owner change is performed. Execute is revoked from `PUBLIC`, `anon`, `authenticated` and arbitrary roles, granted only to `service_role`, and each function additionally requires `auth.role() = 'service_role'`. Existing product/media RLS, table grants, administrator permission checks, origin guard and CSRF middleware remain unchanged.

## Read-only preflight, 29 November 2026

The current 77 product rows have **zero** image-limit violations under the proposed distinct-URL counting rule. `product_media` currently has **zero** video rows. No catalogue data or Cloudinary assets were changed during this check.

## Disposable verification, 29 November 2026

The final safety pass uses disposable PostgreSQL 17 at `READ COMMITTED` and mocked Cloudinary only. The disposable migration suite passed **1/1**, including deterministic lock-wait races for all four staged image slots and successful claim retries. The focused backend media suite passed **71/71**, including negative and failed reference checks, definitive rejection, ambiguous upload recovery, staged cancellation and the actual inherited/global reference checker. The earlier limit, ownership, main-image, role and concurrency cases remain in the suite. Frontend media contracts passed **17/17**; TypeScript and the production Vite build passed (existing large-chunk advisory only). Git diff and changed-file whitespace validation passed. No live catalogue or Cloudinary mutation is part of this verification.

## Rollout gate

`MEDIA_V2_ENABLED` remains off by default. Production requires a fresh read-only media-reference preflight, backup and rollback review, deployed V2 backend code, the approved migration, and a smoke test using the intended service role. Apply the migration and enable the V2 service in one controlled release window: once the new image-row guard exists, the legacy insert-before-product-update path fails closed until V2 is enabled. Confirm the capability endpoint before exposing Admin video controls. Check deployed request-size and Cloudinary plan constraints separately.

During rollout keep media writes quiesced until the revised backend and eleven-argument RPC are both available. This candidate has never been activated in production; do not leave an older attachment overload installed alongside it. Verify the deployed function signature, ACLs and claim-only behavior before enabling `MEDIA_V2_ENABLED` and reopening media writes. Arrange durable collection of reconciliation logs and an operator reconciliation process before activation.

Rollback requires a separately reviewed script and a quiet media-write window. Disable `MEDIA_V2_ENABLED`, drain in-flight work, and revoke service-role execution of the three mutation RPCs. Drop all three constraint triggers first: `products_media_limit_v2` on `public.products`, and `product_media_limit_v2` plus `product_media_image_reference_v2` on `public.product_media`. Then drop `attach_product_media_v2(uuid,text,text,text,text,text,integer,uuid,text,text,boolean)`, `remove_product_media_v2(uuid,uuid)`, and `reorder_product_videos_v2(uuid,uuid[])`; drop the two trigger functions `product_media_limit_guard_v2()` and `product_media_image_reference_guard_v2()`, then their dependency `assert_product_media_limits_v2(uuid)`. Use explicit object targets without `CASCADE`. Retain baseline RLS, ACLs, constraints and all product/media rows. Reopen the legacy path only after those dependencies are removed and its compatibility is checked.

Rollback does not undo committed media references, delete catalogue records or delete any Cloudinary assets. Provider assets remain preserved. Reconcile retained asset logs under the quiescence and reference-check conditions above before separately authorized provider deletion, using the correct image/video resource type.
