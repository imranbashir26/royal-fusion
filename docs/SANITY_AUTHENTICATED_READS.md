# Server-only Sanity editorial reads

The existing published delivery client remains token-free, explicitly uses the
`published` perspective, and retains its release flags and canonical-origin checks.
It never shares its SDK instance with the separate editorial reader.

`createSanityEditorialReadService()` consumes `SANITY_API_TOKEN` from the backend
environment. Store the existing Viewer credential only in ignored `backend/.env`;
never use a Vite or Studio environment variable for it. The project, dataset and
API version remain pinned to `6n1y88j4`, `production` and `2025-01-01`.
Editorial connectivity does not require changing `CLIENT_ORIGIN` or enabling any
public delivery flag. Studio remains the only editor and publisher.

The service exposes only `inspect()`, `list()` and the fixed bounded `policySnapshot()` preparation read; neither SDK instances, generic queries nor
mutation methods escape. It first verifies authenticated identity with GET
`/users/me`, discards identity details, then queries bounded article metadata and
counts. Both reads bypass CDN caching and have bounded, abortable deadlines.
The inventory query intentionally uses `raw` to distinguish draft and published
versions. `versions.**` release documents are excluded. Published counts count
native published documents, draft counts include draft-only articles and pending
edits to published articles, and unique counts deduplicate the `drafts.` prefix.
Author and category counts follow the same rules. Metadata pagination counts
versions; it does not silently change the unique-article total.

Missing tokens, authentication/permission failures, timeouts and malformed provider
responses produce fixed errors without SDK exceptions, causes, headers or tokens.
No anonymous fallback is used for editorial reads. Schema validation strips unknown
response fields. The protected `GET /api/v1/admin/blogs` endpoint enforces existing
Admin authentication, `*` or `blogs.manage` authorization, request limits and
private/no-store caching. It never exposes SDK instances or credentials.
See [local Journal integration](BLOGS_JOURNAL_INTEGRATION.md) for current delivery
configuration and the Admin dashboard.

Explicit read-only verification from the repository root:

```powershell
node backend/server/scripts/check-sanity-read.mjs
```

This loads the existing `backend/.env` without overwriting process environment
values and prints counts and bounded metadata, never credentials or user identity.
Do not publish this editorial output through public endpoints. Successful reads
prove token validity and access to the returned documents, not the absence of
additional token privileges or documents hidden by custom role filters. Viewer
role provisioning remains controlled in Sanity; no write probe is performed.

Focused isolated checks:

```powershell
node --test backend/server/tests/sanity-editorial-read.test.js backend/server/tests/sanity-blog-v1.test.js backend/server/tests/blog-activation.test.js
```

No documents, schemas, media, permissions, delivery flags or canonical origins are
modified by either verification path.
