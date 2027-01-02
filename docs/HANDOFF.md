# Project handoff (28 Dec 2026): code work closed, not deployed

## START HERE (30 Dec 2026, latest)

Blog design approved and merged: read docs/BLOG_DESIGN.md before touching blogs.

Phase 3 started: false claims (server upload, deletion in minutes, 100 MB account, rate limit, button names) fixed in 37 guides.
Not done: full line-by-line guide review, how-to/FAQ on tool pages, new articles, About/Contact/Security pages.
"Why choose" card text does not show at 360/768 px on the merge guide (not fixed).

Phase 2 (part 1) done, not deployed: `scripts/seo.cjs` (runs at the end of the build) sets tool titles, descriptions,
og/Twitter tags, homepage JSON-LD, `public/sitemap.xml` (89 URLs) and `scripts/lastmod.json`. One H1 per page
(extra headings are `h2.h1`; CSS covers both). Tool steps pixel-identical before/after at 360/430/768/1366/1920
(Chromium); calculator article heading changed tag only. `public/og-image.png` is new, owner to approve.
Left in Phase 2: related links (visible change, needs permission), speed and accessibility audits; 36 blog titles
over 60 characters; "2024" in best-pdf-tools title; blog index says 35 tools.

Live: https://ilovepdf.cyou (build is older than main: About "See all tools" still points to /#tools-root).
Plan and checklist: docs/ROADMAP.md (16 done, 22 open).

Done today, in `main`, not deployed: bookmarks kept in merge/split/reorder (test: tests/e2e/bookmarks.py);
About link and 5 dead sitemap URLs fixed. run.py 79 pass, npm test 131 pass, 41 cards click-tested (Chromium).

