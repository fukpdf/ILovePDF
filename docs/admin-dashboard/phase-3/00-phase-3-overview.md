# Phase 3 (parts 1 to 6). Not deployed; verified locally only.

## Audit
Already present: pages/SEO text drafts, announcement, ads, tool switches, inbox, backup, public config endpoint. The website loads `public/shell/controls.js`, which now also applies website settings.

## Done
- Settings registry (`admin/src/site.js`) with validation, public delivery, version history and restore, audit entries.
- Website Settings screen: Simple and Advanced modes, a few real summary figures.
- Live on the website: notice bar, notice link, favicon, maintenance screen (turning it on or off needs fresh verification). All empty/off by default.
- Also live: homepage heading and text, one extra header link, footer copyright line and social links. Empty keeps the website as it is. These are applied by page script, so search engines and no-script visitors may see the original text.
- Tool Names & Order: homepage card name, description, position and hide. Presentation only; tool pages keep working.
- Search on Website Settings and the tool screen.
- Legal Pages (about, privacy, terms, disclaimer): draft, preview, publish, load earlier version, use original. Safe text format only. Publishing replaces the whole page body by script, so search engines and no-script visitors may still see the original; for a binding legal change also update the HTML file.
- Dashboard widgets: show, hide, move up and restore default, saved per administrator.
- Header menu and four footer columns can be replaced (one "Label | address" per line). Homepage category tabs and text section can be hidden, and the text section moved above the tools.
- Maintenance schedule (start and end) and preview. The schedule uses the visitor's clock and applies on page load.
- Maintenance is a screen shown by page script. It does not block the server or files, and needs JavaScript. The admin panel is unaffected.

## Saved only (not yet shown on the website)
Name, tagline, description, emails, colour, logo, default SEO title and description.

## Not done
drag-and-drop editing, free ordering of homepage sections, tool categories and featured flag, two-person approval for settings, the other Phase 3 documents.

## Database
New table `admin_site_versions`; re-run the schema command.

## Rollback
Restore an earlier version in the screen, or revert the merge commit.

## Tests
`npm test`, `npm run test:e2e` (includes `site.test.mjs`, which checks the real homepage and Merge page files served in front of a local Worker), `npm run test:ui`.
