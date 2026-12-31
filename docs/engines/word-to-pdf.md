# Engine 2: Word to PDF

Status: SPEC; IMPLEMENTED; TESTED (headless Chromium, reference LibreOffice 24.2). **Not PRODUCTION READY**.

## Expected output
PDF that looks like the document in a word processor: same page breaks and sizes, fonts, headers/footers, tables, pictures; text selectable and searchable.

## Input / output
One `.docx` (no legacy `.doc`). Out: PDF with the same base name, plus a note naming anything not converted. No new options.

## Steps and libraries
1. `shell/word2pdf-read.js`: DOCX (JSZip 3.10.1, MIT) to HTML: styles, lists, tables, images, sections, headers/footers.
2. `shell/word2pdf.js`: the browser lays it out in a hidden shadow root; own pagination (widow lines, keep with next, repeated table header, columns).
3. HarfBuzz (harfbuzzjs 0.4.15, MIT) shapes and subsets; pdf-lib 1.17.1 (MIT) writes real text with ToUnicode and ActualText.
4. Fonts (SIL OFL 1.1, `vendor/fonts-doc`): Carlito (Calibri), Caladea (Cambria), Liberation (Arial, Times, Courier), Noto Naskh Arabic, Noto Nastaliq Urdu (Jameel Noori and other Nastaliq). Other fonts are substituted.

## Not converted / approximated
- Charts, SmartArt, drawn shapes: dashed box with a note. Equations: plain text.
- Floating pictures and text boxes are placed in the text flow.
- Footnotes and endnotes go to the end of the document (Word puts footnotes at the page bottom).
- Column balancing, table auto-fit and theme colours are approximate. Watermarks and page borders are not drawn.
- Pictures in EMF/WMF/TIFF are skipped and reported.

## Errors, limits, security
Damaged, not Word, or `.doc`: message, no output. Cancel works between blocks and pages. 188 pages (3000 paragraphs) took 3.1s and gave the same page count as LibreOffice. Memory on phones **not measured**. Runs on the main thread. Fonts load only when used (up to about 1 MB per face) and must be reachable once. Files stay on the device; no document HTML is injected (DOM built node by node); only http/mailto links are kept.

## Tests
`tests/e2e/run.py`: 84 pass (2 new for this engine).

| Test (vs LibreOffice) | Old engine | New engine |
|---|---|---|
| Selectable words, English report | 0/471 | 468/471 |
| Selectable words, Urdu / Nastaliq | 0 | source words found 66/78, 65/78 (LibreOffice itself: 62, 57; pdftotext splits RTL punctuation and digits) |
| Page count: report, TOC+long table+columns | sizes and breaks lost | 3/3, 3/3 |
| 17 public mammoth.js test files | not measured | 17 converted, 16 same page count (endnotes differ by design) |

Screens: 360, 768, 1366 px in Chromium. **Not tested:** Microsoft Word as reference, Word-made files from real users, owner's files, Firefox, Safari, Edge, real Android/iOS.
