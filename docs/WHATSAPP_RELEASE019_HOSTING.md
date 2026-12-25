# Release 019 gateway hosting preparation

## Current local implementation: shared Belmo container

This section supersedes the separate-service preparation below. Production database
POST inventory is accepted in `WHATSAPP_RELEASE019_VERIFICATION.md`. No host rollout,
new secrets/login, real account pairing or activation has been performed.

The repository now installs both production workspaces in `nixpacks.toml` and starts
`node scripts/start-container.mjs`. Keep Belmo Base Directory `/` (repository root),
the pinned Node 22.20+ runtime within 22.x, and the existing public PORT. Clear stale
dashboard install/build/start and NIXPACKS overrides; if a Start Command is required,
use exactly `node scripts/start-container.mjs`. Do not run the root frontend build.
No Docker image or reverse proxy is needed for this shared-container topology.

The lightweight parent launches Express and, only when explicitly enabled, the
existing gateway as separate Node children. Express remains the sole public listener.
Gateway is forced to `127.0.0.1:4188`; do not publish or proxy that port. Reserve 4188
for the gateway; the public PORT must differ. For the later authorized integration,
set `WHATSAPP_GATEWAY_URL=http://127.0.0.1:4188`. Only that exact HTTP base (optionally
with a trailing slash) is permitted in production; localhost aliases, alternate
ports and remote HTTP remain rejected. Existing bearer authentication, Origin
rejection, Owner/CSRF/recent-auth controls, limits and remote HTTPS remain intact.

Runtime variables in the existing Belmo service:

| Variable | Configuration |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Existing Belmo public API port; not 4188 |
| `WHATSAPP_GATEWAY_ENABLED` | Keep `false` until authorized to start the gateway |
| `WHATSAPP_WORKER_ENABLED` | Keep `false` |
| `WHATSAPP_INTEGRATION_ENABLED` | Keep `false` |
| `WHATSAPP_GATEWAY_PORT` | 4188; supervisor enforces this internally |
| `WHATSAPP_GATEWAY_URL` | `http://127.0.0.1:4188` when configuration is authorized |
| `WHATSAPP_GATEWAY_SECRET` | Protected random bearer secret, at least 32 characters |
| `WHATSAPP_AUTH_DATABASE_URL` | Dedicated direct PostgreSQL auth-role URL, not a pooler |
| `WHATSAPP_AUTH_KEY_BASE64` | Protected base64 encoding of exactly 32 random bytes |
| `SUPABASE_URL` | Existing intended production HTTPS API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Protected server-only service-role key for gateway RPCs |

Retain existing backend `SUPABASE_SECRET_KEY` and other API settings unchanged;
the gateway explicitly requires `SUPABASE_SERVICE_ROLE_KEY`, not that alias.
Neither credential belongs in frontend/build variables. The parent removes the
auth database URL/key from Express's child environment and allowlists gateway
variables; shared hosting administrators and the same OS identity remain one trust
boundary. This is not OS isolation. No settings are provisioned by these changes.

Preserve `whatsapp_control.enabled=false` and all existing ordering controls.
Disabled gateway startup is skipped, not repeatedly restarted. Enabled gateway
startup can write auth rows and restore a previously registered session even when
the worker is off; authorization is required before changing its enabled flag.

Gateway failure leaves Express running and retries at 1/2/4/8/16/30/30/30 seconds.
After eight retries it stays unavailable until deliberate container restart;
the budget does not reset after a brief successful start. Error logs use fixed
diagnostics. PostgreSQL ownership contention during redeploy follows the same finite
budget and never bypasses the existing advisory lock. There is no new send retry or
notification state reset. Auth encryption/outbox/attempt fencing remain unchanged.

On parent SIGTERM/SIGINT, pending restarts are cancelled and both children receive
SIGTERM. Express stops its email polling timer, drains HTTP connections for up to
15 seconds, then terminates remaining connections. The parent allows 20 seconds
before SIGKILL. Gateway shutdown retains its existing socket halt/DB disconnect;
it does not perform logout or clear persisted auth. API exit stops the gateway and
returns failure to Belmo; verify the platform restarts a failed API container.
The supervisor does not detect a live-but-hung process; private status/resource
monitoring remains necessary. TCP API health is not proof of gateway readiness.

Before hosted deployment, confirm Belmo Starter permits these two related Node
processes inside ONE API service. Public Worker-product restrictions do not establish
permission for this arrangement. Confirm outbound WhatsApp HTTPS/WebSockets,
direct Supabase DNS/IPv6 reachability and certificate validation. No paid Worker or
Docker capability is required by this implementation.

Request stop-before-start deployment and a termination grace period exceeding the
20-second parent bound. If Belmo mandates overlap, ensure the old container shuts
down within the finite retry window (about 121 seconds), and verify how a permanently
degraded new gateway is surfaced while the API stays healthy. Existing PostgreSQL
locking prevents simultaneous ownership, but does not guarantee available handover.
Do not add a force-unlock or disable session fencing to solve deployment contention.

