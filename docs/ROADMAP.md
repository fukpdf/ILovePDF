# Roadmap aur checklist (30 Dec 2026)

38 kaam: 16 ho chuke, 22 baqi. Design, colors, logo, upload/download pages nahi badalne.

## Pehla faisla: naam
"ILovePDF" ilovepdf.com ka brand hai (footer par registered nishan). International jaane se pehle naya naam/domain (owner ka faisla; WIPO check, trademark wakeel).

## Audit (main, 101 HTML pages, system pages samet)
- Sitemap: 37 guides mein se sirf 3; image-compressor, image-converter, qr, barcode, zip bahar; edit-pdf do dafa; .html URLs; lastmod nahi.
- og:image 95 pages par nahi. H1 count ghalat 48 pages (merge page par 3). Title >60: 34. <300 alfaz: 53.
- 19 locale files, hreflang kahin nahi.
- aggregateRating 4.9 (742, 896) numbers-to-words aur currency-converter par; asli na hon to hatana.
- ilovepdf.com ke muqable mein missing: PDF to PDF/A, PDF Forms, PDF to Markdown.

## Ho chuka (11, aur Phase 2 ke 5 neeche)
- [x] 41 tools, homepage links click test (Chromium)
- [x] Files upload nahi hoti (Translate PDF pooch kar)
- [x] Homepage/upload/download design (owner OK)
- [x] Content pages par canonical
- [x] FAQ structured data (37)
- [x] Tool structured data (39)
- [x] 37 guides maujood (quality nahi parkhi)
- [x] robots.txt aur sitemap file
- [x] Merge/Split/reorder bookmarks
- [x] About link aur sitemap ke 5 ghalat URLs (main mein, live nahi)
- [x] 79 e2e, 131 CI checks pass

## Phase 1: Bharosa aur live
- [ ] Naam aur domain
- [ ] Baghair saboot ratings hatana (markup aur About 4.9)
- [ ] About text: 100 MB limit, free account, contact form wale daave (ijazat)
- [ ] Deploy (ijazat + log)
- [ ] Announcement popup: band ya banner (owner)
- [ ] Page-not-found (tool.html) ka ghalat privacy text

## Phase 2: Technical SEO (design nahi badalta)
- [x] Sitemap build se: sab tools/guides, lastmod, clean URLs (main mein, live nahi)
- [x] Har page par aik H1 (main mein, live nahi)
- [x] Har tool ka apna title/description (main mein, live nahi)
- [x] og:image PNG + Twitter cards (main mein, live nahi)
- [x] Homepage Organization/WebSite structured data (main mein, live nahi)
- [ ] Related guides/tools links
- [ ] Speed audit (opening animation se pehle poochna)
- [ ] Accessibility audit

## Phase 3: Pages aur blogs
- [ ] 37 guides ka review
- [ ] Tool pages par "kaise use karein" + FAQ (ijazat)
- [ ] Naye articles asli sawalon par
- [ ] About/Contact/Security pages

## Phase 4: Functions
- [ ] Background Remover: haze aur 40s speed
- [ ] Bari bookmarks merge speed (4000: 3.7s -> 12s)
- [ ] Real phones, Safari, Firefox
- [ ] Admin panel aur announcements live

## Phase 5: International
- [ ] Zabanein chunna (ur, hi, ar, es)
- [ ] /xx/ URLs + hreflang (language selector locked hai, ijazat chahiye)
- [ ] Insani review ke baad publish

## Phase 6: Growth
- [ ] Search Console, Bing, privacy-friendly analytics
- [ ] Backlinks aur launch
