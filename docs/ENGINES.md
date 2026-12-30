# Engine quality roadmap (30 Dec 2026)

User ko kya milna chahiye, har engine ke liye. Checklist: `CHECKLIST.md`.

## Har engine ka kaam (isi tarteeb se, aik waqt mein aik engine)
1. Naapo: asli files par maujooda nateeja aur waqt.
2. User ki tarah istemal: phone (360px), tablet, desktop; khamiyan likho.
3. Theek karo.
4. Verify: output khol kar (page count, tarteeb, text, shakal).
5. Saboot: input aur output ke screenshots.
6. e2e, `CHECKLIST.md` aur `HANDOFF.md` update, `[skip ci]` commit, push.

## Har engine ki sharten
- Content gum nahi hota, khud se banaya nahi jata; jo na ho sake wo saaf batao.
- Ghalat, khali, damaged, password wali file par saaf message.
- Bari file: progress, cancel, app na atke.
- File device se bahar nahi jati.
- Urdu/Arabic, landscape, mixed page size, scan shamil.
- Real phone, Safari, Firefox, Microsoft Office: jab tak na chale, "tested" nahi. Emulation real device nahi.

## Umeed shuda nateeja
| Engine | User kya chahta hai | Kaise naapen |
|---|---|---|
| PDF to Word | Original jaisi shakal, editable text, utne hi pages: fonts, size, columns, spacing, alignment, tables, tasveerein | page count, word recall, page-by-page tasveer muqabla |
| Word to PDF | Word jaisa: fonts, page break, header/footer, tables, tasveerein, text selectable | LibreOffice reference se muqabla |
| Excel to PDF | Koi column na kate, saari sheets, number format, merged cells, heading repeat | cell count, reference muqabla |
| PowerPoint to PDF | Har slide aik page: jagah, background, tasveer, shapes, charts | slide count, tasveer muqabla |
| PDF to Excel | Rows/columns sahi, numbers number, IDs text | cell-by-cell |
| PDF to PowerPoint | Editable text, sahi jagah, har page aik slide | tasveer muqabla |
| PDF to JPG, JPG to PDF, Scan to PDF | Tez, saaf, sahi size aur rukh, tarteeb | pixel size, page count |
| Merge, Split, Rotate, Organize, Crop | Kuch gum na ho: tarteeb, bookmarks, forms, links | page/text/outline check |
| Compress | Chhoti file, parhne layak, kabhi bari na ho | size, render muqabla |
| Protect, Unlock, Repair, Redact | Password chale; redact kiya text file se bilkul mit jaye | text extraction, strict reader |
| Edit, Sign, Watermark, Page numbers | Preview wali jagah par hi output | render muqabla |
| OCR, Translate, Summarize, Compare | Sahi text aur tarteeb; kami saaf batana | word recall |
| HTML to PDF, Word to Excel | Layout/tables mehfooz | reference muqabla |
| Image tools | Quality, transparency, size jo maanga | pixel check |
| QR, Barcode, ZIP, Number to words, Currency, Workflow | Nateeja sahi aur dusri app mein chale | decode/unzip/known values |
