# Final local security acceptance — 7 December 2026

**Final local security: PASS WITH ACCEPTED EXCEPTIONS — 7 December 2026.**
The Owner explicitly accepts the documented Sanity/CLI residual risks temporarily,
conditional on local-only Studio, trusted inputs and production-artifact isolation.
The authorized reload and focused runtime verification below passed. This is a local
development checkpoint, not production security approval or release activation.
Backend/frontend production dependency audits remain clean; the unchanged complete
installation has 21 accepted Sanity/CLI entries (10 High/11 Moderate; 40 advisory IDs).

This document retains the initial audit and dependency-remediation history. In the
latest phase only affected local services were reloaded and focused runtime checks
performed. No production record mutation, real email, configuration/dependency
change, migration, commit, push, deployment or release activation occurred.

## Evidence and scope

Read the project context and execution ledger, authentication contracts and
implementation, checkout acceptance, Release 016/017 and the guest-claim application
guide. Older prototype descriptions and dependency counts are historical.

Reused the completed 590-check checkout baseline and latest 78-check claiming
acceptance. The latter covers disposable PostgreSQL transactions, authenticated HTTP,
cross-account isolation, concurrent/replayed/expired claims, fenced processing, lost
acknowledgements, immutable retries, atomic purge/audit rollback and unchanged
financial/inventory/fulfillment snapshots. Those native/browser suites were not
repeated: this task changes no database, checkout, crypto, dispatch or frontend logic.
Production migration/security state relies on the Owner's independently reviewed
POST checkpoint; no connected SQL was executed.

## Confirmed findings

| ID | Severity | Evidence and correction | Status |
| --- | --- | --- | --- |
| SEC-01 | Medium | A signed auth callback accepted a `next` path containing a control character between two leading slashes. URL normalization resolved it to an external origin. Reject controls, whitespace and backslashes; independently verify the resolved configured origin. Ordinary relative paths/query values still work. | Fixed locally |
| SEC-02 | Medium | Shared fallback error handling returned raw `error.message` for unhandled 4xx, potentially reflecting submitted credentials or provider details. Return fixed text, validate status, preserve known-error contracts and safe logs; delegate after headers are sent. | Fixed locally |
| SEC-03 | Low | Parser failures before route admission lacked consistent privacy headers. Add no-store to shared errors and private/no-store plus no-referrer before claim parsing. Malformed/oversized proof bodies remain redacted. | Fixed locally |
| DEP-01 | High | Initial backend body-parser 2.3.0 and Zod 4.4.3/4.6.5 were affected on reachable validation paths. Updated to body-parser 2.4.0 and Zod 4.6.7; bounded decompression/early-rejection and affected API tests pass. | Remediated locally |
| DEP-02 | High / Moderate | Multer, React Router, Vite, IP/query parser and compatible DOMPurify/HTTP dependencies updated. Remaining exact/range-constrained Sanity/CLI chains are detailed below. | Web scopes clean; residual tooling review required |

The two initial regressions failed before correction: callback origin escape and
missing privacy headers. Final cases also verify raw 4xx diagnostic redaction,
invalid-status handling, dedicated claim-parser privacy and normal navigation.

## Control assessment

- **Identity and sessions:** provider getUser verification is paired with hashed
  opaque application sessions, identity binding, idle/absolute expiry, revocation
  and serialized refresh leases. Canonical active Admin/wildcard admission and
  configured MFA are rechecked. Customer session class cannot enter Admin operations.
  Recovery/reset, role revocation and cookie behavior passed affected auth tests.
- **API protection:** inspected Admin routers retain identity/permissions, exact
  Origin, CSRF and strict request schemas. Actor/request IDs come from trusted
  context. Customer order queries bind both order ID and session customer UUID.
  CORS is not used as authorization; missing Origin does not bypass write guards.
  Legacy Admin/commerce mutation paths remain disabled in production.
- **Rate limiting:** existing endpoint/IP/account/hashed-claim-signal limits remain.
  Stores are process-local, not distributed. Numeric one-hop proxy trust requires
  verified ingress/header replacement; fixtures cannot establish hosting topology.
- **SQL/XSS/IDOR:** inspected application paths use parameterized RPCs/query builders,
  escaped or allowlisted PostgREST search and parameterized GROQ. No request-driven
  shell/eval or raw HTML insertion was found in inspected application source. React
  text, restricted Portable Text links, published-only validation and safe JSON-LD
  serialization/textContent remain. This is not a production penetration-test claim.
