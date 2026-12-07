# Sitemap/robots routing proposal — approval required

Prepared 6 December 2026. **Not applied.** Do not restore root `vercel.json`. Do not treat this document as authorization to alter Vercel, Belmo, environment or publication controls.

The local `frontend/vercel.json` currently rewrites API and prepared `/blog-sitemap.xml` requests to the existing Belmo backend, then sends other requests to `/`. Without exact additions, `/sitemap.xml` and `/robots.txt` can receive the SPA document instead of their intended MIME types. Effective deployed configuration must be reviewed independently; local files do not prove active deployment routing.

For a future approved release, add only these two exact rewrites **before the SPA catch-all**, preserving every existing rule:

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
