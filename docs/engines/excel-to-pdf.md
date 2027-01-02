# Engine 3: Excel to PDF

Status: SPEC; IMPLEMENTED; TESTED (headless Chromium, reference LibreOffice). **Not PRODUCTION READY**.

## Expected output
What Excel would print: visible sheets, print area, titles, page breaks, page setup; cell looks, number formats, merged cells, pictures, charts; real selectable text.

## Input / output
One `.xlsx` or `.xls`. Out: PDF with the same base name plus a note naming what was not converted. No new options.

## Steps and libraries
1. `shell/excel2pdf-read.js`: XLSX (JSZip 3.10.1, MIT) to cells, styles, sizes, page setup, drawings. `.xls` goes through SheetJS 0.18.5 (Apache-2.0) first.
2. `shell/excel2pdf.js`: grid and pagination from the workbook's sizes; number formats by SheetJS SSF; wrapped, mixed and RTL text laid out by the browser.
3. `shell/excel2pdf-chart.js`: column, bar, line, area, scatter, pie, doughnut as vectors.
4. `shell/excel2pdf-calc.js`: formulas without a saved result (fast-formula-parser 1.0.19, MIT, vendored; bundles chevrotain Apache-2.0 and jstat, MIT); 20s limit. `shell/excel2pdf-cf.js`: conditional formats.
5. Shared with engine 2: HarfBuzz, fonts and PDF writer (`word2pdf.js`, now with clip, rotation, paths; Arabic-Indic digits no longer reversed).

## Choices (owner may change)
- No page setup: A4 portrait, wide sheets continue on more pages (as Excel does).
- A number that does not fit is shrunk, never `####`; long whole numbers keep every digit.

## Not converted / approximated
- A formula the library does not know stays blank and is reported (no guess). Dynamic arrays, whole-column references and volatile functions are not verified.
- `.xls`: values, sizes, merges only.
- Conditional formats: time-period rules are reported. Icons are arrows or dots; data bars are solid.
- Table styles approximated. Radar, bubble, stock, surface charts: note. Charts have titles, axis titles, secondary axis and value/percent labels, not trendlines or error bars.
- SmartArt and shapes without text: reported. EMF/WMF pictures: reported. Comments, headings print, header pictures: not drawn.
- No font for CJK/emoji: reported. Dates with built-in format 14 show as m/d/yy. Pattern fills show as a mixed solid colour.

## Errors, performance, security
Damaged, empty or password file: message, no output. Limits: 1,000 columns, 100,000 rows per sheet, 3,000 pages. Runs on the main thread; phone memory **not measured**. Files stay on the device.

## Measured (1-core test machine)
| File | Old engine | New | LibreOffice pages |
|---|---|---|---|
| Report (3 sheets used, charts, print area) | 7 pages, no styles or charts | 7 pages, 1.6s | 7 |
| Urdu/Arabic RTL | crashed (WinAnsi) | 2 pages, 1.1s | 2 |
| 30 columns x 60 rows | 2 pages | 6 pages, 3.7s | 6 |
| 20,000 rows | 477 pages, 10.5s | 435 pages, 10 to 11s (one earlier run took 28s) | 435 |

Tests: `tests/e2e/run.py` (3 for this engine). Screens 360, 768, 1366 px. **Not tested:** owner's files, Microsoft Excel, files saved by Excel itself, Nastaliq font selection by screenshot, Firefox, Safari, Edge, real Android/iOS.
