# ClientSphere

**Project 06 | Enterprise CRM, Sales Pipeline & Workflow Automation Platform**

[![Quality workflow](https://github.com/lakshya85664/ClientSphere/actions/workflows/quality.yml/badge.svg)](https://github.com/lakshya85664/ClientSphere/actions/workflows/quality.yml)

Developer: Lakshya Paliwal  
Technical Skills Evaluation | Batch 03 verified local release | 19 December 2026

ClientSphere manages leads, contacts, companies, sales opportunities, pipeline forecasting, calendars and email sandbox proposals, workflow automation and AI-assisted follow-ups. All data is synthetic. The local release and temporary HTTPS demonstration passed verification on 19 December 2026. GitHub integration passed. Both commit-tagged GHCR images were published after retrying the publish job.

## Verified release evidence

| Resource | URL / result |
|---|---|
| GitHub | [lakshya85664/ClientSphere](https://github.com/lakshya85664/ClientSphere) |
| Verified source | [ec77f12](https://github.com/lakshya85664/ClientSphere/commit/ec77f1276025cd7f4112c3b2592269330885a9ae) |
| GitHub workflow | [ClientSphere quality run #2](https://github.com/lakshya85664/ClientSphere/actions/runs/50476329982) |
| Local release | Batch 03 PASS, all six services healthy |
| Integration job | Passed |
| Image publishing | Passed on retry; both images use immutable SHA tag ec77f1276025cd7f4112c3b2592269330885a9ae |
| HTTPS demo | [quartered-justifier-alone.ngrok-free.dev](https://quartered-justifier-alone.ngrok-free.dev) |
| HTTPS check | PASS TLS, UI, health, readiness, unauthenticated denial and tenant session |

Published image references:

- `ghcr.io/lakshya85664/clientsphere-node:ec77f1276025cd7f4112c3b2592269330885a9ae`
- `ghcr.io/lakshya85664/clientsphere-intelligence:ec77f1276025cd7f4112c3b2592269330885a9ae`

All local release checks passed, including isolated backup restoration, real PostgreSQL tests, worker scheduling, query plans and both tenant sessions. The test command uses serial file execution (--test-concurrency=1) to reduce database-fixture resource contention. Dockerfiles label both images with their repository source.

The HTTPS demonstration depends on the local Docker stack and ngrok tunnel remaining active. No permanent hosting or independent review is claimed.

## Features

- Responsive, keyboard-accessible Next.js dashboard, pipeline Kanban, search, paginated lists, profile details, contact/company many-to-many links, deal collaborators and timeline.
- Pipeline creation/configuration/deletion with fixed Discovery, Qualified, Proposal, Won and Lost stages, configurable probabilities and per-pipeline forecast.
- Versioned CRUD, owner assignment, team-level sharing, five roles, tenant boundaries and audit history.
- CSV import preview/commit, normalized duplicate detection, lead scores and ranking.
- FastAPI intelligence metrics, weighted forecast, closed value, win rate and velocity.
- Delayed stage automation, task scheduling, retry budget, failure recovery, execution history and queue health.
- Local model assistant with scoped activity retrieval, validated structured proposals, feedback, human approval, consent and local email/calendar actions.
- Signed, replay-safe external lead-capture and telephony sandbox webhooks.
- Docker health checks, persistent PostgreSQL and Redis, automated evidence, backup restoration and CI workflow.

## Stack

| Layer | Technology |
| --- | --- |
| Browser | Next.js App Router, React, strict TypeScript, Tailwind CSS, TanStack Query, Zod |
| Business API | Node.js 24, Express 5, Zod, pg |
| Intelligence | Python 3.13, FastAPI, Pydantic, local vector intent model |
| Storage | PostgreSQL 17, Redis 7 |
| Worker | Node, PostgreSQL transactional job queue, SKIP LOCKED |
| Test harness | Node test, Supertest, PGlite, PostgreSQL integration, pytest, HTTPX, Python Playwright |
| Release | Docker Compose, GitHub Actions, GHCR, temporary ngrok HTTPS |

## Architecture

```mermaid
flowchart TD
    U[Browser] --> N[Next.js proxy]
    N --> A[Express business API]
    A --> P[(PostgreSQL)]
    A --> R[(Redis readiness)]
    A --> F[FastAPI intelligence]
    W[Automation worker] --> P
```

The frontend is the sole published port. Next proxies /api/v1 internally. Express owns authentication, scope, input validation, transactions, audit, and persistence. PostgreSQL is authoritative. FastAPI receives only already-scoped analytics inputs, CSV text or recent authorized activity. Redis is a private readiness dependency; the database queue keeps stage transition and job creation atomic. The worker uses row locking and savepoints to ensure task insertion and job checkpoint commit together. No source content can run arbitrary tools.

## Quick start (Windows)

Prerequisites: working Docker Desktop with Linux containers, Python 3.13, Git and free port 3500. A paid API key is not required. Extract the archive into E:\Tayana_Major_Projects. It contains its own ClientSphere directory. Keep .env when upgrading.

```cmd
cd /d E:\Tayana_Major_Projects\ClientSphere
docker info
call start.cmd
```

Start.cmd quietly configures secrets, validates Compose, builds two application images, checks PostgreSQL/Redis, saves a pg_dump archive, applies migrations 002/003, starts six services, and verifies the application. On fresh volumes PostgreSQL runs 001, 002, 003 and seed.sql automatically. On an existing stack do not rerun seed.sql. No previous project is modified.

Open http://127.0.0.1:3500. Generate/show private login passwords with:

```cmd
python scripts\setup.py
```

Organization atlas, ID admin. Passwords derived from your randomly generated APP_KEY. Do not share output, commit .env, or record private passwords. Batch 02 rotated old demo credentials once. Batch 03 keeps the existing secrets. Keep DB_PASSWORD unchanged.

| Account | Access |
| --- | --- |
| atlas/admin | Organization administrator |
| atlas/mira | West team manager |
| atlas/arya, atlas/dev | West sales reps |
| atlas/sam | East team rep |
| atlas/zoe | Marketing |
| atlas/ria | Support; limited contact/company view |
| orbit/admin | Isolated synthetic organization |

## Walkthrough

1. Sign in as admin. View seed forecast and open pipeline. Create a test deal, edit amount/offer, log call and move through stages. Closed Won/Lost are terminal. Select or create a pipeline and adjust probabilities. Empty custom pipelines may be removed.
2. Nila Shah has two company links. Unlink/relink one. As arya, share a deal with dev, verify dev can view it, then revoke and check the next request. Sam is outside the west team. Admin can correct ownership; old cross-team collaborations are removed automatically.
3. Import docs/leads.csv. Preview valid, duplicate and invalid rows, commit valid rows, replay. The email index prevents duplicates by organization and kind. Lead scores for valid CSV rows start at 40 plus BUSINESS_BONUS for business-domain matches (default 30). Zero indicates not scored. This is a heuristic.
4. Expand Follow-ups / Automation. Add a Qualified rule with minimum amount and delay. Move a test deal to Qualified; after worker polling its task appears. Pause/resume rules and retry failed jobs as administrator.
5. Log activity, open Tasks & sales assistant, ask for a follow-up task, draft email or schedule meeting. Review citation, approve or reject, provide feedback and complete a task. Email/calendar approvals require recorded consent and create only a local sandbox action. Cancel the sandbox action to reverse local status.
6. Compare orbit organization to atlas. Use diagnostics to inspect audit and job state. Do not use actual customer data.

## Data model and security

records stores shared identifiers, kind, tenant, ownership, stage, amount, pipeline, metadata and version. Composite keys tie links to contacts/companies, collaborators to deals/representatives, and events/actions/jobs to the parent organization. Unique case-normalized emails prevent duplicate leads/contacts. Pipeline foreign keys guarantee same-organization assignment; default pipeline is required. Migration 003 adds indexes for filtered listings, audit and closed-stage reporting. Row locks and optimistic versions prevent concurrent lost updates. Audit writes occur in the same transaction as record mutations.

Session tokens are keyed hashes at rest, expire after two hours and can be revoked/rotated. UI stores the token in tab session storage. Demo credentials use a local HMAC key. The API validates each request; support email fields and activity are restricted. Parameters are bound, tool outputs validated, request body/rate limits and security headers enforced. Do not expose the demo to real customer data. Production identity, secure cookie policy, OAuth/MFA, separately managed keys and restricted database roles require hardening.

## Analytics and model

Discovery/Qualified/Proposal weights default to 20/50/80 percent. Per-pipeline settings override them; weights must be monotonic. The seed weighted forecast is INR 1,244,000. Open value excludes closed stages. Conversion is wins divided by closed deals, velocity is open value times conversion divided by mean closed-cycle days (minimum one day). A seed record without a close event uses record age. No closed deals means no conversion or velocity. Cards represent the selected pipeline; Kanban column subtotals represent the current 50-row filtered page.

The centroid-v1 local intent model uses hashed 512-dimensional vectors, sales-v1 templates and cosine similarity across overlapping chunks of the 20 latest scoped activities. It filters suspicious requests and redacts simple email and long digit patterns. This is deterministic classification with template output, not a general LLM or production PII detector. In-memory retrieval recomputes from authorized live data; deleted/revoked sources cannot be newly retrieved. Proposals persist with source, actor and record version. Approval rechecks access, consent and version; repeated requests reuse a checkpoint. Provider timeout/retry, feature flags, request counts, latency and estimated input units are recorded. No real external emails or bookings are sent. See docs/batch02.md for workflow and signature contract.

## API guide

API base http://127.0.0.1:3500/api/v1. POST /login with org/id/secret returns session token. Pass Authorization: Bearer token for authenticated routes. GET /records uses type, pipeline, page and search. POST creates records, GET/PATCH/DELETE /records/{id} read/change/remove; PATCH/DELETE require version. /events, /link, /share, /assign, /tasks, /actions, /consent and /suggest support record-level operations. /pipelines manages pipeline configuration. /forecast, /priority, /imports, /operations, /diagnostics and /rules provide the corresponding services. Webhook endpoints require signed timestamp and JSON. Errors carry a request ID when handled by the API. OpenAPI and Postman describe the 36 operations.

- [OpenAPI](docs/openapi.json)
- [Postman collection](docs/postman.json)
- [Batch 02 assistant and workflow guide](docs/batch02.md)
- [Assessment matrix](docs/assessment.md)
- [Incident exercises](docs/incidents.md)
- [Release and operations](docs/release.md)

## Repository structure

```text
ClientSphere/
  app/                 Next.js screens and components
  api/                 Express routes, auth, worker and tests fixture
  intelligence/        FastAPI analytics, CSV, assistant and Python tests
  db/                  ordered versioned migrations and synthetic seed
  tests/               Node success, failure and authorization cases
  scripts/             setup, evidence, restore, browser, HTTPS and API docs
  docs/                API contracts and operations documentation
  evidence/            verified test artifacts
  .github/workflows/   CI and image publication
  compose.yaml        local services and volumes
  start.cmd           Windows consolidated setup
```

## Tests and evidence

```cmd
cd /d E:\Tayana_Major_Projects\ClientSphere
docker compose ps
python scripts\verify.py
type evidence\batch03\summary.txt
```

Verifier runs Node isolated PGlite, actual PostgreSQL tests in a disposable DB, Python tests, Redis and worker health, query plans, isolated archive restore, both tenant sessions, assistant approval/replay and actual job scheduling. The pre-migration archive is restored for rehearsal; live records remain untouched except synthetic fixture/audit entries. Backup archive folder is ignored by Git. For CLI debugging:

```cmd
docker compose logs --tail 80 api intelligence worker
docker compose exec -T api npm test
docker compose exec -T intelligence python -m pytest -q -p no:cacheprovider
python scripts\db_verify.py
python scripts\snapshot.py
python scripts\db_verify.py --restore
```

Workspace evidence in evidence/workspace03 includes 16 Node tests on PGlite, the same 16 on actual PostgreSQL 16.2, 13 Python tests, production/TypeScript build, desktop/mobile Chromium, pipeline settings and AI proposal approval. npm audit and pip-audit reported zero known vulnerabilities at the time of the run. Windows release verification and GitHub integration passed on 19 December 2026. See the verified release evidence above.

## GitHub and CI/CD

Create an empty repository named ClientSphere on GitHub under your account. Run:

```cmd
cd /d E:\Tayana_Major_Projects\ClientSphere
git init -b main
git check-ignore .env
git add .
git diff --cached --stat
git commit -m "Complete ClientSphere CRM automation and AI release candidate"
git remote add origin https://github.com/lakshya85664/ClientSphere.git
git push -u origin main
```

If Git already exists, skip init and an existing origin. Review staged content for secrets. CI builds images, runs verification, Chromium, dependency scans and uploads evidence; main pushes publish immutable image tags to GHCR after checks pass. Enable protected branch / PR review and require integration check where supported. Use CODEOWNERS and have an eligible reviewer review changes, SQL and provider templates. Do not claim a review if none occurred.

README and evidence updates after verification:

```cmd
git switch -c docs/release-evidence
git add README.md docs evidence\batch03
git diff --cached --stat
git commit -m "Document verified ClientSphere release evidence"
git push -u origin docs/release-evidence
```

Open a PR into main, wait for checks and review, then merge. For future edits use a new branch or the existing open branch. Add only sanitized evidence; don't stage credentials or backups.

## Deployment and operations

For the assessment, use an ngrok HTTPS tunnel on 3500. In separate CMD execute ngrok http 3500. Then:

```cmd
cd /d E:\Tayana_Major_Projects\ClientSphere
python scripts\https_check.py https://YOUR-TUNNEL
```

It validates TLS, UI, API health, readiness, denied unauthenticated access, and tenant session via the public origin. The URL is temporary and relies on Docker and the tunnel running. No permanent hosting is claimed. If the quota is exhausted, preserve unrelated tunnels. See docs/release.md for staging, backups, monitoring and rollback. No global Docker prune. Stop/restart only this stack:

```cmd
docker compose stop
docker compose up -d --no-build --wait
```

## Known limitations and submission status

This is a synthetic assessment implementation. Fixed canonical stage transitions with per-pipeline probabilities; lead enrichment is an atomic bounded import with email replay, not an independently durable enrichment worker. Activity history displays the latest 100, relationship picker loads the first 50. The assistant uses a local deterministic intent model and transient vectors; live LLM, provider delivery, permanent deployment, independent review, and external alerting remain unverified. No production-readiness claim. Review docs/assessment.md for all 15 assessment areas and AI implementation boundaries.
