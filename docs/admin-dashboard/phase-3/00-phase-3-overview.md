# Phase 3 (part 1). Not deployed; verified locally only.

## Audit
Already present: pages/SEO text drafts, announcement, ads, tool switches, inbox, backup, public config endpoint. The website loads `public/shell/controls.js`, which now also applies website settings.

## Done
- Settings registry (`admin/src/site.js`) with validation, public delivery, version history and restore, audit entries.
- Website Settings screen: Simple and Advanced modes, a few real summary figures.
- Live on the website: notice bar, notice link, favicon, maintenance screen (turning it on or off needs fresh verification). All empty/off by default.
- Maintenance is a screen shown by page script. It does not block the server or files, and needs JavaScript. The admin panel is unaffected.

## Saved only (not yet shown on the website)
Name, tagline, description, emails, colour, logo, default SEO title and description.

## Not done
Configurable dashboard widgets, header/navigation, footer, homepage editor, legal pages editor, extra tool settings (labels, order, categories), setting search, maintenance schedule and preview, two-person approval for settings, the other Phase 3 documents.

## Database
New table `admin_site_versions`; re-run the schema command.

## Rollback
Restore an earlier version in the screen, or revert the merge commit.

## Tests
`npm test`, `npm run test:e2e` (includes `site.test.mjs`, which runs the real site script on a stand-in page, not on the real website pages), `npm run test:ui`.