Waiting on owner: name decision, ratings/About text, announcement popup, deploy log.
Also still open from the engine work: PDF to Word fidelity (owner's file not received), then Office to PDF.

Rules (current): work on `ui-home-v2`, merge to `main` with `[skip ci]`; deploy and force push only with permission;
no design changes without permission; ask before shortening the opening animation; test every screen size and show
screenshots; no Replit Agent; never write a token into the repo; reply in short Roman Urdu.

## Engine work, 29 Dec 2026 (PDF to Word/Excel are in `main`; newer work on `ui-home-v2`; not deployed)

### Next chat: start here (30 Dec 2026)

Roadmap: `docs/ENGINES.md`; progress: `docs/CHECKLIST.md` (update both after every engine).
Engine 1 (30 Dec): PDF to Word Urdu/Arabic fixed (`/ActualText`, bidi order, ligatures, RTL tables); broken or Nastaliq RTL pages stay pictures. tracemonkey now 14 -> 14 pages, Figure 11 kept as a picture. e2e 82 pass. Details and open items: `docs/engines/pdf-to-word.md`. Not PRODUCTION READY. Waiting for the owner's NEXT before engine 2.
Engine 2 (31 Dec): Word to PDF replaced (html2pdf picture PDF -> own layout + HarfBuzz, real text, Urdu/Arabic/Nastaliq). e2e 84 pass. `docs/engines/word-to-pdf.md`. Not PRODUCTION READY. Waiting for the owner's NEXT before engine 3 (Excel/PowerPoint to PDF per `CHECKLIST.md`).

Engine 7 (2 Jan 2027): PDF to PowerPoint replaced (`shell/pdf2pptx.js`). Also fixed in PDF to Word: Urdu from our own X-to-PDF output came back reversed (`flipped()` in pdf2word-text.js). `ui-home-v2` only. Next after owner's NEXT: 8 (PDF to JPG).

Engine 4 (2 Jan 2027): PowerPoint to PDF replaced (`shell/pptx2pdf*.js`, reuses the Word writer and Excel charts). `docs/engines/powerpoint-to-pdf.md`. `ui-home-v2` only, not deployed, not PRODUCTION READY. Waiting for NEXT before engine 5.

Engine 3 (1 Jan 2027): Excel to PDF replaced (`shell/excel2pdf*.js`, reuses the Word to PDF writer). e2e and `npm test` pass. `docs/engines/excel-to-pdf.md`. On `ui-home-v2` only, not merged or deployed. Not PRODUCTION READY. Waiting for the owner's NEXT before engine 4 (PowerPoint to PDF).

Done and merged to `main` (not deployed): PDF to Word, PDF to Excel, OCR PDF.

Open, in this order:
1. PDF to Word fidelity: the owner saw a difference between his original PDF and the Word file. His file has not been received yet; ask for it. Known gap: the 14-page two-column paper (mozilla/pdf.js `tracemonkey.pdf`) renders as 20 pages in LibreOffice (18 before the font/table pass).
2. Next engine: Office to PDF (Word, Excel, PowerPoint to PDF). Then the remaining tools.

Rules: work on `ui-home-v2`; measure the current engine first, then improve, test on big/damaged/real files, verify output, run `python3 tests/e2e/run.py`, update this file, commit with `[skip ci]`, push. No main merge, deploy or force push without the owner's permission. No design, tool-flow, animation or AdSense changes (`design-lock-v5`). No login, ad placeholders or language selector. User files are never uploaded. No Replit Agent. Never write a token into a file or commit. Do not call anything done that was not tested. Reply to the owner in short Roman Urdu. Another session also pushes to these branches: fetch before pushing and re-run e2e after a rebase.


Done:
- **Merge** (`public/shell/merge-worker.js`): qpdf WASM, page-count check, repair of lightly damaged files, form fields kept.
- **Split / Organize / Rotate** (`split-worker.js`): qpdf WASM, removed pages not carried over, page check, same repair.
- **Compress** (`compress-worker.js`, `jpeg-worker.js`): multi-core image encoding with single-core fallback, page check.
- **OCR PDF** (`shell/ocr.js`, wired in `tool.js`): searchable PDF keeps the original pages and adds hidden text (all scripts, rotations checked); Word output reuses PDF to Word with the chosen language; text output in reading order. Pages with real text are not OCRed. All 11 UI languages are self-hosted. Paper scan word recall 93.9% -> 96.5%; old searchable PDF dropped the scan and crashed on Urdu. 12 dense pages ~107s on 1 core. Not tested: real camera scans, Nastaliq Urdu, Arabic accuracy; Urdu model misreads some words (same as before); OCR Mode does not affect Word output; tilted pages are not straightened inside the searchable PDF.
- PDF to Word layout: centre/right/justified alignment, indents, space between paragraphs, real bullet lists (symbol-font bullets used to merge into one line). Full and two-column pages get little or no extra spacing. Checked visually on one LibreOffice letter only; the owner's reported file has not been seen.
- PDF to Word formats: real font names mapped to Word fonts, underline, strikethrough, table cell shading, row heights and indent, headings no longer forced bold. Fixed a bug from 9fd6841 that capped all paragraph spacing at 3pt. Checked on generated LibreOffice files only, not in Microsoft Word.
- **PDF to Excel** (`shell/pdf2excel.js`, wired in `tool.js`): ruled tables with merged cells, unruled tables by column gaps, wrapped cells joined, numbers typed with their format (leading zeros, long IDs, dates stay text; no formulas), pages with the same columns merged into one sheet with the repeated heading dropped, OCR for scans (unreadable pages get a note, nothing guessed). Tested: 120-row 3-page statement all rows exact; ruled invoice; 500 pages 3-4s; ruled and tilted scans (generated); damaged files rejected; cancel. Not tested: real bank statements or camera scans, Microsoft Excel itself, European 1.234,56 numbers (stay text), Urdu/Arabic tables.
- Fixed in shared code: "101.00" was taken for a section number and glued to the next cell (affected Word too).
- **PDF to Word** (`pdf2word.js`): two-column reading order, tables with empty cells, bold/italic, split-word joining, rotated pages, source page size, form/inline/1-bit images, clear message for damaged files (a page that cannot be decoded stops the job).

Tested: `tests/e2e/run.py` passed (Chromium). Engine timings on a 1-core test machine: merge 10,000 text pages 1.3s, split the same 1.2s, compress 40 scanned pages 29.5 MB to 5.0 MB in 11s.

PDF to Word measured (1-core test machine): 1000 text pages 3-5s, all 40,000 lines in order; 40 scanned pages 5-6s; 14-page two-column paper 1.5s, 2761 of 2764 words found (old engine: 2701).

PDF to Word accuracy (`tests/e2e/pdf2word_accuracy.py file.pdf...`): 42 PDFs from mozilla/pdf.js test/pdfs, 33 with a text layer, word recall 97.5% weighted before the last fixes (see that script to re-measure). OCR on rendered real pages: about 95% (200 dpi paper with a flowchart) to 99% (120 dpi page); flowchart labels inside real scans come out garbled. Pages whose fonts have no usable text map are OCRed (~6s per page; TAMReview, 23 pages, ~2 min). Form values, checkboxes and free-text notes are included.

Not proven / open:
- PDF to Word (second pass) keeps drawings/charts as pictures (their labels go to picture alt text, not editable), code in Courier with indentation, Word 2-column sections, source margins, serif/sans font, links, CJK (cMaps and standard fonts added under vendor/pdfjs-dist). Paper now 16 pages from 14 in LibreOffice (was 24).
- PDF to Word still open: not opened in Microsoft Word; phone/Safari/Firefox, other producers' Arabic/Hebrew, 1 GB+ files not tested. Not done: footnotes, odd/even or changing headers, original font names, equations as equations. (OCR is now done, next line.)
- PDF to Word OCR (`shell/pdf2word-ocr.js`): scanned pages become editable text and tables on the device (eng, then urd/ara if confidence is low); unread ink (signatures, photos) is kept as pictures; pages below 65% confidence stay as pictures. About 4s per text page on a 1-core machine, so very long scans are slow (500 pages is roughly half an hour). Tested on generated scans (English with table, 1.5 degree skew, one Urdu page, noise). Not tested: real phone scans, Arabic, handwriting, mixed-language pages. Third pass: tilted (up to 8 degrees) and shadowed pages are straightened and evened first, skipped short words are re-read, repeated top/bottom lines become Word header/footer with PAGE fields. Phone-like tests are synthetic (tilt, gradient shadow, blur); no real camera photos yet. Perspective (keystone) distortion is not corrected.
- PDF to Word OCR speed: English uses `vendor/tessdata_fast` (accuracy unchanged in tests), render scale 2.4, several pages in parallel on multi-core devices (up to 4 workers with 8 GB, else 2). 12 dense scanned pages: 155s -> 105s on 1 core. Parallel output verified identical to single lane, but the multi-core speed-up itself is NOT measured (test machine has 1 core); phone memory not tested.
- PDF to Word: ruled tables are rebuilt from the drawn lines (merged cells, wrapped cell text, alignment) in `pdf2word-grid.js`; text colour kept (whole item only for non-Latin scripts). Fixed a crash from dbcc70b on OCR pages with lifted diagrams. Borderless tables remain heuristic; cell shading, footnotes, real Word lists, original fonts, equations are not done.
- Multi-core speed gain of compress is not measured. No real phone, Safari or Firefox test. No 1 GB+ test.
- Bookmarks are now kept in merge, split and reorder (`shell/bookmarks.js`, 30 Dec; tested on small generated files only, not on very large outlines). Text-heavy split output is about 2x the old size.
- Owner-restricted PDFs are now accepted and come out without restrictions.
- `tool.js` shows a generic error for merge/split, so the file name from the engine is not shown (changing it needs the owner's approval).
- Service-worker caching of the changed workers has not been checked.

PDF to Word is pushed, awaiting the owner's own testing. PDF to Excel done (below). OCR PDF done (below). Next: office to PDF, the rest.

Per tool: measure the current engine first, improve, verify output (page count, order, text), run e2e, update this file, commit with `[skip ci]`, push `ui-home-v2`.

---

## State
- `main` holds the finished site. Work on `ui-home-v2`, merge to `main` with `[skip ci]`. Tag `design-lock-v4`.
- NOT LIVE. Earlier deploys failed at "Deploy to Firebase Hosting"; the error log has not been seen.
- Verified in headless Chromium: 100 pages with no broken links, script errors or mobile overflow; `tests/e2e/run.py`, `npm test`,
  homepage audit and security audit pass. NOT verified on real phones or on the live host.

## Locked: change only with the owner's permission
Homepage, tool cards and icons, opening animation, logo, colours, header/footer, upload button, tool flow,
processing animation, shared download page, AdSense script. No login, ad placeholders or language selector.
User files are not uploaded (Translate PDF sends text after consent). No Replit Agent. No deploy or force push without asking.

## Owner actions (cannot be done from the code)
1. Fix deploy: send the Firebase step log, or set a new `FIREBASE_SERVICE_ACCOUNT` secret.
2. Revoke the GitHub token used in chat; make the repo private and reset passwords (database is in old history).
3. Review the rewritten Privacy and Terms pages.
4. Decide on the name "ILovePDF" (trademark risk) and the orange-cloud logo (resembles Cloudflare).
5. Test on real phones with real files.

## Known limits
- Output quality of PDF to Excel/PowerPoint, Office to PDF and Urdu OCR has not been reviewed in depth.
- Blog article text was migrated, not proofread.
- Tests are not wired into deploy.yml (token lacks Workflows permission); the homepage keeps a
  `home-fast-boot` comment for the old deploy check.
- /download pages and admin pages keep their old design.

## How to work
Edit `scripts/build-shell-pages.cjs`, `public/shell/` and `content/`; then `node scripts/assemble-homepage-index.js` and run the tests.
Blog and legal pages are hand-edited HTML. Future apps: docs/PLATFORMS.md.

- 28 Dec: homepage sections below the tools come from content/home.html. No invented reviews or released apps. Tag design-lock-v5.

- 28 Dec: layout audited at 320, 360, 390, 430, landscape, 768, 1024, 1366 and 1920 px in Chromium only. Safari, Firefox and real phones are not verified.

## Latest (28 Dec 2026)
- Platforms strip (Android robot with credit, own drawings for iOS/macOS/Windows/Web) on homepage and download pages.
  Apps are not built: keep "Coming soon", no store badges, no Apple or Windows logos.
- Removed dead blog feedback buttons. All public pages audited at 320/768/1366 px (Chromium).
- Open: Firebase deploy failing; RMBG-1.4 model licence appears non-commercial (owner to decide);
  platforms strip not yet reviewed by screenshot; no Safari/Firefox/real-phone testing.
- Tags design-lock-v1..v5 are older than current main.

## Admin and announcement (29 Dec 2026)
- admin/: Cloudflare Worker + D1 (admin/README.md). Tested locally only, not deployed. ChatGPT handles deployment.
- public/shell/controls.js, announce.js and /report are connected; without /api/public the site behaves as before.
- Background remover: self-hosted ISNet (two parts, 25 MB host limit) and U2Net-lite. RMBG removed.
- Open: haze on blurred backgrounds, 40 s on some photos, DIS5K data terms to read,
  Safari/Firefox/real phones untested, owner has not passed PDF to Word. No tokens or secrets in the repo.

## Progress and saved results (31 Dec 2026)
- `public/shell/progress.js` is the only upload/processing progress display (tool.js, redact.js).
- `public/shell/result.js` saves the finished file in IndexedDB (`results`, one per tool page, 1 hour) and
  restores it after a reload; "Start again" or new files delete it. Privacy page says so: keep them in step.
- `public/js/tools-config.js` is a build input (build-shell-pages, e2e), not loaded by pages: do not delete.
- `admin/security-dashboard.html` still loads `public/js/runtime-*.js`: do not delete those without it.
