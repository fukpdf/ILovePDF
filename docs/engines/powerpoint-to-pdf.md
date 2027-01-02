# Engine 4: PowerPoint to PDF

Status: SPEC; IMPLEMENTED; TESTED (headless Chromium, reference LibreOffice). **Not PRODUCTION READY**.

## Expected output
One page per visible slide at the slide's size, as PowerPoint would export: background, text, shapes, pictures, tables, charts, SmartArt; real selectable text.

## Input / output
One `.pptx` (`.ppt` is refused with a message). Out: PDF with the same base name plus a note naming what was not converted. No options.

## Steps and libraries
1. `shell/pptx2pdf-read.js`: JSZip 3.10.1 (MIT); theme colours, layout and master of each slide.
2. `shell/pptx2pdf-shape.js`: preset and custom outlines.
3. `shell/pptx2pdf.js`: inheritance, text laid out by the browser, tables, groups; SmartArt from PowerPoint's saved drawing.
4. Shared: HarfBuzz, fonts, PDF writer (`word2pdf.js`, now with clip paths, opacity, dashes, stacking order) and `excel2pdf-chart.js`.

## Not converted / approximated
- Shadows, glow, reflection, 3D: not drawn. Radial and path gradients are drawn as straight ones.
- Preset shapes not in the list (for example cloud, callouts): rectangle, reported.
- Rotated groups, mirrored pictures: reported. EMF, WMF, TIFF pictures: reported. Video, audio, animations, notes: not printed.
- Table styles: one approximate look (theme accent 1, banded rows).
- Fonts are metric-compatible substitutes; embedded fonts are not used, so line breaks can differ. No CJK or emoji font.
- Charts: column, bar, line, area, scatter, pie, doughnut; simplified styling.

## Errors, performance, security
Damaged, old-format or empty file: message. Main thread; phone memory **not measured**. Files stay on the device.

## Measured (1-core test machine)
| File | New | Pages (LibreOffice) |
|---|---|---|
| 5 visible slides: bullets, shapes, pictures, table, 3 charts, Urdu/Arabic | 1.5s | 5 (5) |
| 150 slides with pictures | 3.1s | 150 (150) |

Old engine on the first deck: crashed (WinAnsi cannot encode Urdu). Screens 360, 768, 1366 px. **Not tested:** owner's files, Microsoft PowerPoint, decks saved by PowerPoint (SmartArt path untested), Firefox, Safari, Edge, real phones.
