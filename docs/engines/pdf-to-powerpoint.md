# Engine 7: PDF to PowerPoint

Status: SPEC; IMPLEMENTED; TESTED (headless Chromium, checked by opening with python-pptx and LibreOffice). **Not PRODUCTION READY**: never opened in Microsoft PowerPoint.

## Expected output
One slide per page that looks like the page, with editable text in its place.

## Input / output
One PDF (1,000 pages at most). Out: `.pptx` with a note naming pages left as pictures. No options.

## Steps and libraries
`shell/pdf2pptx.js`: pdf.js 4.10.38 (Apache-2.0) draws each page without its letters as the slide picture; text is placed on it as text boxes (reuses `pdf2word.js`, colours from `pdf2word-grid.js`, RTL copy from `pdf2word-text.js`); JSZip 3.10.1 (MIT) writes the file.

## Not converted / limits
- Graphics are one picture per slide; shapes, tables and charts are not editable objects.
- Scans are pictures without text (no OCR here).
- Fonts are replaced by common ones; widths can differ slightly.
- Text follows what the PDF stores. A LibreOffice PDF that stores the lam-alef ligature in the wrong order (خلاصہ as خالصہ) gives the same wrong letters.
- Text that does not show on the page (clipped, hidden) is dropped.

## Measured (1-core test machine)
| File | Time | Slides | Words back |
|---|---|---|---|
| 8-page living/non-living deck (Urdu) | 2.5s | 8 | 100% |
| 7-page sales report | 1.5s | 7 | 99% |
| 34-page real deck PDF | 4.8s | 34 | 96% |
| 150 pages | 9.4s | 150 | 100% |

Old engine: dropped the layout, pictures and graphics (text dumped on a dark slide).
Screens 360, 768, 1366 px. **Not tested:** owner's files, MS PowerPoint, Firefox, Safari, real phones (memory).
