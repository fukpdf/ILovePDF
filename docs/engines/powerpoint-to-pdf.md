# Engine 4: PowerPoint to PDF

Status: SPEC; IMPLEMENTED; TESTED (headless Chromium, reference LibreOffice). **Not PRODUCTION READY**.

## Expected output
One page per visible slide at the slide's size, as PowerPoint would export: background, text, shapes, pictures, tables, charts, SmartArt; real selectable text.

## Input / output
One `.pptx` (`.ppt` is refused with a message). Out: PDF with the same base name plus a note naming what was not converted. No options.

## Steps and libraries
1. `shell/pptx2pdf-read.js`: JSZip 3.10.1 (MIT); theme colours, layout and master of each slide.
2. `shell/pptx2pdf-shape.js`: all preset shapes from `vendor/ooxml-shapes@1/presets.xml` (Apache POI, Apache-2.0) and custom shapes, with their guide formulas. TIFF pictures through UTIF.js 3.1.0 (MIT).
3. `shell/pptx2pdf.js`: inheritance, text laid out by the browser, tables, groups; SmartArt from PowerPoint's saved drawing.
4. Shared: HarfBuzz, fonts, PDF writer (`word2pdf.js`, now with clip paths, opacity, dashes, stacking order) and `excel2pdf-chart.js`.

## Not converted / approximated
- Outer shadows are drawn without blur. Glow, reflection, soft edges, 3D: not drawn (reported). Radial gradients approximated.
- EMF/WMF pictures and old OLE previews are drawn by rtf.js 3.0.9 (MIT) as images and can be incomplete or transparent where PowerPoint shows white (seen: bug54570, 45541). The result says so.
- Video, audio, animations, notes: not printed. Tiled picture fills are stretched or coarse. Character spacing is ignored.
- Table styles: one approximate look (theme accent 1, banded rows, first row and column).
- Fonts are metric-compatible substitutes; embedded fonts are not used, so line breaks can differ. No CJK or emoji font.
- Charts: column, bar, line, area, scatter, pie, doughnut, radar; simplified styling.

## Errors, performance, security
Damaged, old-format or empty file: message. Main thread; phone memory **not measured**. Files stay on the device.

## Measured (1-core test machine)
| File | New | Pages (LibreOffice) |
|---|---|---|
| 5 visible slides: bullets, shapes, pictures, table, 3 charts, Urdu/Arabic | 1.5s | 5 (5) |
| 150 slides with pictures | 3.1s | 150 (150) |

## Stress run (2 Jan 2027)
- 96 real files from Apache POI's test set: 85 converted with the same page count as LibreOffice; 11 damaged fuzzer files refused with a message (LibreOffice made no PDF either). Slowest 3.7s.
- 500 slides with table, chart, shapes and Urdu on each: 500 pages, 14s (measured before the last shape and table fixes).
- Page count match is not a fidelity proof; only the most different pages were inspected by eye.

Old engine on the first deck: crashed (WinAnsi cannot encode Urdu). Screens 360, 768, 1366 px. **Not tested:** owner's files, Microsoft PowerPoint, decks saved by PowerPoint (SmartArt path untested), Firefox, Safari, Edge, real phones.
