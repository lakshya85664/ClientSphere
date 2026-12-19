# ClientSphere | Batch 02

This archive is a complete source overlay for the existing ClientSphere directory. Close old tabs and allow existing edits to finish. Keep .env and volumes. Extract over Batch 01 and run start.cmd. The script builds only the two application images. It validates a pg_dump archive catalog before applying db/002.sql in a transaction. Never reapply seed.sql. No old CRM records are deleted. Verification creates and removes one temporary deal, leaving an audit trail. On a fresh installation the SQL initialization directory is used automatically.

Batch 01 demo credentials appeared in a diagnostic log. The first setup with no HOOK_KEY generates a new application key and signing secret while retaining DB_PASSWORD. Session hashes are now keyed, invalidating old bearer tokens after redeployment. The command python scripts\\setup.py displays private credentials. Do not include it in shared logs. Backups contain private data. The snapshot checks the archive catalog only. Restore validation remains a separate release check.

## Walkthrough

* Sign in as atlas / admin. Expand Follow-ups. Add a rule for Qualified, minimum 0, delay 0, with a short task title. Create a new deal and move it to Qualified. Within about 12 seconds the task should appear. Refresh if necessary. Pausing a rule prevents new jobs and skips waiting ones when processed.
* Open the deal and expand Tasks & sales assistant. Manual tasks take a local due date. Log a note or call first if no stage event exists. Request a follow up task, draft email or schedule meeting. Inspect the source text, approve or reject and optionally leave feedback. Approval opens a task or records a simulated integration action. For email and calendar first record synthetic consent as owner or administrator. Cancel reverses the local status. Nothing leaves the sandbox.
* A PostgreSQL trigger schedules one job per deal version and rule. The worker locks due jobs with SKIP LOCKED. A savepoint lets failed inserts roll back while retaining attempt counts. Retries wait ten seconds. After three failed attempts an admin may retry. Jobs only create tasks and cannot retrigger stage changes. Redis remains a connectivity dependency, while PostgreSQL owns the queue to keep scheduling atomic.
* To rerun grouped checks use python scripts\\verify.py with default flags. For partial failures inspect evidence/batch02 and docker compose logs --tail 60 worker api intelligence. Do not post credentials or full Docker configuration.

## Assistant contract

The local centroid-v1 classifier uses sales-v1, a fixed vocabulary and deterministic 512-dimensional hashed word vectors. This is a small intent model with template outputs. It does not perform open-ended generation. Only the latest 20 authorized activity entries on the selected record are considered. Entries are redacted for email addresses and long numbers, split into overlapping 180-character chunks, and ranked by cosine similarity in memory. Recomputing at request time avoids stale persistent vectors. A zero similarity tie favors the latest safe activity. The citation identifies context, not a factual guarantee. Review it manually. Ambiguous requests and suspicious instructions can still evade simple filtering. Only allowlisted commands can execute.

The API checks access again before applying a proposal. Pending actions are persisted in PostgreSQL. Consent, version and actor checks precede sandbox execution. An identical request for a record version, reference, actor and tool reuses the action. Audit entries and model_runs store outcome, approximate input units, latency and citation count. The API caps suggestions at 15 per actor per minute, with two attempts limited to 2.3 seconds each. Provider concurrency is four. There is no paid token spend. Set AI_ENABLED=false in .env and run docker compose up -d --no-deps api to disable suggestions and approvals. MODEL_PROVIDER=offline with docker compose up -d --no-deps intelligence simulates provider failure. Reset both defaults before the verification suite.

## Integration endpoints

POST /api/v1/hooks/capture accepts synthetic id (UUID), name and email. POST /api/v1/hooks/call accepts id (UUID), parent (record UUID) and body. These fixtures are bound to atlas only. Use x-time as epoch seconds within five minutes and x-signature as hex HMAC-SHA256 with HOOK_KEY over timestamp + "." + endpoint suffix (capture or call) + "." + JSON.stringify(body). Event IDs are shared across both endpoints. Sandbox capture assigns arya. Do not connect real providers.

## Evidence boundary

evidence/workspace02 includes Node API tests using PGlite, the same cases using a disposable PostgreSQL 16.2 pool instead of PGlite, Python tests, Next build and a Chromium walkthrough. The PostgreSQL fixture substituted a local pool with Redis checks omitted. The Docker worker process, Windows setup, database backup, GitHub CI and public HTTPS need separate verification. Remaining assessment work includes configurable pipeline management, richer update and reporting paths, further AI evaluation, release security and incident exercises, API documentation, hosting and release artifacts.
