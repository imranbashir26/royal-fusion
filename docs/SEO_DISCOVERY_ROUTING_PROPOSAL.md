# Sitemap/robots routing proposal — approval required

Prepared 6 December 2026. **Not deployed.** Do not restore root `vercel.json`. This document does not authorize live Vercel, Belmo, environment or publication changes.

7 December pre-launch preparation: the two exact rewrites and no-store headers
are prepared in `frontend/vercel.json` under the Owner's deployment
configuration task and included in the run-20 correction commit. They have not
changed effective production routing. Both discovery publication holds remain false. See
`PRELAUNCH_DEPLOYMENT_READINESS.md`; actual edge status/header verification remains
a deployment gate. The intentionally deleted root file is untouched.

The prepared `frontend/vercel.json` sends API and all three discovery paths to the
existing Belmo backend before the SPA fallback. The earlier committed configuration
lacked the two exact additions, allowing sitemap/robots requests to receive SPA HTML.
Effective deployed configuration must still be verified independently; source files
do not prove active deployment routing.

The prepared release includes these exact rewrites **before the SPA catch-all**,
preserving existing API and blog-sitemap rules; do not duplicate them:

```json
[
  {
    "source": "/sitemap.xml",
    "destination": "https://royal-fusion-3fd8.onbelmo.uk/sitemap.xml"
  },
  {
    "source": "/robots.txt",
    "destination": "https://royal-fusion-3fd8.onbelmo.uk/robots.txt"
  }
]
```

The destination is the **existing backend origin from the current repository rewrite**, not a new canonical-domain setting. Confirm the actual backend deployment origin before applying. No public HTML/asset/API/SSR rewrite is proposed.

Preserve the existing prepared blog-sitemap cache header rule and propose equivalent exact rules for each new document:

```json
[
  {
    "source": "/sitemap.xml",
    "headers": [{ "key": "x-vercel-enable-rewrite-caching", "value": "0" }]
  },
  {
    "source": "/robots.txt",
    "headers": [{ "key": "x-vercel-enable-rewrite-caching", "value": "0" }]
  }
]
```

Backend responses independently set browser/CDN/Vercel-CDN no-store. Header effectiveness, external rewrite status preservation, GET/HEAD behavior and edge-cache behavior still need actual deployment verification. Do not claim that a local proposal establishes them.

Prerequisites: separately approved publication holds and launch robots rules; verified backend artifact and complete public inventory; matching trusted canonical configuration and native public blog delivery; current initial-HTML/indexing limitations reviewed. Restarting the backend while holds remain disabled returns 404, not a published sitemap. See [implementation/release runbook](SEO_SITEMAP_ROBOTS.md).

Rollback: revert only these approved additions and disable discovery publication through an approved release. Keep other routing, the deleted root file, catalogue data, Release 015 and current service configuration intact. Do not submit the sitemap or change Search Console during this preparation phase.
