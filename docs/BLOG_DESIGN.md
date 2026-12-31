# Blog design (approved by owner, 30 Dec 2026)

Reference page: public/blog/merge-pdf-guide.html. Every other blog gets the same design with its own tool.

Parts: tool logo (large) in a tinted header; author "Muhammad Safdar"; reading time; homepage seal badges
(Private, No sign-up, Free; AES-256 on protect); real screenshots (rules below); section labels
(Step by step, Benefits, Real use, Pro tips, Help); numbered step cards, green benefit boxes, tip cards, FAQ,
dark CTA box, author card; related tools use the download page component (logo, name, arrow), no descriptions.

## Heading plate (owner approved, 31 Dec 2026), on every blog

- Edge to edge, starts directly under the site header (breadcrumb sits on it), deep curved bottom.
- Cloudflare orange gradient (#f38020 to #faae40), dark text, white badge cards.
- Document tool logo cards on both sides (`deco()`): 8 on large screens, 4 on phones, 2 at 320px; never over text.
- Big logo: the article's tool; site logo for articles without one tool (best-pdf-tools, support-the-project).

## New blog

Name it `public/blog/<tool page>-guide.html`, use `<header class="blog-article-header">` and an
`<h2 id="how-to">` list whose steps start with `<strong>`, then run
`python3 scripts/blog-design.py <tool page>`. Do not run the old scripts/generate-blog*.js: they overwrite the design.

No made-up screenshots: translate has no download shot (outside service), currency has no result shot
(rates need the network).

## Screenshots (owner's rule, 30 Dec 2026)

- Each screenshot sits inside the how-to step it explains, never grouped at the top of the article.
- Every screenshot shows where to click: white mouse arrow with click marks on the real button (drawn by
  `pointer()` in the script). The pointer must not hide the button label.
- Upload: pointer on the file button. Preview: pointer on the main action button. Download: pointer on Download.
- If the preview has reorder arrows (merge): the reorder step points at an arrow, and the Click/Process step
  gets its own shot (`<slug>-go.webp`) pointing at the main button.
- Captions say what to click. No "Step 1/2/3" in captions (it clashes with the list numbers).
- Check every captured image by eye: the pointer must match the text of its step.

Code: scripts/blog-design.py (captures screenshots, adds the parts, safe to re-run; --html-only skips capture;
`python3 scripts/blog-design.py merge-pdf` does only that guide)
and the guide rules in public/shell/content.css. Then: node scripts/assemble-homepage-index.js, npm test.
It only handles blog/<tool-slug>-guide.html that has a matching public/<tool-slug>.html.


Open: blogs without the design; missing screenshots (redact, translate, workflow); humanize the text,
5-6 guides at a time, each in its own voice; move the table of contents to the top (suggested, not yet approved);
phone-sized screenshots (suggested, not yet approved).

## Non-tool pages (31 Dec 2026)

Home, about, blog list, privacy, terms, disclaimer, report and download/* carry the same plate, with no
screenshots: `scripts/page-design.cjs` + `public/shell/plate.css`. It runs at the end of
`scripts/assemble-homepage-index.js`; add a new page to `PAGES` in the script. Tool pages never get it.
Short pages (privacy, terms, disclaimer, report) use the low `plate-compact`; the homepage search sits inside its plate.

## Next: legacy cleanup (not done yet)
`public/tool.html` (old tool template) loads 386 old js/css files, about 5.7 MB. No tool page uses it, but
server.js, firebase.json, deploy workflows and CI scripts still name it. Remove them together, on their own
branch step, and run npm test, the e2e tests and a 404 crawl of every page afterwards.
