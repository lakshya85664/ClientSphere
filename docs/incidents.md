# Incident and regression exercises

All exercises use disposable synthetic fixtures. No actual customer incident is claimed.

| Incident | Diagnosis | Remediation and evidence |
|---|---|---|
| Duplicate import | Repeat normalized email and replay CSV. Inspect unique key and status. | Atomic insert and conflict handling; CSV, duplicate-contact and browser tests. |
| Wrong assignment | Rep attempts reassignment; manager requests another team's owner. | Admin corrects owner with version and removes invalid collaborators. Release test proves revocation. |
| Failed automation | Inject three failures in processOne(tx,true); inspect attempts and reason. | Savepoint, 10-second retries, terminal failure and admin recovery. Test verifies one task after replay. |
| Inaccurate forecast | Compare seed INR 1,244,000 and separate pipeline with custom weights. | Scope by pipeline and validate weights. Python and Node regression checks. |
| Slow reporting | Capture EXPLAIN ANALYZE for pipeline listing and audit lookup. | Migration adds relevant indexes. No speedup claim without before/after measurement. |
| AI provider outage | Simulate network failure and MODEL_PROVIDER=offline. | Bounded retry and unavailable outcome; manual tasks remain accessible. |
| Unsafe proposal | Try injection, another tenant, revoked collaborator, or approval without consent. | Classified refusal, scoped retrieval, allowlisted tools and current permissions. Tests deny unauthorized writes. |

Response procedure: preserve request ID, service logs, timestamp and affected synthetic IDs. Disable unsafe AI by setting AI_ENABLED=false and recreating only api. Pause failed rules in Operations. Reproduce in a disposable database, correct and verify recovery, keep backup, document root cause and impact. Do not expose private logs or credentials. Roll back image with the release guide. Alert thresholds and recovery time must be measured in the actual environment.

Evaluation: all cases in intelligence/test_copilot.py and tests/extensions.mjs must pass. Review relevance, source grounding, privacy and approval behavior individually; all privacy/authorization cases must pass. No human evaluation score is claimed.
