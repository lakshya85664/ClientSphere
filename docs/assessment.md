# Assessment tracking

Each row is provisional until verified. Batch 02 targets remaining product and AI features. Batch 03 targets release gates and submission.

| Area | Batch 01 | Remaining examples |
|---|---|---|
| 01 – CRM frontend | CRM screens and wizard | Copilot panel, citations and feedback |
| 02 – CRM backend APIs | Record API and timeline | Task and pipeline CRUD, versioned AI endpoint |
| 03 – CRM relational model | Typed relationship constraints | Chunk index, embeddings and deletion sync |
| 04 – CRM access control | Team and tenant checks | Tool permissions, approval and injection tests |
| 05 – Python lead processing | CSV normalization and scoring | Resumable enrichment and score explanations |
| 06 – FastAPI sales intelligence | Forecast and velocity | Priority analytics, safe provider fallback |
| 07 – Workflow automation engine | Pending | Rule engine, checkpoints, retries and worker |
| 08 – CRM external integrations | Pending | Consent, capture, sandbox tools and signed events |
| 09 – Docker CRM stack | Five-service Compose definition | Live checks, worker, AI flags |
| 10 – Git collaboration | Git instructions | Protected branches, owners and real PR review |
| 11 – CRM CI/CD | Quality workflow definition | Scans, evaluations, publish and rollback |
| 12 – CRM test strategy | Node, Python and browser checks | Live race tests, evaluation set and failure drills |
| 13 – CRM API documentation | Initial API guide | OpenAPI, Postman, AI workflow and retention |
| 14 – CRM production deployment | Local entry point | Hosting, HTTPS, backup restore, metrics and alerts |
| 15 – CRM incident simulation | Pending | CRM and AI incident drills, RCA and regression evidence |

## Batch 02 update

The preceding table preserves the baseline. See batch02.md for the current evidence and limitations. This batch adds task and automation controls, permissions, runtime retrieval, deterministic local inference, agent approvals and feedback, signed sandbox integrations, a worker, queue history, scoped metrics, database backup and additional tests. Release and external evidence remain pending.

## Release implementation status

| Area | Evidence or implementation | Qualification |
|---|---|---|
| 01 frontend | Interactive pipeline, profiles, wizard, tasks and assistant | Chromium verified |
| 02 backend | Versioned record CRUD, pipelines, activities, tasks, rules and assignment | Tasks complete/cancel rather than hard delete |
| 03 data | Composite relations, constraints, indexes and audit | On-demand vectors from current records, no persistent vector store |
| 04 authorization | Tenant/role/owner/team checks and revocation | Demo identities only |
| 05 lead processing | Atomic CSV processing, normalization, retry by email, scoring | No independently durable enrichment job |
| 06 intelligence | Forecast, pipeline-specific weights and priority | Synthetic heuristics |
| 07 workflow | Delayed job, condition, retries, history and recovery | Fixed stage trigger/task action |
| 08 integration | Signed capture and call; email/calendar consent and local sandbox | External provider delivery unverified |
| 09 Docker | Six services, health and volumes | Batch 02 verified; Batch 03 pending locally |
| 10 Git | CODEOWNERS and PR instructions | Independent review/branch evidence pending |
| 11 CI/CD | Quality gate, scans, publishing and rollback | Actual workflow run pending |
| 12 tests | Node, Python, live PostgreSQL fixture, Chromium, evaluation | Workspace checked |
| 13 docs | OpenAPI, Postman, architecture and workflows | Response descriptions at status/operation level |
| 14 deployment | Private DB/cache, HTTPS script and isolated backup restore | Temporary tunnel pending; managed hosting and alerting unverified |
| 15 incidents | Fault/regression cases, incident guide and query-plan capture | Controlled drills only |

AI includes local deterministic intent model, versioned prompt, hashed vector retrieval, bounded tools, checkpoints, approval, feedback, usage metrics, provider flag and tests. External LLM, production hosting and external delivery are not claimed. See release.md, incidents.md and batch02.md.
