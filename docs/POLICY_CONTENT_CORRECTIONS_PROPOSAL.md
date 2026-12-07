# Policy corrections proposed for owner review

Preparation only. No current policy text or commerce workflow is changed. This is
a technical reconciliation, not a legal-compliance determination. The exact current
policies are retained in `policy-content-review/`.

| Topic | Verified software behaviour | Proposed correction / owner decision |
|---|---|---|
| Free shipping | Connected shipping method: PKR 200; threshold PKR 5,000. Current checked V1/V2 calculation SQL applies the threshold inclusively to merchandise subtotal after discounts (`>=`). No live checkout mutation was performed. | Replace “strictly over” with wording matching an inclusive after-discount threshold, or separately approve a commerce change. Do not silently change checkout to fit the text. |
| Bank transfer | Unpaid bank-transfer orders may move Pending → Confirmed; payment verification gates Processing and Shipped. | Explain that fulfilment waits for recorded payment verification, rather than promising the status stays Pending. Owner must confirm the actual verification process and contact instructions. |
| Cancellation | Supported administrative cancellation covers unpaid Pending, Confirmed and Processing orders; paid cancellation is blocked pending a refund workflow. No customer cancellation button exists. | Include Confirmed and the unpaid restriction. Confirm how staff handle a paid pre-dispatch cancellation manually; do not invent an automated refund process. |
| Fixed quote expiry | Current checkout contracts use quote fingerprints, durable attempts and transactional revalidation. The inspected implementation does not establish the policy's universal 120-second expiry. | Remove the unsupported exact duration and describe revalidation, subject to owner approval. Do not introduce a new timer or promise an indefinite reservation. |
| Cookies | Production access/refresh/session cookies are HttpOnly, Secure and SameSite=Lax; the CSRF cookie is deliberately not HttpOnly. Cookie-setting code does not encrypt every cookie value. | Describe each security property accurately. Do not equate HTTPS transport, signatures or opaque handles with blanket cookie encryption. Password handling is delegated to the identity provider; avoid an unsupported blanket encryption claim. |
| Return period conflict | Static policy and FAQ say 15 days, 97–98% remaining and original packaging. Legacy JSON says 7 days for unused products. The JSON pages do not drive these policy routes. | Confirm the authoritative business policy; retire conflicting legacy wording only in a separately authorized change. Do not import or reinstate the legacy JSON page. |
| Refunds and exchanges | Existing policy promises include 48-hour damage reporting, ordinary returns within 15 days, exchange-only treatment strictly above PKR 10,000, bank-wire refunds and approximately one week after inspection. There is no complete automated eligibility, return-inspection or refund-payout workflow implementing these promises. | Owner must confirm deadlines, evidence, remaining-volume rules, sample/pack exclusions, courier costs, high-value treatment, bank-only refunds and realistic payout timing. Manual commitments are not disproved merely because they are not automated. Preserve unresolved commitments verbatim pending approval. |
| Contact and domain | Policy pages/layout hardcode the Attock address, billing email, WhatsApp and royal-fusion.com. Contact/Footer use public settings; current public rows do not configure contact details. The approved temporary canonical origin is environment-based https://royalfusion.vercel.app. | Owner must confirm business contact details and preferred customer-facing domain references. Consider one approved public contact source, without inventing contact details or treating the temporary canonical origin as proof that business email/domain information is invalid. |

The bundled public-settings shipping defaults (PKR 250 / PKR 7,000) also differ from
the connected configuration. This is a separate consistency decision, not permission
to change pricing, fallback settings, announcements or policies in this phase.

Effective dates must be supplied by the owner for each reviewed policy. Sanity
`_updatedAt` is technical modification metadata, not an effective or approval date.
