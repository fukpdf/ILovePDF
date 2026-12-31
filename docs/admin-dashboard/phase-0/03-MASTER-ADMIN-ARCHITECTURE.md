# Master Admin Architecture (Recommendation)
One admin Worker (extend `admin/`), separate from the public edge Worker. Retire the other two admin surfaces after parity.
```mermaid
flowchart LR
 O[Owner browser] --> AC[Cloudflare Access] --> W[Admin Worker]
 W --> D1[(D1)]
 W --> R2[(R2 media and backups)]
 W --> Q[Queues]
 W --> S[[Worker Secrets: master key]]
 W --> AI[AI providers]
 V[Visitor] --> E[Public edge Worker] --> F[Firebase Hosting]
 E -->|published config, cached| D1
```
Principles: server-side authorisation on every route; public, private and secret data separated; public site keeps working if admin is down; static-first, no new framework unless the UI outgrows plain JS.
