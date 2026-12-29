# Project handoff (28 Dec 2026): code work closed, not deployed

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