- **Privacy:** public review DTOs omit private identity/moderation fields; owned
  order reads expose that customer's snapshots. CMS drafts require Owner admission;
  public delivery remains published-only. Viewer credentials remain server-side.
- **Claims/outbox:** random 256-bit proof, prefixed hash, AES-256-GCM (12-byte nonce,
  16-byte tag), event/order/expiry AAD, original recipient, token hash, request digest
  and order snapshot checks remain. Registration/dispatch use installed RPC fences.
  Seven-day expiry, eight attempts/23 hours, fixed provider URL, no redirects,
  bounded response/timeouts, immutable request/idempotency key and atomic purge remain.
  Owner recovery requires recent auth/CSRF/original revision and exposes no proof.
- **Commerce:** trusted execution policy still disables real ordering. Transactional
  pricing, PKR 200/5,000 shipping, canonical inventory, frozen snapshots and ownership
  assignment are unchanged. Payment/fulfillment retain revision-aware RPCs. Some older
  non-commerce Admin CRUD uses best-effort application audits, not mandatory atomic
  audits like releases 014–017. Generalizing that guarantee needs separate database/
  architecture review; no broad audit redesign was attempted.

## Initial dependency baseline — superseded by authorized remediation below

Public-registry npm audit completed with expected vulnerability exit1:
**30 affected package entries: 17 High, 13 Moderate, 0 Critical**. Inherited chains
are counted as package entries, not 30 demonstrated exploits. Checker Node: 24.19.0.
Original JSON and advisory URLs are retained outside Git.

- **body-parser 2.3.0:** GHSA-27r3-jxmh-p828, compressed-request DoS. Default
  express.json inflation is reachable before auth; correct before security approval.
  Upstream reports 2.4.0 as fixed. No live DoS payload was sent.
- **Zod 4.4.3/4.6.5:** GHSA-mrhx-c7xc-m3w5, constrained-collection memory exhaustion.
  Request/provider validation uses Zod. Bounds do not replace its upstream fix
  (4.6.6 or newer; audit recommends 4.6.7).
- **Multer 2.4.0:** pending async fileFilter advisory; no custom async fileFilter in
  current uploader, and authorization precedes parsing. No exploit demonstrated;
  audit recommends 2.5.0.
- **React Router 7.18.4:** reported SSR/streaming paths are absent from the current
  SPA; package finding remains, without a demonstrated storefront exploit.
  Audit recommends 7.18.7.
- **Vite 8.1.0:** development-only listener remains loopback; do not serve production
  through it. Audit recommends 8.4.1.
- **Remaining chains:** ip-address, qs, DOMPurify, ws, undici, tar and Sanity/CLI
  dependencies need ancestry-specific remediation or documented residual-risk review.
  No request-driven archive extraction, CLI scaffolding, DOMPurify hook or realtime
  subscription was found in this application source. No broad upgrade, forced audit
  fix, override or manifest/lockfile change was introduced under configuration freeze.

The old PHASE4C_DEPENDENCY_SECURITY.md is historical, not a current clean result.
npm audit does not verify the hosting Node runtime/bundled HTTP implementation or
prove all source-level vulnerabilities absent.

## Initial audit verification and preservation

| Check | Result |
| --- | --- |
| Auth/session regressions plus first two new cases | 53 passed; 0 failed/skipped/cancelled |
| Claim/crypto regressions plus all three new cases | 19 passed; 0 failed/skipped/cancelled |
| Distinct TAP checks | 70 (72 executions; two new cases overlap) |
| Private environment files | Present backend/frontend/Studio env files ignored and untracked |
| Secret scan | 322 source/build/shared files compared to four configured server-secret values: zero matches; no tracked private-key files or credential-signature matches in inspected source |
| Syntax/scoped diff/whitespace | Passed |
| Frontend TypeScript/build | Reused preceding successful acceptance; no frontend changes, so not repeated |

Changed existing application files: backend/server/middleware/authSecurity.js,
backend/server/routes/authV1.js and backend/server/routes/guestOrderClaimsV1.js.
Added backend/server/tests/final-security-acceptance.test.js and this report. Updated
PROJECT_CONTEXT.md and docs/PROJECT_EXECUTION_LEDGER.md as the development handoff.
The 688-file baseline comparison preserves unrelated application work, environment/
dependency files, approved migrations and the excluded checkout integration test;
deleted root vercel.json remains absent.

