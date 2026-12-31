# PDF Tools Management
Source of truth today: `config/tool-registry.json` (41 IDs) and `public/js/tools-config.js`; `admin/src/tools.js` is a third list. **Recommendation:** generate all from one registry; store only overrides in D1 (`tool_overrides`: visible, enabled, name, description, icon, category, order, limits, formats, timeout, seo, maintenance note).
Honest limit: most tools run in the visitor's browser, so disable switches and file limits there are UX controls, not security. Only server or queue tools can be enforced.
A new tool needs code (engine + registry entry); the dashboard can then configure it. Usage and error counts: anonymous events only, never file names or contents.
