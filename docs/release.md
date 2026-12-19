# Release and operations

## Upgrade

Extract Batch 03 over ClientSphere. Keep .env, evidence and named volumes. Run start.cmd. It creates a pre-upgrade archive, applies repeatable migrations, starts services and groups verification. The verifier tests real PostgreSQL in a random clientsphere_test database and restores the archive into another temporary database. It drops only those disposable databases. Live checks create/remove their own synthetic records and rule. Do not run scripts/browser.py against populated data. No previous project needs stopping.

## Git collaboration and delivery

Create an empty ClientSphere GitHub repository. Verify git check-ignore .env and inspect staged files. Push main, use feature branches and pull requests, require the integration job in branch protection where supported, and request independent review. CODEOWNERS identifies @lakshya85664. Keep real review evidence; self-review is not independent review. GitHub quality workflow builds images and runs component tests, PostgreSQL integration, restore, Chromium walkthrough, type checking and dependency audits. It uploads evidence and publishes immutable commit-tagged GHCR images on successful main pushes. CI acts as disposable staging. Separate managed staging is not configured.

## HTTPS demonstration

With the local stack healthy, open a second CMD and execute ngrok http 3500. Use its HTTPS origin. In the project directory run python scripts\https_check.py https://YOUR-TUNNEL. It checks TLS trust, UI, health, readiness, unauthenticated denial and scoped session. It refuses redirects. Keep the tunnel active only for demonstration and use synthetic records. If the account tunnel limit is reached, do not stop unrelated projects without authorization. This is temporary HTTPS, not managed production hosting. Permanent hosting requires a managed private database, identity provider, secrets, DNS, TLS, encrypted backups, access review and monitoring.

## Observability and rollback

Use docker compose logs --tail 60 api worker intelligence and the Operations panel. /diagnostics is admin-only. Suggested alerts: failed job, HTTP 5xx rate above 5% or p95 above 2s for five minutes, backup older than 24 hours, provider unavailability above 10%. External alerts not configured. Keep previous node:batch2 image and the pre-upgrade archive. The rollback override switches web/API/worker to batch2 and retains current compatible intelligence. Batch 02 cannot filter custom pipelines or honor their forecast weights, so use forward remediation if new pipelines exist. To roll back when suitable, use docker compose -f compose.yaml -f compose.rollback.yaml up -d --no-build --wait api web worker. To go forward, use docker compose up -d --no-build --wait. Never restore over live records automatically. Validate restoration separately before planning cutover.

## Evidence boundaries

Workspace checks use disposable PGlite and actual PostgreSQL 16.2, Python, Chromium and dependency audits. Windows checks exercise PostgreSQL 17, Redis, worker, real restore and query plans. GitHub review, workflow run, image publishing and tunnel success need execution evidence.
