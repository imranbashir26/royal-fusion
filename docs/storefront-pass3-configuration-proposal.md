# Storefront Pass 3 — configuration proposal

Read-only findings, 29 November 2026. These are approval proposals, not executed changes.
The connected catalogue contains 77 products, all Published. No product, stock, price,
merchandising, ordering or media records were changed during this pass.

## Fragrance Finder

The existing frontend requests `/api/v1/public/fragrance-finder`; the backend reads
`fragrance_finder_preferences`. The connected Supabase REST schema reports that table
missing, and the local endpoint returns `500 FINDER_SERVICE_ERROR`. Thus all preferences
are empty, rather than a product matching bug. The existing schema definition is
`backend/supabase/migrations/006_fragrance_finder_preferences.sql`; its deployment and
security baseline require separate release approval. No migration was executed.

After that prerequisite is resolved, the exact proposed existing Admin updates are
`PUT /api/v1/admin/fragrance-finder/<key>` with `{productId: <UUID>, active: true}`:

| Key | Existing perfume | SKU | Product UUID | Current regular PKR |
| --- | --- | --- | --- | ---: |
| fresh | Baraan | RF-BAR-001 | 45852db8-8b83-425e-8d1f-4112958ed505 | 2900 |
| sweet | Heer | RF-HER-001 | d7e96cdc-bc37-4837-86ae-636270f08f98 | 1900 |
| woody | Ameeriat | RF-AME-001 | a622044f-f6f0-4119-bff3-b6d63035f712 | 1900 |
| oud | Oud ul Abyaz | RF-OUA-001 | daeba744-3cb8-4c36-bd16-c05fd1c1411a | 2000 |
| spicy | Royal Spice | RF-RSP-001 | fbfeea3d-f5fa-4ec7-96a3-1cb3bf6a5b76 | 3300 |
| floral | Floral Fusion | RF-FLF-001 | b4c181b8-cd9d-4016-9e4d-3abead0a7454 | 2000 |

Each identity was resolved from actual active, Published, standard, non-attar records.
Heer remains mapped to Sweet by owner direction; its saved profile is Floral, not
rewritten as Sweet. The frontend consumes configured UUIDs and current variant pricing;
the above prices are snapshot evidence, not new persisted prices or bundled overrides.
Recommendations now display saved description, raw fragrance profile and top notes,
actual availability, and the shared ProductCard image/price presentation.

## Collections

Both `collections` and `product_collections` contain zero rows, including inactive
records. There are no unpublished collections or memberships to repair. The public
query correctly requires `active=true`; it reads junction memberships, and Shop filters
use those product IDs. Admin supports collections, banner metadata, SEO and membership
management. Its DTO represents `active=false` as Archived, not a distinct Draft state.

Propose creating these six records inactive pending content approval, then publishing
only on explicit approval. Keep `featured=false`; display order 0–5 as listed. Each SKU
below identifies an existing standard perfume (never its similarly named tester/attar).
Membership order is the listed order. Revalidate UUID/SKU and publication immediately
before applying via Admin; multi-collection membership is intentional.

| Name / slug | Short description (also proposed SEO description) | Exact product membership | Saved-profile justification |
| --- | --- | --- | --- |
| Everyday Essentials / everyday-essentials | Polished citrus and aromatic fragrances for everyday wear and office hours. | Baraan (RF-BAR-001), Execute (RF-EXE-001), Valor (RF-VAL-001), Olympus (RF-OLY-001) | All have Daily / Office saved occasions; citrus/aromatic notes and clean woods. |
| Royal Evenings / royal-evenings | Rich woods, leather and amber for expressive evening wear. | Ameeriat (RF-AME-001), Elementary (RF-ELM-001), Crimson Crystal (RF-CRC-001), Pitch Black (RF-PTB-001) | All have Evening / Formal occasions; amber/leather, cardamom, saffron and dark floral depth. |
| Fresh & Vibrant / fresh-vibrant | Bright citrus, green tea and fresh aromatic notes with a lively finish. | Shaheen (RF-SHA-001), Change (RF-CHA-001), Bold Desire (RF-BDR-001), Baraan (RF-BAR-001) | Saved citrus, bergamot, mint/ginger and green-tea profiles; Daily / Office occasions. |
| Oud & Oriental / oud-oriental | Oriental signatures ranging from understated warmth to smoky oud and resin. | Oud ul Abyaz (RF-OUA-001), Illusion (RF-ILL-001), Crimson Crystal (RF-CRC-001) | Saved Oriental families; Illusion explicitly includes oud/incense/resins. Oud ul Abyaz has no saved detailed notes, so do not invent them. |
| Floral Elegance / floral-elegance | Luminous floral fragrances for graceful days and expressive evenings. | Floral Fusion (RF-FLF-001), Bloom (RF-BLM-001), Heer (RF-HER-001), Galaxy (RF-GAL-001) | All have saved Floral families; first two include peony/rose and Daily / Office, Heer Evening / Formal. Galaxy's saved description supports floral character, but detailed notes are absent. |
| Bold & Intense / bold-intense | Dark woods, aromatic spice and leather for a confident evening presence. | Illusion (RF-ILL-001), Pitch Black (RF-PTB-001), Royal Spice (RF-RSP-001), Elementary (RF-ELM-001) | Saved Evening / Formal occasions, smoky resin, dark floral spice, aromatic spices and leather. |

Proposed SEO title for each: `<Collection name> | Royal Fusion`.
Banner requirement for each: one owner-approved landscape image with mobile-safe focal
placement; supply an existing approved Cloudinary asset or authorize a new upload.
Store the actual `bannerCloudinaryPublicId`, `bannerSecureUrl` and descriptive
`bannerAltText`; none is fabricated here. Suggested alt text: `<Collection name> Royal
Fusion fragrance collection`. Publication stays inactive until banners and membership
are approved. The current page features a member product rather than rendering the
banner; the saved banner is still available in the existing collection mapper.

