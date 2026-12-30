# Engine ke pakke usool (owner, 30 Dec 2026)

`ENGINES.md` ke saath lagu. Takrao ho to ye usool aage.

1. Aik waqt mein aik engine, aik consolidated document (`docs/engines/<tool>.md`): expected output; inputs/outputs; parameters; steps aur libraries (license tasdeeq shuda); edge cases; errors; performance/memory targets; acceptance aur test files; browser limits; sirf zaroori architecture, dependencies, security, final checklist. Takrar nahi. Phir `NEXT` ka intezar.
2. Shared core (`SHARED_CORE.md`) aik hi: koi engine apna duplicate na banaye; kami ho to core barhao.
3. Urdu aur Arabic lazmi. Alag tests: RTL tarteeb, ligatures, Unicode, font embed/substitute, Urdu-English mix, tables, RTL mein numbers/punctuation. Sirf text nikal aana "support" nahi; render dekho.
4. PRODUCTION READY sirf jab sab pass: rendering, text, layout, memory/performance, browsers (Chrome, Edge, Firefox, Safari, Android, iOS), regression.
5. Maujooda engine mehfooz: pehle code dekho, baseline naapo, phir sab se chhoti tabdeeli. Replace sirf saboot aur regression test ke saath.
6. Tarteeb: A: PDF to Word, Excel, PowerPoint, JPG, OCR. B: Word, Excel, PowerPoint, JPG, Scan, HTML to PDF, Word to Excel. Phir C-G (`CHECKLIST.md`).
7. Har daawa alag likho: maujood aur verified / behtari chahiye / naya bana / nahi bana / research / real device chahiye.
8. Alag status: SPEC, IMPLEMENTED, TESTED, PRODUCTION READY.
