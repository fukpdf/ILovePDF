# Tool preview sections (27 Dec 2026)

Code: `public/shell/tool.js`, `site.css`, `split-worker.js`, `merge-worker.js`. Engine changes: `public/js/browser-tools.js` (image layout, sign position), `public/workers/` (sign position).

| Tools | Preview features |
|---|---|
| Merge | per-file rotate, A-Z/Z-A sort, reorder |
| Split | page select, ranges, one file per range |
| Organize / Rotate | page grid, rotate; Organize also delete, reorder, reverse |
| JPG to PDF / Scan | rotate, sort; JPG also A4 orientation and margin |
| Crop PDF / Edit / Sign | drag to crop, click to place text or signature |
| Watermark / Page numbers | live overlay (approximate) |
| Compress, Repair, OCR, Protect, Workflow, PDF to JPG/Word/Excel/PowerPoint | all pages shown (40-100 page cap) |
| Crop Image / Resize / Filters | drag crop, live size, approximate filter |
| Word, Excel, HTML, PowerPoint to PDF, Word to Excel | read-only content preview in a sandboxed iframe |
| Unlock | pages shown after the correct password |
| Compare | both files side by side |
| Redact | page preview with drag boxes (existed before) |

## Not done
- Added later: AI Summarizer, Translate (needs a consent tick; text goes to MyMemory) and Background Remover (model runtime from jsDelivr, image stays on device) now use the new design.
- Removed 5 files that nothing loaded. The other old scripts are still used by old-design pages such as image compressor, QR and barcode.
- Merge does not accept password-protected PDFs. Sign has typed name only.
- Organize drag-and-drop is mouse only; on touch use the arrows.
- Legacy `.doc` has no preview; PowerPoint preview is text only.

## Tests
- `python3 tests/e2e/run.py` (desktop Chromium)
- `python3 tests/e2e/mobile.py "iPhone SE" "Pixel 7" ...`: load, sample upload, no horizontal overflow, button visible, no page errors, no button under 24px.
- Devices run: iPhone SE, iPhone 14 Pro Max, iPhone 13 landscape, Pixel 7, Galaxy S9+, iPad Mini, 280px (Fold width).
- Touch drag checked on Pixel 7 for Crop Image and Crop PDF only.
- All device tests are Chromium emulation. **Not tested:** real phones, Safari/WebKit, Firefox, the live site.
