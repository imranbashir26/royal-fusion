# Current static policy extraction — review only

These are local copies of the current storefront policies, not corrected policies
and not Sanity imports. No effective date has been inferred or assigned.

For each of the four fixed route keys:

- `<key>.html` contains locally rendered current content, including the existing
  policy navigation and shared concierge contact block. No remote content was read
  to generate it. The review snapshot preserves the current wording and links,
  with simple offline reading styles that make animation-hidden headings visible.
- `<key>.source.tsx.txt` is a byte-for-byte copy of its original static React page.
- `manifest.json` records the original path, SHA-256 and an explicit null effective
  date. The focused fixture checks compare each copy with its source.

The HTML is an editorial reference; the source copy is authoritative if layout or
whitespace differs. The separate `../POLICY_CONTENT_CORRECTIONS_PROPOSAL.md` does
not alter any of these copies. Existing mailto links are preserved here; the
prepared Portable Text renderer currently accepts HTTPS and root-relative links
only, so email-link support needs an explicit safe extension or owner-approved
plain-text treatment before content transfer.

Do not upload these files or create Sanity documents until initial content,
effective dates and the CMS editing/cutover plan have been separately approved.