The shared 0.5 vCPU/512 MB limit remains an unverified resource ceiling, not a proven
capacity target. Two Node heaps, buffers, TLS, Baileys reconnect/pairing work and the
API share the cgroup. Keep substantial RSS headroom and measure combined peaks and
API latency in a separately authorized hosted validation. Heap flags alone cannot
cap RSS; do not claim fixed per-process memory guarantees. A cgroup OOM can still
interrupt Express despite process-level gateway failure isolation. If insufficient,
leave gateway disabled; do not compromise checkout availability.

Focused local evidence: three affected WhatsApp Admin/proxy tests, six supervisor
checks and one selected Belmo packaging contract pass (10 total), including a real
synthetic child-process crash/shutdown. Initial Windows
subprocess expectation assumed Unix signal semantics; corrected to assert Windows
termination vs Unix graceful exit. No production services or provider sockets were
started. Syntax and diff checks pass. Existing unrelated test evidence is reused.

The role, TLS, encrypted PostgreSQL session, backup and staged activation requirements
below still apply. Historical pending-POST and separate-service/proxy statements below
are superseded by this section; no production role/secrets/activation is implied.

Preparation only. No service, secret, login, policy, pairing or messaging activation
has been performed. Reuse the existing `whatsapp-service` workspace unchanged.
Migration installation is Owner-reported; independent POST new-object review is
pending receipt of that inventory. Do not rerun the migration or completed tests.

## Belmo suitability and remaining host decisions

Belmo documents persistent API services, monorepo commands and Node 24 support.
Its Worker service is persistent with restart supervision, but provides no public
HTTP endpoint and requires Pro/Custom. The gateway includes an authenticated HTTP
control API, so a bare Worker is not a complete solution for the existing Admin UI.

The existing gateway binds **127.0.0.1:4188**, reads `WHATSAPP_GATEWAY_PORT` rather
than `PORT`, and requires remote HTTPS from the Express API. Belmo's API routing
and TCP health checks use a configured port. A stock deployment has not been shown
to route into this loopback listener. Merely setting PORT or choosing Worker is
insufficient. Do not change the existing Royal Fusion API service to accommodate it.

The suitable topology, subject to Belmo confirmation, is a separate API service
with Node and a reverse proxy supervised in the SAME container/network namespace:
Belmo HTTPS/private ingress -> proxy on 0.0.0.0:<configured ingress port> ->
127.0.0.1:4188. Do not expose 4188. Preserve bearer Authorization and no-store
responses. Restrict ingress to the Royal Fusion API host using platform networking
or an independently verified proxy access rule. Do not trust arbitrary forwarded IP
headers. A bearer-protected public URL alone does not meet the documented private
ingress requirement. Use a real HTTPS base URL with no path, credentials or query.

Before selecting this host, confirm the existing account's service slots/plan,
Docker or equivalent same-container proxy support, trusted ingress restriction,
outbound HTTPS/WebSockets, DNS, direct Supabase PostgreSQL reachability (including
IPv6 when required), and TLS certificate validation. Belmo's public documentation
does not establish these settings for this account. No final production host GO is
claimed until those points are verified. If unavailable, use a persistent host
supporting this topology; no application rewrite is required by this plan.

Use one gateway instance for this session; disable overlapping/rolling replacement
for it and stop the old instance before starting its replacement. A second process
cannot acquire the PostgreSQL advisory session lock and will fail startup. Existing
Belmo zero-downtime overlapping startup must therefore be explicitly addressed.
Keep manual deployment control for this service until its rollout is authorized.

References (reviewed during preparation):
- https://belmo.io/docs/deploy-an-api
- https://belmo.io/docs/deploy-a-worker
- https://belmo.io/docs/

## Repository and commands for later authorized hosting

- Repository: Royal Fusion; branch main; verified application commit
  `12d68de8d4a4ac1b5837742bd38ada7d1a5061f5`.
- Working directory: repository root (retain root workspace lockfile).
- Runtime: Node 24, or Node 22.20+ within major 22, per workspace engines.
- Dependency command:
  `npm ci --workspace @royal-fusion/whatsapp-service --include-workspace-root=false --omit=dev --ignore-scripts --no-audit --no-fund`
- Node command: `npm start --workspace @royal-fusion/whatsapp-service`.
- A container supervisor must also manage the private reverse proxy, terminate both
  on shutdown and propagate a failed child process to the platform. Proxy/container
  packaging is not yet implemented or deployed; do not pretend the Node command
  alone supplies it. Configure the ingress port explicitly; it must differ from 4188.
- No frontend build, migration command, local .env loading or local auth directory.
- Allow graceful SIGTERM shutdown before replacement; monitor restart loops,
  session-lock failures, resource exhaustion, database availability and private status.
  TCP ingress health alone does not establish gateway/session health.

