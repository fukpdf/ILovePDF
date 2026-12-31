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

Then uncomment `routes` in wrangler.toml and deploy again. Check first that the
existing site does not already use /api/admin/* or /api/public/*.

## Public site (already connected)
announce.js, controls.js and /report are in public/; they do nothing until /api/public/* exists.
Then publish the announcement again from the panel (it starts off).

## Optional: Cloudflare Access in front of /admin
Zero Trust > Access > Applications > Self-hosted, path `admin` and `api/admin`,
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

## Phase 1 setup (not yet deployed)
1. `npm install`, create the D1 database, put its id in `wrangler.toml`, then `npm run db`.
2. Secrets (`npx wrangler secret put NAME`):
   - `SESSION_SECRET`: 48+ random characters.
   - `KEK_1`: 32 random bytes, base64url (`openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`). Keep an offline copy; without it authenticator keys cannot be read.
   - `BOOTSTRAP_TOKEN`: 24+ random characters. Delete it after creating the first Super Admin.
3. Deploy to a staging hostname first. Password hashing (scrypt) needs more CPU than the Workers free plan allows, so plan for Workers Paid and verify there.
4. Open `/admin`, create the Super Admin, scan the QR code, save the recovery codes.

Lost access: recovery code, or another Super Admin uses "Reset 2-step" / "Reset password". Last resort, the Cloudflare account owner removes that row from `admin_mfa` with `wrangler d1 execute` and re-enrols at once.
