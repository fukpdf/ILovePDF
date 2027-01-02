# ILovePDF Admin (phase 1 + 2)

Cloudflare Worker + D1. Views: Overview, Content, Ads, Backup, Announcement, Tools, Inbox, Audit.
Re-run `npm run db` after upgrading (adds the stats and pages tables).

## Deploy (run inside admin/)
    npm install
    npx wrangler login
    npx wrangler d1 create ilovepdf-admin        # copy database_id into wrangler.toml
    npm run db
    node -e "const a='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';console.log([...require('crypto').randomBytes(32)].map(b=>a[b%32]).join(''))"
    npx wrangler secret put SESSION_SECRET        # 40+ random characters
    npm run deploy

Then uncomment `routes` in wrangler.toml and deploy again. The dashboard API is under /admin/api/*.
Check first that the existing site does not already use /api/public/*.

## Public site (already connected)
announce.js, controls.js and /report are in public/; they do nothing until /api/public/* exists.
Then publish the announcement again from the panel (it starts off).

## Optional: Cloudflare Access in front of /admin
Zero Trust > Access > Applications > Self-hosted, path `admin`,
policy: allow your email, login method One-time PIN. The free plan may ask for a card.
The password + authenticator login stays on either way.

## Limits
- Tool switches act in the visitor's browser. They are for maintenance, not security.
- Changes reach visitors in about a minute.
- No public report form yet: POST /api/public/feedback {kind, tool, message, contact}.
- The audit log cannot be edited from the app; the Cloudflare account owner still can.
- Backup: npx wrangler d1 export ilovepdf-admin --remote --output=backup.sql
- Restore into an empty database: npx wrangler d1 execute ilovepdf-admin --remote --file=backup.sql

## Local test
`npx wrangler d1 execute ilovepdf-admin --local --file=schema.sql` and `npm run dev`.

## Public report page (optional, not linked from the site)
Copy public-site/report.html to public/ and public-site/report.js to public/shell/.

## SEO and guide text (optional, higher risk: the Worker sits in front of every page)
Set SEO_REWRITE = "1" under [vars] and add the route `ilovepdf.cyou/*`. Test on a
staging hostname first; how it reaches your origin depends on how the site is hosted.
For cache purge set SITE_URL, CF_ZONE_ID (vars) and CF_PURGE_TOKEN (secret, permission
Zone > Cache Purge only).

## Ads
Off by default. Slots are added by controls.js. A sidebar needs an element with
data-ad-sidebar; the current site has none. Check AdSense placement policy, and add a
consent banner where the law requires one.

## Security checklist for the live site
- Turn on 2FA for Cloudflare and GitHub; make the repository private.
- Revoke any token that was ever pasted into a chat.
- Add a Cloudflare WAF rate-limiting rule for /api/*.
- Mention the anonymous page and tool counters in the privacy policy.

## Not built
Other ad networks (arbitrary ad scripts would be an injection risk), per-page ad rules
beyond "homepage only", editing tool-specific FAQs inside the generator.

## Phase 1 setup (not yet deployed): staging first
Run inside `admin/`. Staging uses its own database and a workers.dev address.

1. `npm install`, `npx wrangler login`
2. `npx wrangler d1 create ilovepdf-admin-staging`, put the id under `[env.staging]` in `wrangler.toml`, then `npm run db:staging`
3. `npx wrangler secret put NAME --env staging` for:
   - `SESSION_SECRET`: 48+ random characters.
   - `KEK_1`: `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`. Keep an offline copy.
   - `BOOTSTRAP_TOKEN`: 24+ random characters. Delete it after creating the first Super Admin.
4. `npx wrangler deploy --env staging`. Runs on the Free plan; confirm sign-in works there.
5. Open `/admin`, create the Super Admin, save the recovery codes, then add a passkey.

Production uses the same steps without `--env staging`, and needs the owner's approval. Passkeys belong to one
hostname, so ones added on staging do not work on production.

### Email alerts (optional)
Verify a sending domain at Resend, then set the secret `RESEND_API_KEY` and `MAIL_FROM` (for example
`security@your-domain`). Without both, alerts are off and the Security Center says so.

### Tests
`npm test` (unit), `npm run test:e2e` (API on a local Worker), `npm run test:ui` (real browser; set
`CHROMIUM_PATH` or run `npx playwright-core install chromium`). Ports 8890-8895 must be free.

Lost access: recovery code, or another Super Admin uses "Reset 2-step" / "Reset password". Last resort: the Cloudflare account owner.

## Lost access and emergencies
1. Lost phone: sign in with a recovery code or a passkey, then use "Move to a new phone".
2. No codes or passkey: another Super Admin uses "Reset 2-step" (needs a second approval if two-person approval is on).
3. No Super Admin can sign in: the Cloudflare account owner repairs the D1 database. There is no master password or bypass account.

After any recovery, review Trusted devices, Active sessions and Activity Logs.

## Staging with one button (no computer needed)
GitHub repo > Settings > Secrets and variables > Actions, add: `CLOUDFLARE_API_TOKEN` (permissions: Workers Scripts edit, D1 edit),
`CLOUDFLARE_ACCOUNT_ID`, `STAGING_SESSION_SECRET` (48+ random characters), `STAGING_KEK_1` (exactly 43 characters from A-Z a-z 0-9 - _ , random),
`STAGING_BOOTSTRAP_TOKEN` (24+ random characters). Then Actions > "Admin staging deploy" > Run workflow. The address is printed in the deploy step;
open it with `/admin`. Staging serves only the admin panel and its API, not the public website.

## Cloudflare Access sign-in (staging)
When `ACCESS_TEAM` and `ACCESS_AUD` are set, the built-in login, 2-step and passkeys are off and the Worker
verifies the Access token on every API call. An administrator needs both: a row in Users & Permissions (role)
and their email in the Access policy. Sensitive changes need an Access sign-in from the last 10 minutes.
