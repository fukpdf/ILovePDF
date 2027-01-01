# Known limitations

Phase 3 is not fully accepted: nothing is deployed, and the items below are open.

- Not applied to the website: social image, language, timezone, country, currency, website description. Social tags and canonical/robots need server-side rendering; crawlers do not run the page script.
- Not built: theme (light/dark) default, category creation, storage usage, service health.
- Drag to reorder works with a mouse; on phones type the position.
- Settings are applied by script, so visitors may briefly see the original.
- The site design hides the header menu on narrow phones, including a custom one.
- `/contact`, `/cookies`, `/help` are unlisted and noindex. To show them, publish text, link them in the footer editor, and remove the noindex tag in the file if they should appear in search.
- Custom pages live at `/page?p=name`. "Preview on website" works only where the admin panel and website share one address (not on staging).