Listeners remain backend11344, frontend22208 and Studio12436; none restarted.
The fixes are tested local source, not claimed loaded by those existing processes.
Temporary fixture HTTP servers closed cleanly.

Defaults and explicit development overrides differ: the inspected existing local
environment already sets guest linking true and MFA false; confirmation worker and
media V2 are false. These pre-existing values were preserved, not silently changed
or reported as production defaults. Ordering, policy public delivery and sitemap/
robots holds remain in unchanged code. Production environment state was not inspected.

Evidence directory:
`C:/Users/DCS/AppData/Local/RoyalFusion/runtime/security-acceptance-20261207/`.
It contains baseline, pre-fix/final logs, audit JSON, sanitized secret/control scan,
dependency findings and preservation manifest. No secrets/backups enter this report.

## Mandatory release gates

1. Reachable web findings are now corrected. Resolve or explicitly disposition the
   remaining Sanity/CLI findings documented below; do not treat clean web-workspace
   audits as a clean whole-installation audit.
2. Separately authorize loading fixes and verify actual production HTTPS/cookies,
   Origin/CORS, Owner/MFA admission, trusted proxy behavior and release flags. Synthetic
   configuration tests cannot establish deployed security.
3. Before confirmation activation, complete the existing sender/domain, protected key
   custody, transport/tracking and controlled runtime prerequisites. Keep ordering and
   other holds until their own authorization.

No optional feature or architecture replacement is proposed. Functional checkout
PASS remains valid; final security approval is withheld for the concrete gates above.


## Authorized dependency remediation — 7 December 2026

### Result and terminology

The Owner authorized narrow manifest/lockfile security changes after the initial
configuration freeze. **The reachable API/website dependency blockers are corrected.**
Both workspace production audits exit0 with zero findings. Whole-installation audit
still exits1: **21 affected package entries (10 High, 11 Moderate, zero Critical)**.
The original 30 entries (17 High/13 Moderate) represented **58 unique advisory IDs**
(36 High/18 Moderate/four Low); after updates there are **40 unique IDs** (28 High,
12 Moderate). Thus 18 advisory IDs disappear completely. Patched copies of an advisory
may coexist with a constrained vulnerable copy, so package/advisory counts alone do
not describe every corrected path.

Of the original entries, five correspond to direct workspace declarations
(@sanity/cli, Multer, react-router-dom, Vite and Zod); 25 are transitive entries.
The direct react-router-dom finding is itself inherited from react-router.

No blanket security PASS or acceptance of the remaining tooling risks is implied.
All residual paths are in the Sanity/CLI installation closure, not the backend or
frontend production closures. This was checked both by lockfile graph traversal and
actual workspace npm audit. Sanity imports CLI tooling as dependencies, so npm marks
many of these nodes production/non-dev despite their editorial/tooling use; calling
all of them devDependencies would be inaccurate. The direct Studio CLI declaration
is dev-only, but the same installed CLI is also reached transitively through Sanity.
No residual serving entry point was demonstrated in the website/API; that does not
make local Studio/operator, build, import or archive-processing attacks harmless.

### Exact compatible corrections

| Dependency | Before → after | Reason/scope |
| --- | --- | --- |
| body-parser | 2.3.0 → 2.4.0 | Existing Express ^2.2.1 range; publicly reachable compressed JSON parser fixed without changing Express or API architecture. |
| Zod | backend4.4.3/root4.6.5 → shared4.6.7 | Existing direct backend pin updated; compatible CLI ranges share the fixed copy; redundant backend copy removed. |
| Multer | 2.4.0 → 2.5.0 | Existing direct upload parser; no new upload workflow. |
| react-router-dom/react-router | 7.18.4 → 7.18.7 | Patch release, existing BrowserRouter design preserved. |
| Frontend Vite | 8.1.0 → 8.1.6 | Fixed patch on the same minor line rather than audit's broader 8.4.1 recommendation. |
| ip-address | 10.7.3 → 10.7.7 | Compatible express-rate-limit transitive patch line. |
| qs | 6.16.0 → 6.17.1 | Compatible parser range; fixed comma serialization failure. |
| DOMPurify | 3.4.16 → 3.5.1 | Compatible CLI/Studio sanitizer ranges; no application sanitizer replacement. |
| get-it-owned undici copies | fourteen7.30.0 copies → 7.30.5 | Compatible ^7 ranges; root exact7.29.1 remains constrained by Module Federation. |
| Shared ws | 8.22.0 → 8.23.1 | Compatible range; separate exact8.21.3 Module Federation copy remains. |
| tar | 7.5.22 → 7.5.24 | Available compatible partial fix for GHSA-ph3c-p786-j4rp; other advisories require 8.x. |
| Required support packages | content-type2.0.0 → 2.1.0; iconv-lite0.7.2 → 0.7.3; set-cookie-parser2.7.2 → 2.7.3 | Dependencies of the corrected parser/router versions. |