## Protected runtime variables

Configure only in the host secret manager during a later authorized step; never
VITE variables, Git, build logs or pasted diagnostics. The service does not load dotenv.

| Host | Variable | Required setting / meaning |
| --- | --- | --- |
| Gateway | `WHATSAPP_GATEWAY_ENABLED` | Keep `false` now. A later authorized running gateway needs `true`; false exits successfully without starting a listener. |
| Gateway | `WHATSAPP_WORKER_ENABLED` | `false`; polling/sending remains off. |
| Gateway | `WHATSAPP_GATEWAY_PORT` | `4188`, internal loopback listener. |
| Gateway | `WHATSAPP_GATEWAY_SECRET` | Independent random secret, at least 32 characters; same value on API host. |
| Gateway | `WHATSAPP_AUTH_DATABASE_URL` | Direct PostgreSQL URL using only the dedicated auth login below. URL-encode credentials; no ssl* URL parameters. |
| Gateway | `WHATSAPP_AUTH_KEY_BASE64` | Base64 representation of exactly 32 random bytes; retain outside PostgreSQL. |
| Gateway | `SUPABASE_URL` | Intended production project's HTTPS API URL. |
| Gateway | `SUPABASE_SERVICE_ROLE_KEY` | Server-only service-role credential for the three outbox/Admin RPCs, separate from auth DB login. |
| Existing API | `WHATSAPP_INTEGRATION_ENABLED` | Keep `false` until separately authorized. |
| Existing API | `WHATSAPP_GATEWAY_URL` | Future restricted HTTPS gateway base URL; no path/query/credentials. |
| Existing API | `WHATSAPP_GATEWAY_SECRET` | Same gateway bearer secret. |

Keep the database `whatsapp_control.enabled=false` and existing ordering controls
unchanged. An enabled gateway automatically restores an already registered session,
even with worker disabled: do not start it against existing paired auth without
authorization. Initial startup can write fresh encrypted auth credentials even before
pairing. A disabled gateway must not be deployed as an always-restarting worker.

Remote auth database TLS uses certificate verification. Do not disable validation,
set NODE_TLS_REJECT_UNAUTHORIZED=0, or add sslmode/ssl* URL overrides. If the provider
requires an extra CA, arrange a verified trust bundle through Node's supported
trust configuration during the authorized hosting step; do not introduce a fallback.

## Dedicated auth database role — future operator instructions only

Provision `royal_fusion_whatsapp_auth` as a non-superuser LOGIN with NOINHERIT,
NOCREATEDB, NOCREATEROLE, NOREPLICATION and NOBYPASSRLS, no role memberships and a
privately provisioned strong SCRAM password. Never use postgres or service_role as
the direct database login. Provisioning is separate from Migration 019 and has NOT
been performed. The intended grants/policy, for later separately authorized execution:

```sql
GRANT CONNECT ON DATABASE postgres TO royal_fusion_whatsapp_auth;
GRANT USAGE ON SCHEMA whatsapp_private TO royal_fusion_whatsapp_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_private.auth_state
  TO royal_fusion_whatsapp_auth;
CREATE POLICY whatsapp_auth_gateway_019 ON whatsapp_private.auth_state
  TO royal_fusion_whatsapp_auth USING (true) WITH CHECK (true);
```

Do not grant public-table, commerce-RPC, schema-CREATE, ownership or administrative
rights. Verify effective privileges, including inherited PUBLIC grants: NOINHERIT
does not suppress PUBLIC privileges. Resolve any unexpected effective access before
use without broadening permissions or changing existing architecture implicitly.
This role needs PostgreSQL's advisory lock functions for single-session ownership.
Use the direct database endpoint, not transaction OR session poolers. Network access
must allow the host to retain this connection; database connection loss halts gateway
ownership. There is no multi-account/session sharding in this implementation.

## Persistent encrypted session and recovery

Auth credentials and Signal keys persist in `whatsapp_private.auth_state`, encrypted
using AES-256-GCM with fresh nonces and row-name AAD. Use installed Baileys serializers;
do not replace this with multi-file auth, a volume, local JSON or a different store.
No persistent filesystem volume is required for the existing auth implementation.

Back up database auth rows AND their matching encryption key separately and privately.
Arrange a controlled restore acceptance step before pairing; do not rotate/delete the
key while rows depend on it. Do not log QR data, auth rows, message bodies, URLs with
credentials, headers or raw provider errors. Lock down secret and backup access.

Future sequence: obtain/review POST inventory; verify Belmo topology/account access;
authorize host packaging and restricted-role/secret provisioning; authorize paused
gateway deployment; separately authorize Owner pairing/session-restoration checks;
separately authorize fixed self-test and delivery acceptance; review backlog before
any worker/dispatch enablement. None of these is authorized by preparing this document.
