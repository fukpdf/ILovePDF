// One member of the compression pool: scales a picture and encodes it with MozJPEG.
let mozjpeg;
export async function encode(bitmap, quality, maxSide) {
  mozjpeg ||= (await import('/vendor/@jsquash/jpeg@1.6.0/encode.js')).default;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  return { bytes: new Uint8Array(await mozjpeg(ctx.getImageData(0, 0, canvas.width, canvas.height), { quality })), width: canvas.width, height: canvas.height };
}
if (self.name === 'jpeg') onmessage = async ({ data: [bitmap, quality, maxSide] }) => {
  try { const r = await encode(bitmap, quality, maxSide); postMessage(r, [r.bytes.buffer]); } catch (e) { postMessage({ error: String(e) }); }
};