Only four direct pins changed in backend/package.json and frontend/package.json.
Root package.json, sanity/package.json, Sanity6.18.0 and CLI8.16.0 are unchanged.
Lockfile comparison shows 29 version-path changes/removals and **no new package names**.
All transitive updates respect their existing parent declarations. Installation used
ignore-scripts/no-audit; no force fix, override, peer bypass or broad CLI update.
Installed dependency tree validation (npm ls --all --json) exits0.

### Disposition of all original 30 affected entries

Direct means declared by a workspace, not necessarily a direct advisory. Scope is
resolved dependency ancestry; it is not evidence every advertised exploit executes.

| Package entry | Initial severity | Relationship | Installation scope | Current disposition |
| --- | --- | --- | --- | --- |
| @module-federation/dts-plugin | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| @module-federation/vite | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| @oclif/core | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @oclif/plugin-help | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @oclif/plugin-not-found | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity-labs/oclif-plugin-skills-flag | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity/cli | high | Direct + inherited where applicable | Studio/CLI installation | Residual; see constraints below |
| @sanity/cli-build | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity/cli-core | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity/runtime-cli | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity/workbench-cli | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| @sanity/workflow-cli | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| @vercel/frameworks | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| body-parser | high | Transitive | API production | Cleared |
| dompurify | high | Transitive | Studio/CLI installation | Cleared |
| ip-address | moderate | Transitive | API production | Cleared |
| js-yaml | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| minimatch | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| multer | high | Direct + inherited where applicable | API production | Cleared |
| qs | moderate | Transitive | API production | Cleared |
| react-router | high | Transitive | Website production | Cleared |
| react-router-dom | high | Direct + inherited where applicable | Website production | Cleared |
| smol-toml | high | Transitive | Studio/CLI installation | Residual; see constraints below |
| tar | high | Transitive | Studio/CLI installation | Partially corrected; residual pinned copy/range |
| typeid-js | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| undici | high | Transitive | Studio/CLI installation | Partially corrected; residual pinned copy/range |
| uuid | moderate | Transitive | Studio/CLI installation | Residual; see constraints below |
| vite | high | Direct + inherited where applicable | Website dev | Cleared |
| ws | high | Transitive | Studio/CLI installation | Partially corrected; residual pinned copy/range |
| zod | high | Direct + inherited where applicable | API production; Studio/CLI installation | Cleared |

### Remaining vulnerabilities, availability and release impact

| Root advisory group | Unique IDs / maximum severity | Actual remaining path and exposure | Remediation availability / constraint |
| --- | --- | --- | --- |
| js-yaml | 5 / High | CLI framework detection/scaffolding parses local YAML. No web request YAML parser found. | Fixed3.15.2 exists, but @vercel/frameworks3.29.0 pins3.13.1. Even current frameworks3.35.1 and CLI8.39.1 retain that pin. No compatible in-range replacement. |
| smol-toml | 3 / High | Same framework detection, TOML/templates; no application request entry found. | Fixed1.9.1 exists; frameworks pins1.5.2, including its current release. Do not silently override exact dependency contract. |
| tar | 20 / High | CLI/export/skills archive operations. No request-driven archive extraction in the app. Malicious local/import archives remain a real operator risk. | Partial7.5.24 applied; remaining fixes need8.x (some >=8.0.2). CLI/export parents still require7.x; current export6.2.1 has no secure6.x successor. A reviewed multi-parent upgrade is separate from an unguarded tar-major override. |
| undici | 8 / High | Remaining root7.29.1 is exact-pinned by Module Federation dts-plugin; Studio jsdom also resolves that root. Actual SDK-owned ^7.30 HTTP copies were patched. | Fixed7.30.1 exists. Latest dts-plugin2.9.7 uses it, but current workbench2.23.0 pins Vite adapter1.25.1 → dts-plugin2.9.4, still affected. Updating workbench alone cannot clear this chain. |
| ws | 1 / High | Remaining exact8.21.3 inside dts-plugin; declaration extraction/workbench websocket path. Shared runtime CLI copy patched. | Fixed8.23.x exists. Same unpatched parent-chain constraint as undici; no exact-pin override applied. |
| minimatch | 2 / Moderate | Oclif plugin discovery/local glob processing; no request-selected glob endpoint. | Patched11.0.8+ exists; latest compatible Oclif4.14.0 still requires^10.2.5 and newest10.x is10.2.6. Needs compatible upstream parent support or separately reviewed major-path change. |
| uuid | 1 / Moderate | typeid-js CLI telemetry; inspected caller uses v7 plus parse/stringify rather than flagged v3/v5/v6 buffer APIs. No exploit shown through that caller. | Fixed11.1.1+ exists, but latest typeid-js1.2.0 still requires^10. No compatible parent fix demonstrated. |

