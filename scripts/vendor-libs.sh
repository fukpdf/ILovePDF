#!/usr/bin/env bash
# Copies pinned browser libraries (and their licences) into public/vendor.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd); tmp=$(mktemp -d); cd "$tmp"
put(){ spec=$1; shift; npm pack --silent --ignore-scripts "$spec" >/dev/null; rm -rf package; tar xzf ./*.tgz; rm ./*.tgz
  for f in "$@"; do mkdir -p "$root/public/vendor/$spec/$(dirname "$f")"; cp "package/$f" "$root/public/vendor/$spec/$f"; done
  cp package/LICEN* "$root/public/vendor/$spec/" 2>/dev/null || true; }
put pdf-lib@1.17.1 dist/pdf-lib.min.js
put pdfjs-dist@4.10.38 build/pdf.min.mjs build/pdf.worker.min.mjs
put jszip@3.10.1 dist/jszip.min.js
put mammoth@1.9.0 mammoth.browser.min.js
put html2pdf.js@0.10.3 dist/html2pdf.bundle.min.js
put xlsx@0.18.5 dist/xlsx.full.min.js
put pptxgenjs@3.12.0 dist/pptxgen.bundle.js
put dompurify@3.2.6 dist/purify.min.js
put @neslinesli93/qpdf-wasm@0.3.0 dist/qpdf.js dist/qpdf.wasm
put tesseract.js@5.1.1 dist/tesseract.min.js dist/worker.min.js
put tesseract.js-core@5.1.1 tesseract-core-lstm.wasm.js tesseract-core-simd-lstm.wasm.js
mkdir -p "$root/public/vendor/tessdata"
for l in eng urd ara; do npm pack --silent --ignore-scripts "@tesseract.js-data/$l@1.0.0" >/dev/null; rm -rf package; tar xzf ./*.tgz; rm ./*.tgz; cp "package/4.0.0_best_int/$l.traineddata.gz" "$root/public/vendor/tessdata/"; done
put @jsquash/jpeg@1.6.0 encode.js meta.js utils.js codec/enc/mozjpeg_enc.js codec/enc/mozjpeg_enc.wasm
put @fontsource-variable/inter@5.2.5 files/inter-latin-wght-normal.woff2
put @fontsource-variable/jetbrains-mono@5.2.5 files/jetbrains-mono-latin-wght-normal.woff2
put qrcode-generator@1.4.4 qrcode.js
put jsbarcode@3.11.5 dist/JsBarcode.all.min.js
rm -rf "$tmp"
