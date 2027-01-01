# Cloudflare Free plan rules
Everything here must run without a paid plan. Checked against Cloudflare docs in January 2027; verify on staging.

| Limit (Free) | How the panel stays inside it |
|---|---|
| 10 ms CPU per Worker request | Password hashing and audit verification run in a SQLite Durable Object |
| 50 D1 queries per request | Audit sealing in batches of 20; restore limited to 30 pages |
| 100,000 Worker requests a day, shared by the whole account | Each website page view can use one or two (settings, tool statistics) |
| D1 100,000 rows written a day | Tool statistics write on each view |
| 5 cron triggers | One is used |
| Email | Optional; Resend has a free tier |

Do not add a feature that needs Workers Paid, R2 overage or a paid third-party service.
