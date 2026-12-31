# Engine 1: PDF to Word

Status: SPEC complete; IMPLEMENTED; TESTED (headless Chromium + LibreOffice 24.2 only). **Not PRODUCTION READY**.

## Expected output
Editable Word file that looks like the source: same page count, reading order, fonts, sizes, columns, spacing, alignment, tables, pictures, links, headers/footers. Text that cannot be read reliably stays a picture; nothing is invented.

## Input / output / parameters
- In: one PDF (text, scanned, or mixed). Out: `.docx`, same base name, plus count of pages kept as pictures.
- `convert(file, stopped, progress, {language})`. No new UI options.

## Steps and libraries
1. pdf.js 4.10.38 (Apache-2.0): text, drawing commands, annotations.
2. Urdu/Arabic/Hebrew pages: `shell/pdf2word-text.js` with pdf-lib 1.17.1 (MIT) builds a text-only copy that honours `/ActualText` and LibreOffice elongation glyphs. Loaded only when such letters (or unmapped glyphs) appear.
3. Layout: columns, lines (bidi order), paragraphs, ruled tables (`pdf2word-grid.js`), drawings and images.
4. Scans: Tesseract.js 5.1.1 (Apache-2.0), `pdf2word-ocr.js`.
5. Write DOCX with JSZip 3.10.1 (MIT).

## RTL rules
- Direction is decided by word count, per line and paragraph; Latin words and numbers get left-to-right runs.
- RTL paragraphs use `bidi`; RTL tables use `bidiVisual` with cells in reading order.
- Presentation forms are normalised to ordinary letters.
- RTL page with more than 3% unreadable glyphs, or a Nastaliq page with any: kept as a picture, **no OCR** (OCR turned 1,500 into 100 in testing).

## Edge cases and errors
Damaged: "too damaged" message, no partial file. Unreadable at upload: "Cannot read this file". Cancel stops the job. Encrypted files cannot use the text copy (falls back to plain pdf.js text). Rules for empty/wrong type: `shell/validate.js`.

## Performance and memory targets
Text pages: under 10s for 500 pages (measured earlier: 1000 pages 3-5s). Scans: about 4s per page on 1 core. The RTL copy loads the file a second time (memory on large RTL files **not measured**).

## Browser limits
Runs on the main thread plus pdf.js worker. Chromium tested at 360, 768, 1366 px (emulation). Firefox, Safari, Edge, Android, iOS: **not tested**.

## Security
Files stay on the device. pdf.js `isEvalSupported: false`. Text is XML-escaped.

## Acceptance and tests
- `tests/e2e/run.py`: 82 pass.
- `tests/e2e/pdf2word_rtl.py` (needs fonts-noto-core, hyphen-en-us): sources from Chromium and LibreOffice.
- `tests/e2e/pdf2word_accuracy.py`: word recall on real PDFs.

| Case (1 page each) | Before (words) | After (words) |
|---|---|---|
| Urdu Naskh, Chromium / LibreOffice | 88/90, 33/90 | 90/90, 90/90 |
| Arabic | 22/46, 5/46 | 46/46, 46/46 |
| Urdu-English mix | 40/71, 45/71 | 71/71, 71/71 |
| RTL table with numbers | 32/41, 22/41 | 41/41, 41/41 |
| Urdu Nastaliq | picture / garbled (8/32) | picture, not editable |
| tracemonkey | 15 pages (14 source) | 14 pages |

"Before" for LibreOffice used a smaller font subset, so compare those figures loosely.

Regression against the previous commit, 60 public pdf.js test PDFs: mean word recall 0.9447 both, no errors, pages 93 -> 91 (one file changed, for the better).

## Open
- Nastaliq as editable text (research).
- Code listings come out in a wider font (Courier New) than the source.
- One public Arabic PDF joins four short lines into one paragraph.
- Microsoft Word, MS Word-exported PDFs, real Urdu/Arabic files from users, owner's file: not tested.

## Final checklist
[x] rendering (LibreOffice) [~] text [~] layout [ ] memory on large files [ ] all browsers [x] regression
