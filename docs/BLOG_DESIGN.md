# Blog design (approved by owner, 30 Dec 2026)

Reference page: public/blog/merge-pdf-guide.html. Every other blog gets the same design with its own tool.

Parts: tool logo (large) in a tinted header; author "Muhammad Safdar"; reading time; homepage seal badges
(Private, No sign-up, Free; AES-256 on protect); real screenshots (rules below); section labels
(Step by step, Benefits, Real use, Pro tips, Help); numbered step cards, green benefit boxes, tip cards, FAQ,
dark CTA box, author card; related tools use the download page component (logo, name, arrow), no descriptions.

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

Rollout: only merge-pdf has the new screenshot layout; apply to the others after the owner says so.

Open: blogs without the design; missing screenshots (redact, translate, workflow); humanize the text,
5-6 guides at a time, each in its own voice; move the table of contents to the top (suggested, not yet approved);
phone-sized screenshots (suggested, not yet approved).