The other 14 remaining package entries inherit these groups. A newer CLI recommendation
is not proof that its actual dependency graph is clean. Registry candidate metadata,
parent constraints and every advisory ID are retained as evidence. Retain local-only
Studio, native authentication and trusted config/content/archive inputs; do not invoke
scaffold/import/workbench/TypeGen on untrusted material. These are exposure controls,
not patches or an implicit residual-risk approval. An upstream compatible correction,
a separately reviewed targeted parent-chain upgrade, or explicit Owner/security
risk disposition is still required for an unconditional whole-project security GO.

### Focused verification actually performed

| Group | Result |
| --- | --- |
| Backend dependency/auth/security/upload/product/contact/CMS/SEO/settings fixtures | 184 passed; zero failed/skipped/cancelled |
| Frontend auth/blog/metadata contracts | 32 passed; zero failed/skipped/cancelled |
| Browser cases, final case-by-case result | 5 passed: four navigation/metadata cases in first run, account case on isolated rerun |
| Studio policy/release controls fixture | 1 passed |
| Distinct final TAP checks | 222 |
| Frontend TypeScript | Passed, explicit tsc -b exit0 |
| Studio TypeScript | Passed, tsc --noEmit exit0 |
| Frontend production build | Passed, tsc -b and Vite; existing >500KB chunk warning retained |
| Backend production npm audit | 0 vulnerabilities, exit0 |
| Frontend production npm audit | 0 vulnerabilities, exit0 |
| Whole-installation final audit | 10 High/11 Moderate package entries, exit1 as expected |
| Installed dependency graph | npm ls --all exit0 |
| Fresh browser artifact credential scan | 58 files, four configured server secrets compared, zero matches |
| Scoped diff/whitespace and syntax | Passed |

New regressions prove oversized constrained collections reject before visiting their
10,000 elements or expanding validation errors (sync/async), valid gzip still works,
expanded-size limits return413, corrupt/trailing compression safely returns400 and
subsequent requests work, and comma serialization tolerates a non-callable toString.
The prior callback-origin, raw-error redaction and claim-parser privacy fixes are
included and pass unchanged. All mutation checks use existing isolated fixtures/mocks.
No checkout or migration acceptance suites were repeated.

The initial concurrent browser run recorded four passes and **one cancellation at
its existing90-second timeout**, not a clean five-case pass. The identical account
case then passed alone in27.34seconds, with unchanged assertions and timeout. The
only initial diagnostic was the timeout; cold dependency loading/contention is a
possible contributor, not a proven root cause. Both logs are retained; no timeout
increase, sleep workaround or application/test assertion relaxation was used.

### Preservation and remaining runtime gates

Changed files in this remediation: backend/package.json, frontend/package.json,
package-lock.json, backend/server/tests/dependency-security.test.js,
docs/SECURITY_FINAL_ACCEPTANCE.md and PROJECT_CONTEXT.md. No application implementation,
SQL, schema, environment, credentials or release control changed. Approved migrations,
excluded checkoutIntegration test and intentionally absent root vercel.json remain
unchanged. Existing backend11344, frontend22208 and Studio12436 were not restarted.
Packages on disk/source checks are not verification that existing processes loaded
the updates. Authorized runtime reload and production HTTPS/Origin/proxy/MFA/flag
verification remain required. Existing email/key custody and all other release holds
remain separate; this work authorizes no sending, ordering, publishing or deployment.

Evidence directory:
C:/Users/DCS/AppData/Local/RoyalFusion/runtime/dependency-security-20261207/.
It holds before/final audit JSON, scope/parent metadata, unique advisory inventories,
lock changes, test/build logs, tree validation, artifact secret scan and preservation
fingerprints. No credentials or provider data are copied into this report.

