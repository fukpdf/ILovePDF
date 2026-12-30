# Blog design (approved by owner, 30 Dec 2026)

Reference page: public/blog/merge-pdf-guide.html. Every other blog gets the same design with its own tool.

Parts: tool logo (large) in a tinted header; author "Muhammad Safdar"; reading time; homepage seal badges
(Private, No sign-up, Free; AES-256 on protect); real screenshots Upload, Preview, Download; section labels
(Step by step, Benefits, Real use, Pro tips, Help); numbered step cards, green benefit boxes, tip cards, FAQ,
dark CTA box, author card; related tools use the download page component (logo, name, arrow), no descriptions.

Code: scripts/blog-design.py (captures screenshots, adds the parts, safe to re-run; --html-only skips capture)
and the guide rules in public/shell/content.css. Then: node scripts/assemble-homepage-index.js, npm test.
It only handles blog/<tool-slug>-guide.html that has a matching public/<tool-slug>.html.

Open: blogs without the design; missing screenshots (redact, translate, workflow); humanize the text,
5-6 guides at a time, each in its own voice; move the table of contents to the top (suggested, not yet approved);
phone-sized screenshots (suggested, not yet approved).
