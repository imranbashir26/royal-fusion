# Store Settings follow-up — tracked, not implemented

This record does not change settings, public copy, bank details or commerce rules.

| Follow-up | Existing evidence | Required Store Settings work |
|---|---|---|
| Shipping fallback amounts | `frontend/src/services/publicSettingsMapper.ts` has PKR 250 / PKR 7,000 fallback amounts; `storefrontService.ts` has the same bundled defaults. The approved rule is PKR 200 standard delivery and free shipping at merchandise subtotals of PKR 5,000 or more after discounts, excluding delivery. | Reconcile fallbacks with authoritative settings and failure handling in that phase; do not change checkout calculation/RPCs in policy preparation. Verify exact-threshold behaviour and distinguish display defaults from the serving shipping method. |
| Announcement consistency | Bundled announcement text refers to free shipping above PKR 7,000; announcements may also come from settings and promotions. | Inventory actual enabled announcement sources and remove conflicting rate/threshold claims through approved settings/campaign workflows. Do not activate campaigns, change existing records or assume a bundled string is currently displayed. |
| Configurable bank-transfer instructions | Current payment settings validation permits supported payment-method names and activation, not complete bank instructions. Legacy JSON's “listed account after checkout” is not evidence of a live bank-detail display or proof uploader. | Assess an existing compatible settings location and validation/permissions before proposing storage. No new schema, credential, token or bank-account value is introduced now. Retain authoritative payment enablement and ordering restrictions. |
| Approved support procedure | Authorized support gives instructions through billing@royal-fusion.com / WhatsApp +92 3278647667. Customers send Order Number plus transaction reference or evidence; staff verify receipt of actual funds. | Future configurable copy must describe this approved procedure and validated contact destinations. No customer proof uploader, automatic verification, response-time promise or account details may be invented. |
| Retention policy — approved | Owner-approved periods are now in the Privacy Markdown and structured proposal: six years after the relevant tax period for order/invoice/payment/refund records, active account lifetime subject to legitimate requests, two years after support resolution with exceptions, and unresolved disputes/legal obligations until satisfied. | Authorized staff perform manual retention reviews and deletion-request handling with legal exceptions. No automatic deletion or data deletion implementation is introduced. This content decision is resolved. |

Coordinate customer-visible setting changes with the policy cutover and the separate
FAQ/SEO/legacy proposal. Preserve Banners, Coupons, Contact Messages, reviews and
all commerce records; keep Newsletter removed. Resolve any need for a database
extension through separate approval rather than adding columns during this work.

The first two rows record historical findings. The subsequent completed Store
Settings work removed active stale shipping/announcement fallbacks; see
`docs/STORE_SETTINGS_ADAPTER.md`. Do not repeat that work, change saved campaigns,
or treat preserved prototype JSON as authoritative shipping configuration.
