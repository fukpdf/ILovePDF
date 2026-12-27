# Project handoff (27 Dec 2026)

## Where things stand
- Repo `fukpdf/ILovePDF`. Work on branch `ui-home-v2`, then merge into `main` with `[skip ci]` (no force push).
- Locked design is tagged `design-lock-v3`. Previous main: branch `backup/main-before-merge-20261225`.
- NOT LIVE: the last deploys failed at "Deploy to Firebase Hosting". Error log not yet seen.

## Locked: do not change without the owner's permission
- Homepage layout, 41 tool cards and their icons, category tabs, header, footer.
- Opening animation (cloud, one file per letter, logo, shine) and the logo.
- Colours: #F38020 accent, #D96B12 hover, #FAAD3F highlight, #0F172A footer, white surfaces.
- Tool flow, the large centred upload button, tool icons above names and the processing animation.
- AdSense script stays. No login, no ads placeholders, no language selector.
- Files are processed in the browser; no uploading user files.
- Do not use Replit Agent. Do not deploy or force push without asking.

## Done
- Shared layout with content-only navigation; new homepage at `/`; 31 tools at their public URLs.
- Protect, Unlock (qpdf), Redact, OCR (eng/urd/ara), real compression with custom size, new PDF to Word.
- Libraries self-hosted; uploaded HTML sanitised; browser tests in `tests/e2e/run.py`.

## Remaining
1. Fix the Firebase deploy (needs the error log or a new service account secret).
2. Token needs Workflows permission to add tests to `deploy.yml`; then remove the
   `home-fast-boot` marker comment the homepage carries for the old check.
3. Old design: translate (sends text to a third party), background remover, AI summarizer,
   image compressor/converter, QR, barcode, ZIP, blogs.
4. Quality review: PDF to Excel/PowerPoint, Office to PDF, Urdu OCR (weak), complex PDF to Word layouts.
5. Real phone and large file testing; check privacy/terms wording.
6. Owner decisions: brand name "ILovePDF" (trademark risk); orange cloud logo resembles Cloudflare.
7. The database and uploads remain in public git history: make the repo private, reset passwords.
8. Unused old homepage chunk files can be removed.

## How to work
- Pages are generated: edit `scripts/build-shell-pages.cjs` and `public/shell/`, never the generated HTML.
- `node scripts/assemble-homepage-index.js`, then `python3 tests/e2e/run.py`, `npm test`,
  `node scripts/homepage-deep-audit-check.js`.

## Previews (27 Dec 2026)
See docs/PREVIEWS.md for what was added, how it was tested and what is still missing.

## Download page (27 Dec 2026)
All tools share one download page. Change it in donePage/result.js only. See docs/PLATFORMS.md.
Tests "edit/sign click placement" fail in this sandbox (text position read as 0,0); the rendered output was checked and is correct.

- 27 Dec: image compressor, image converter and ZIP builder use the shared screen (public/shell/files.js). Edit/sign placement tests now pass.

- 27 Dec: QR and barcode generators moved to the shared layout (public/shell/codes.js). Still old design: translate, background remover, AI summarizer, blogs.
