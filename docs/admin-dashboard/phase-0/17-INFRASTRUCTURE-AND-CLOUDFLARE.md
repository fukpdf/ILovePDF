# Infrastructure
In repo: Workers, KV, R2, Queues (edge Worker); D1 (admin, not configured); Firebase Hosting/Auth; GitHub Actions; Hugging Face Space. Live state of each: **unverified** (no Cloudflare/Firebase access).
Use: D1 data, R2 media and backups, Queues for alerts, Access in front of admin, WAF, Turnstile. Pages: not needed now.
Dashboard shows health, errors, storage, deploy history, backups, maintenance mode through read-only, least-privilege tokens.
**Route conflict:** the edge Worker answers `/api/admin/*`, the same path the admin Worker's commented routes use. Decide before deploy (e.g. `admin.ilovepdf.cyou`).