## Build Your Own Discovery Pack

There are four pack definitions, all fixed. No configurable definition exists in any
publication state. Existing fixed prices are PKR 800, 800, 800 and 1000; each has
`manual_available=false`. These restrictions and definitions remain unchanged.
The missing Build Your Own entry is absent configuration, not filtering, missing
eligible testers or a frontend feature gate. The existing builder already supports
canonical variant selections, repeats, stock checks, minimum-two validation, dynamic
catalogue estimates, cart serialization and backend quote validation.

Exact proposed Admin configuration:

- Name: Build Your Own Discovery Pack
- Slug: build-your-own-discovery-pack
- Proposed new SKU: RF-BYO-PACK-001 (recheck uniqueness before creation)
- Mode: configurable; commerce kind: tester_pack
- Minimum tester units: 2; maximum: blank/null (no business maximum)
- Description: Choose at least two Royal Fusion 5 ml tester units. Repeat your favourites or explore different fragrances; your price is the sum of the selected testers.
- Short description: Build a personal discovery set from our published 5 ml testers.
- Scent family: Discovery; optional category left unassigned until approved
- Initial status: Draft; manual availability: false until separately approved
- No parent physical stock; no parent purchasable variant; no fixed regular/sale pack price
- Price: authoritative sum of selected tester quantities; no curated-pack discount
- Main image: required, owner-approved custom-pack image; optional gallery up to four
  distinct approved images. No invented URL, automatic upload or existing asset change.
- Allowed memberships: the following 25 canonical variant IDs, active=true, display
  order 0–24 in listed order. No source perfume ID substitution.

All 25 were verified through the existing `TesterCatalogService.testers()` read path:
Published/active individual 5 ml testers, publicEligible=true, current effective PKR 300
each, stock 5 each. This is a snapshot: availability and pricing must refresh at display,
cart and quote time. A two-unit selection currently previews PKR 600 before shipping.
System quantity bounds and stock still apply; no ordering setting is enabled.

| Tester | SKU | Canonical tester variant ID |
| --- | --- | --- |
| Heer | RF-HER-TST-001 | 0a8c4a80-49ea-4624-b1b4-789d624ad510 |
| Ameeriat | RF-AME-TST-001 | 1c9e1636-8262-46e8-82d3-d1951ba171e6 |
| Rose Oud | RF-ROU-TST-001 | 1cd75f73-0608-4879-82c9-52006895db6d |
| Cold Heart | RF-CLH-TST-001 | 1ef532ae-4264-46f0-844f-f9d9b2623331 |
| Oud ul Abyaz | RF-OUA-TST-001 | 32a1adfc-9d2f-4502-9bd8-ddebd8fe85af |
| Chaos | RF-CHS-TST-001 | 3446228d-7df9-471d-960c-56f9265ab23e |
| Illusion | RF-ILL-TST-001 | 357b29a4-1206-4f56-87ce-807dba173004 |
| Voice Of Heart | RF-VOH-TST-001 | 3af1a075-084a-47aa-b8a6-74db150ae698 |
| Pitch Black | RF-PTB-TST-001 | 52608766-e0fd-4b17-8dd9-70b3f76f3c86 |
| Royal Spice | RF-RSP-TST-001 | 5d1f6af2-ca1f-4f38-a7af-da4d076abd3c |
| Shaheen | RF-SHA-TST-001 | 70f2fc30-3bd4-4aaa-8b02-9a6b98c1312c |
| Elementary | RF-ELM-TST-001 | 7de2ceff-70b2-4ed1-bc2f-c91785cb8031 |
| Campbellpur | RF-CMP-TST-001 | 864244c7-c44c-4bdf-9439-380dfa487d96 |
| Galaxy | RF-GAL-TST-001 | 9689a844-9ebf-4d8c-87e2-bd5fdba744c5 |
| Arabian Nights | RF-ARN-TST-001 | a1529338-f62b-49bf-9b0a-0d79c2584bed |
| Valor | RF-VAL-TST-001 | b57bf01a-29e0-4f05-9a8c-24671a63874c |
| Baraan | RF-BAR-TST-001 | da9d22d5-136b-461d-a63b-f57ba7f298ef |
| Olympus | RF-OLY-TST-001 | de2ce4c7-9189-4f85-a454-8304224952de |
| Crimson Crystal | RF-CRC-TST-001 | de5966f3-b253-48a4-abad-138eca961bd6 |
| Bold Desire | RF-BDR-TST-001 | f125a429-992e-4a88-9c87-a1073260525e |
| Change | RF-CHA-TST-001 | f1d8191a-dba6-42fe-b06e-e49929c37da3 |
| Floral Fusion | RF-FLF-TST-001 | f612a1d3-f6f1-443c-94a2-e88582f50fbc |
| Execute | RF-EXE-TST-001 | f6bbc42b-36b2-4e78-8f05-4f682f5b0d56 |
| Bloom | RF-BLM-TST-001 | f90cbce7-817d-4aa6-b668-2bba4aba0396 |
| Icon | RF-ICN-TST-001 | fb71432f-55d6-4218-8ee6-2bcf72428350 |

## Approval boundary

Approve the exact Finder assignments only after the missing baseline schema is reviewed
for a separate release. Separately approve collection membership, imagery and publication,
and the new configurable pack definition/image. No proposed configuration is applied by
this development pass. Migration 012, MEDIA_V2_ENABLED and ordering restrictions are
outside this pass and remain unchanged.
