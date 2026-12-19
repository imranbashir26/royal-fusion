# Release 019 local candidate source review

19 December 2026. Base: main at eaf406acce5e05de12c98b929918b614b2abd096.
This is an implementation self-review, not Owner acceptance or production approval.

The protected `frontend/src/store/checkoutAttempt.ts` intentionally changes three
source statements: detect own `whatsappConsent`, reject its non-boolean values,
and include that optional property in the exact allowed request keys. Historical
attempts with the property absent remain valid. The checkout token, quote,
quantity, purchased-entry and recovery checks are unchanged. The existing store
already deep-freezes and durably saves this request, so the store itself is unchanged.

Canonical LF SHA-256 (no other normalization):

- Previous: `7CA902086C0E5B21080864D985AFE212EABE2D63000C8751EC10D332285B601D`.
- Candidate: `7F5BE2AB71E1004DAA47500A24A7E0460E6DAAACDF64E64A96DBEB06F1445C7D`.

The diff was read against the current Git base before advancing this one fixed
checkpoint. `frontend/tests/whatsappConsent.test.mjs` passed all three checks:
both consent values survive freeze/refresh/changed retries, malformed consent is
rejected, and both clients preserve explicit consent and historical omission.
All 40 other source pins, line-ending rules, negative mutations and executable
retirement/identity checks remain in place. No runtime-generated expected hash or
exclusion was introduced. Review this exact change with the local candidate.

V1/V2 backend changes choose the new atomic wrapper only when an explicit consent
property is present. Old frozen requests retain their original RPC and shape;
omission cannot edit an existing saved consent. A later explicit changed consent
is rejected by the wrapper. The original checkout RPC owns request canonicalization
and receipt semantics; its body/ACL is unchanged. New explicit attempts require
Migration 019, including unchecked consent=false. There is no fallback to unchecked
atomic persistence if that migration is absent. This deployment ordering is mandatory.

The intentional root vercel.json absence and checkoutIntegration.test.mjs exclusion
are preserved. Existing Release 018 documentation was backed up outside Git before
editing the handoff. No installed migration, production environment or release gate
was changed.
