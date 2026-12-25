// Runs an existing BrowserTools engine off the main thread, so Cancel can really kill it.
self.window = self;
if (self.OffscreenCanvas) {
  OffscreenCanvas.prototype.toBlob = function (done, type, quality) { this.convertToBlob({ type, quality }).then(done, () => done(null)); };
  self.document = { createElement: t => (t === 'canvas' ? new OffscreenCanvas(1, 1) : {}), addEventListener() {}, removeEventListener() {}, visibilityState: 'visible', hidden: false };
  self.Image = class {
    set src(u) {
      fetch(u).then(r => r.blob()).then(createImageBitmap).then(b => {
        this._bitmap = b; this.width = this.naturalWidth = b.width; this.height = this.naturalHeight = b.height; this.onload?.();
      }).catch(e => this.onerror?.(e));
    }
  };
  const draw = OffscreenCanvasRenderingContext2D.prototype.drawImage;
  OffscreenCanvasRenderingContext2D.prototype.drawImage = function (img, ...rest) { return draw.call(this, img._bitmap || img, ...rest); };
}
onmessage = async ({ data: { id, files, opts } }) => {
  try {
    importScripts('/vendor/pdf-lib@1.17.1/dist/pdf-lib.min.js', '/js/runtime-security.js', '/workers/workerPool.js', '/js/browser-tools.js');
    const r = await self.BrowserTools.process(id, files, opts);
    postMessage({ blob: r.blob, filename: r.filename });
  } catch (e) { postMessage({ error: String((e && e.message) || e) }); }
};
