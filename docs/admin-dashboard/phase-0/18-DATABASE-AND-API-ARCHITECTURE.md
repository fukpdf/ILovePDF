# Database and API
Existing D1 tables: settings, feedback, audit, hits, stats, pages. SQLite (Express): users, pending signups and `adm_*` tables.
```mermaid
erDiagram
 ADMIN }o--o{ ROLE : has
 ROLE }o--o{ PERMISSION : grants
 ADMIN ||--o{ SESSION : opens
 ADMIN ||--o{ MFA_METHOD : enrols
 ADMIN ||--o{ RECOVERY_CODE : holds
 ADMIN ||--o{ AUDIT_LOG : causes
 ADMIN ||--o{ APPROVAL : requests
 ADMIN ||--o{ SECURITY_EVENT : triggers
 PROVIDER ||--o{ MODEL : offers
 PROVIDER ||--o{ SECRET : uses
 PROMPT ||--o{ PROMPT_VERSION : versions
 AI_FEATURE }o--|| MODEL : defaults
 MODEL ||--o{ AI_USAGE : records
 TOOL ||--o| TOOL_OVERRIDE : configured
 PAGE ||--o{ REVISION : history
```
Also: settings, integrations, notifications. Classes: **public** (published content), **private** (admins, logs), **secret** (encrypted).
API `/api/v1/admin/*`: authenticate, authorise, validate, rate limit, parameterised queries, safe errors, request id, audit every write. The AI assistant calls this same API with the signed-in user's permissions; it shows a proposed change, waits for approval when sensitive, and reports the real result.
