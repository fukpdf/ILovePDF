# Roadmap
Each phase ends with a completion report and needs owner approval.
| Phase | Objective | Depends | Reuse | New | Done when |
|---|---|---|---|---|---|
|0.5|Fix urgent risks (private report)|-|existing|-|risks closed|
|1|Accounts, MFA, roles, layout|0.5|`admin/src/worker.js`, `page.js`|auth, rbac modules, migrations|A1-A3, S1-S2|
|2|Security Center, sessions, audit, approvals|1|audit table|sessions, approvals|A3, approval tests|
|3|Dashboard, global settings|2|overview|widgets|data has sources|
|4|CMS|3|pages table, rewrite|revisions, editor|F1|
|5|PDF tools|3|registry|overrides|F2|
|6|AI providers, keys, models|2|-|gateway, vault|E1, S4|
|7|Prompts, features, assistant|6|-|assistant|approval enforced|
|8|SEO|4|`utils/seo.js`|redirects, 404|audit passes|
|9|Analytics|5|stats|reports|metrics labelled|
|10|Users, support|2|inbox|support views|S2|
|11|Infra, backup, automation|2|backup view|jobs|O1|
|12|Monetisation|9|ad settings|billing|policy check|
|13|Integration, security audit|all|-|-|all of doc 21|
Per-phase checklist, security checklist (S1-S4 plus new data) and test plan are written at the start of that phase.