### Exact remaining advisory inventory

This lists 40 unique IDs, independently of the21 inherited package entries.

| Advisory | Severity | Published title |
| --- | --- | --- |
| [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) | high | node-tar UnpackSync never completes sync-stream extraction after any failing entry (PEND/UNPEND imbalance) |
| [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) | high | js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources |
| [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) | high | undici vulnerable to TLS certificate validation bypass via dropped tls options in Agent |
| [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) | high | ws: Memory exhaustion DoS via unbounded automatic pong responses |
| [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339) | high | node-tar: Symlink containment bypass via chained symlinks lets tar.x() create links that resolve outside the extraction directory (regression since 7.5.5) |
| [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) | high | node-tar: Symlink target escapes the extraction directory through an in-archive symlink chain |
| [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685) | moderate | undici vulnerable to Denial of Service via unbounded memory in the EventSource parser |
| [GHSA-4w7w-5xrc-9h26](https://github.com/advisories/GHSA-4w7w-5xrc-9h26) | high | undici vulnerable to cache poisoning and cross-user disclosure via cross-origin redirects |
| [GHSA-52cp-r559-cp3m](https://github.com/advisories/GHSA-52cp-r559-cp3m) | high | js-yaml: YAML merge-key chains can force quadratic CPU consumption |
| [GHSA-55wc-3pg8-jfw6](https://github.com/advisories/GHSA-55wc-3pg8-jfw6) | moderate | undici vulnerable to Denial of Service via unhandled exception in the decompress interceptor |
| [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj) | high | JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported |
| [GHSA-6wwr-g865-f46r](https://github.com/advisories/GHSA-6wwr-g865-f46r) | high | node-tar: Nested symlink target can escape node-tar extraction root |
| [GHSA-72fp-85cc-g945](https://github.com/advisories/GHSA-72fp-85cc-g945) | high | node-tar crashes the process with an uncaught exception on a 4-byte zstd magic header when the Node runtime lacks native zstd |
| [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) | high | node-tar: A small archive exhausts memory or CPU through path-reservation bookkeeping |
| [GHSA-7w5x-hrqm-74c2](https://github.com/advisories/GHSA-7w5x-hrqm-74c2) | high | smol-toml: Denial of Service via malformed TOML documents |
| [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) | high | node-tar: Denial of service via unbounded memory allocation bypassing maxDecompressionRatio |
| [GHSA-98v3-7xjr-fg83](https://github.com/advisories/GHSA-98v3-7xjr-fg83) | high | node-tar async extraction deadlocks permanently when an entry's linkpath is a hierarchical relative of its own path |
| [GHSA-9fm3-97px-rjf6](https://github.com/advisories/GHSA-9fm3-97px-rjf6) | moderate | undici WebSocket client vulnerable to Denial of Service via unbounded automatic PONG buffering |
| [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) | high | node-tar: Decompression within the ratio limit is buffered in memory without backpressure, and zero-size entries queue without bound |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | moderate | minimatch: minimatch.escape() output matches more or less than the literal input |
| [GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472) | moderate | undici vulnerable to Subresource Integrity bypass via non-lowercase algorithm tokens |
| [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) | high | node-tar: Global PAX extended header injects attacker-controlled linkpath into tar.Parser entries, bypassing strict-mode validation |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | moderate | minimatch has potential denial of service via globparts amplification |
| [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) | high | node-tar: Symlink linkpath escape check is lexical: '..' after an in-archive symlink creates symlinks outside the extraction directory |
| [GHSA-h67p-54hq-rp68](https://github.com/advisories/GHSA-h67p-54hq-rp68) | moderate | JS-YAML: Quadratic-complexity DoS in merge key handling via repeated aliases |
| [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) | high | node-tar: SymbolicLink extraction escapes the extraction directory on non-Windows hosts via a backslash separator differential |
| [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) | high | node-tar: Symlink linkpath containment bypass via entry paths ending in '/.' |
| [GHSA-mh29-5h37-fv8m](https://github.com/advisories/GHSA-mh29-5h37-fv8m) | moderate | js-yaml has prototype pollution in merge (<<) |
| [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) | high | node-tar: Symlink containment bypass via nested symlink + '..' (lexical linkpath check) |
| [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) | high | node-tar: Newline injection in PAX extended-header records enables entry-attribute forgery (path overwrite → npm postinstall RCE on Windows) |
| [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p) | moderate | node-tar: ReadEntry pending PAX size reapplication permits metadata-body file smuggling  |
| [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm) | high | undici vulnerable to Denial of Service via TLS 1.2 certificate-changing renegotiation |
| [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) | high | node-tar: Archive framing differential from PAX size still being applied to GNU/PAX meta entries via ReadEntry and related size/precedence inconsistencies |
| [GHSA-r4xh-jqrq-34v2](https://github.com/advisories/GHSA-r4xh-jqrq-34v2) | moderate | smol-toml: Quadratic-time parse() from parseKey rescanning to end of document on each key line |
| [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) | high | node-tar parses PAX extended headers by newline-splitting instead of length-delimiting, causing record dropping and forged-field injection |
| [GHSA-v3rj-xjv7-4jmq](https://github.com/advisories/GHSA-v3rj-xjv7-4jmq) | moderate | smol-toml: Denial of Service via TOML documents containing thousands of consecutive commented lines |
| [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq) | moderate | uuid: Missing buffer bounds check in v3/v5/v6 when buf is provided |
| [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) | high | node-tar: Incomplete NUL-byte truncation in ustar, GNU, and PAX names causes name differentials and async crashes |
| [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c) | high | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings |
| [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) | high | node-tar PathReservations.getDirs() quadratic memory amplification via unbounded symlink linkpath depth — uncatchable OOM process kill |

## Final authorized local runtime checkpoint — 7 December 2026

**PASS WITH ACCEPTED EXCEPTIONS.** This dated checkpoint supersedes the earlier
local NO-GO pending risk review/reload. It does not authorize production deployment,
change the commercial/release controls or represent production security verification.

### Explicit Owner acceptance and conditions

The Owner temporarily accepts the documented, unchanged21 Sanity/CLI package entries
(10 High,11 Moderate;40 unique advisory IDs) for this local development scope only:

- Studio remains loopback-only, with existing native Sanity authentication/permissions.
- Inputs/configuration/content/archives remain trusted. No untrusted scaffolding,
  imports, templates, workbench or TypeGen operations are authorized by this acceptance.
- Vulnerable tooling stays outside the production website/API dependency/artifact
  boundaries. The shared development installation still physically contains tooling;
  no OS/container isolation or deletion of those packages is claimed.
- Reassess before exposing Studio, changing trusted-input assumptions, changing
  dependency/hosting packaging or proceeding to a production release. This is temporary
  risk acceptance, not a patch, automatic permanent waiver or new publishing permission.

Local checks reconfirmed zero residual flagged paths in backend/frontend production
dependency closures against the unchanged accepted lockfile. The existing production
website artifact had55 HTML/JS/map files inspected, with no selected Studio/CLI tooling
identifiers. The preceding clean web audits/build/tree/credential-scan evidence remains
valid and was reused. Actual hosting deployment archives were not inspected or changed;
their packaging must preserve this boundary before production release.

### Reloads and health

| Service | Previous → current PID | Runtime evidence |
| --- | --- | --- |
| Backend | 11344 →14396 | Same node server/index.js and backend cwd, independent hidden persistent launch; one4177 listener. Isolated-console Ctrl+C stopped the verified previous process. |
| Frontend | 22208 →3084 | Same frontend Vite command/cwd; actual startup reports Vite8.1.6; one::1:5173 listener. |
| Studio | 12436 →13748 | Same configured CLI dev command/cwd with --host127.0.0.1 --port3333; one127.0.0.1:3333 listener. Startup reports its existing Vite8.3.4. |

Frontend/Studio stops targeted only their verified Node PIDs; shared terminal parents
were not signalled. Old listeners were gone before replacements launched. Launches
are independent of the verification checker. No environment assignments or files were
changed. Backend retains its previous:: binding; do not describe it as loopback-bound.

Three backend HTTP200 health checks, spaced at least five seconds apart, returned
status ok, Supabase configured/healthy and authentication configured. The legacy
databaseProvider=json label was not treated as a connectivity failure. Frontend and
Studio HTTP pages load200. No startup exception or credential disclosure was found;
backend stderr is empty. Frontend/Studio diagnostic logs are retained outside Git.

### Actual configuration and unchanged release holds

Effective unchanged dotenv configuration was evaluated with the same configuration
factories used by the new launches. HTTP cookies/CORS confirm relevant behavior:

| Setting | Actual local value |
| --- | --- |
| Runtime | development |
| Customer/Admin providers | Supabase / Supabase |
| Configured Admin MFA | false |
| Guest linking override | true |
| Secure cookies / proxy trust | false / false |
| Development loopback Origin allowance | true |
| Exact Origins | https://royalfusion.vercel.app and http://localhost:5173 |
| Confirmation worker / dispatch | false / false; DISPATCH_DISABLED |
| Ordering / mediaV2 / sale scheduling | false / false / false |
| Policy Studio editing / public CMS delivery | true / false |
| Sitemap / robots publication | false / false |

MFA-off, non-secure development cookies and the linking override are preserved and
reported, not mistaken for production hardening or disabled defaults. There is no
claim of MFA-protected production admission from this local result. Prior verified
inactive SEO metadata evidence is reused; no SEO writer or activation was invoked.

### Focused runtime results

**37 recorded assertions against actual reloaded listeners passed:**

- Anonymous Admin SEO/settings/confirmation operations/private previews return401
  INVALID_CREDENTIALS; customer history/claim capability return401 AUTH_REQUIRED.
  Protected responses remain no-store. Incomplete identity cookies fail closed.
- Actual Origin/CORS enforce exact approved origins, retain the explicit development
  loopback override and deny an unrelated external Origin. Missing Origin and missing
  pre-auth CSRF fail before any provider login operation.
- Malformed auth JSON returns the corrected fixed generic400 without synthetic
  credential reflection; no-store and server-owned request correlation are observed.
- Malformed/oversized claim input returns400/413, with private no-store and no-referrer
  before authentication. Runtime logs do not contain the synthetic sentinels.
- A callback with no valid signed state is denied without Location/provider exchange.
  Signed-success redirect behavior is verified in the isolated runtime below.
- GET/HEAD sitemap and robots return404/no-store; public CMS policy delivery remains
  disabled. All five actual published pack DTOs have orderingEnabled=false and
  purchasable=false. No order submission, checkout writer or outbox operation ran.
- Frontend/Studio HTTP pages load; no confirmation-processing events appear with
  the disabled worker. A separate HEAD probe for the backend .env through Vite returns
  403; file contents were not read.

**22 assertions against an ephemeral loopback HTTP auth runtime passed.** It imports
the current application modules and reproduces actual nonsecret development policies,
but uses synthetic identities, a synthetic CSRF secret/provider and in-memory sessions:
customer/Admin login, correct HttpOnly cookies/no token DTO, session-class isolation,
Owner admission, CSRF/Origin rejection, a valid CSRF operation in memory, cross-identity
cookie rejection, signout/revocation and signed callback redirects (control characters
and a normal relative destination). The gateway observes requireMfa=false, matching
the actual local override. Its temporary server closed after completion.

No connected authenticated session was created/restored/refreshed during these checks:
doing so can update application-session heartbeat records. Positive identity/MFA
behavior therefore uses isolated runtime HTTP plus prior valid acceptance evidence;
it is not presented as a new connected Owner/customer login. The actual connected
probes use anonymous/invalid guard requests and public/read-only data only.

The first connected probe incorrectly expected AUTH_REQUIRED for Admin401 responses.
Inspection confirmed the existing Admin contract is INVALID_CREDENTIALS/401. Only
that probe expectation was corrected to the exact existing contract; status/access
assertions and application code were not relaxed or changed. Final37 checks pass.

### Preservation and remaining production gates

Only PROJECT_CONTEXT.md and this report changed in the repository during this phase.
The681-file baseline protects application/security code, dependencies/lockfile,
environment/configuration, approved migrations and the excluded checkout integration
test. Deleted root vercel.json remains absent. No dependency remediation, checkout/
migration acceptance or unrelated security suite was repeated. No real orders,
emails, database writes, configuration changes, commits or deployments occurred.

Evidence:
C:/Users/DCS/AppData/Local/RoyalFusion/runtime/security-runtime-20261207/ contains
reload identities, startup logs, three health results, effective control values,
37 connected/22 isolated assertion results, artifact boundary checks, private-file
HEAD result and final preservation fingerprints. Credentials/cookies are not copied
into the result files or report.

**No remaining blocker to this scoped local acceptance.** Production runtime HTTPS,
secure cookies, Owner/MFA configuration, proxy/network topology and actual hosting
artifact packaging remain separate verification/release gates. Existing protected
email configuration, sender/key custody and separately authorized ordering/content/
discovery/SEO publication gates also remain. No production readiness or activation
is inferred from this local PASS WITH ACCEPTED EXCEPTIONS.
