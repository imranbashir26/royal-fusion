# WhatsApp notice and future transactional confirmation contract

Focused local verification in the isolated release worktree: legal-policy contracts
10 PASS, consent/frozen-client contracts 3 PASS, selected no-checkbox/false-consent
browser regression 1 PASS, frontend TypeScript and diff checks PASS. Changes remain
unstaged/uncommitted at `fde293676ee9d38284a2907e00902109fc610ab4`; GitHub CI has
not been rerun for them. Original local main and its exclusions are untouched.

Local proposal only. No migration, secret/configuration change, deployment, pairing
or messaging activation is authorized or performed.

## Implemented safe interim behavior

The checkout checkbox is removed. New requests still explicitly serialize
`whatsappConsent:false`; this records that affirmative opt-in was not obtained,
not a customer opt-out action or manufactured consent.
The existing 019 wrapper records false and creates no notification. Its network-free
atomic order path, stock/prices, quote fingerprint and saved token remain unchanged.
Frozen attempts are retried before fresh request construction; old true, false and
omitted values retain their original meaning. No historical order is backfilled.

Both the optional WhatsApp checkbox and the unavailable notice have been removed.
No replacement WhatsApp notice is displayed. Automatic transactional messaging
remains proposal-only and disabled.

The legal-policy regression now checks the existing Place Order agreement and all
four policy destinations instead of requiring the intentionally removed price
confirmation checkbox. It also asserts that obsolete wording is absent.

## Proposed eventual behavior — requires separate approval

Proposed notice, only after the corresponding contract, published privacy disclosure
and activation are approved:
"After you place an order, we will send a transactional order confirmation to the
phone number above on WhatsApp if available. This is not a marketing subscription.
Keep the confirmation shown on this website as your order record."

This wording requires review of the lawful basis and applicable notice/choice
requirements. It must not be described as consent obtained from a checkbox. Delivery
is best effort; a provider failure must never change a committed order's success.

Exact proposed contract:

1. Add optional `whatsappNotificationPolicy:'transactional_notice_v1'` to NEW V1/V2
   order request types, API strict schemas and client serializers. Keep
   `whatsappConsent:false` explicit; reject policy combined with consent=true.
   Requests without the new field retain existing 019 semantics. Do not add this
   field to quotes or change commerce quote fingerprint calculation.
2. Extend saved-attempt exact-key validation to allow only that literal policy.
   Freeze it together with the original phone, consent flag, quote and token.
   Hydration must not add it to old requests. Matching retries replay the identical
   payload; changing policy/phone/consent on an existing token conflicts.
3. A NEW additive migration (candidate 020, number subject to repository allocation)
   adds a private-by-ACL/RLS decision table keyed by authoritative order_id, storing
   policy, notice version and recorded timestamp. Leave
   whatsapp_checkout_consents and historical consent values unchanged. Retain
   restrictive browser/service table grants and narrow service-only definer RPCs.
4. Add a separately versioned checkout wrapper `whatsapp_checkout_020` for the new
   policy. Remove notification-only fields before delegating to unchanged commerce
   RPCs. Lock the saved order, validate its saved notification decision and atomically
   insert the decision, immutable order/item/component snapshot, unique notification
   and audit entry. A committed legacy replay cannot gain the new policy. Failure of
   decision/snapshot/audit recording rolls back the whole new checkout transaction;
   transport never runs inside it. Notification content uses saved order data only.
5. Keep one notification per order. For legacy policy, call the existing 019 path;
   for the new policy, use 020 only after installation and compatible application
   rollout. Never fall back to a non-atomic insert or reinterpret a false consent.
6. Existing pending/sending/sent/delivered/failed/uncertain semantics, attempt fencing,
   pre-send-only retries, provider receipt reconciliation and no blind resends remain.
   Existing gateway/worker/integration/dispatch/ordering controls stay disabled until
   separately authorized. No old order or stored false consent is retroactively sent.

The proposal is not implementation of 020. Production automatic confirmations are
blocked pending policy/notice approval, additive migration review/install, compatible
API/store deployment, hosting/session prerequisites and separately authorized pairing,
delivery acceptance and activation. Removing the checkbox alone enables none of these.
