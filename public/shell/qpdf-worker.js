// Protect and unlock PDFs on the device with qpdf (WebAssembly).
const BASE = '/vendor/@neslinesli93/qpdf-wasm@0.3.0/dist/';
importScripts(BASE + 'qpdf.js');
onmessage = async ({ data: { id, files, opts } }) => {
  try {
    const password = opts.password || '';
    if (id === 'protect' && !password) throw new Error('Enter a password first.');
    const qpdf = await Module({ locateFile: f => BASE + f, print() {}, printErr() {} });
    // The input is mounted, not copied: qpdf reads it from the device's storage as it needs it.
    qpdf.FS.mkdir('/in');
    qpdf.FS.mount(qpdf.WORKERFS, { blobs: [{ name: 'in.pdf', data: files[0] }] }, '/in');
    const args = id === 'protect' ? ['--encrypt', password, password, '256', '--', '/in/in.pdf', '/out.pdf'] : ['--password=' + password, '--decrypt', '/in/in.pdf', '/out.pdf'];
    let code; try { code = qpdf.callMain(args); } catch (e) { code = e.status ?? 2; }
    if (code !== 0 && code !== 3) throw new Error(id === 'unlock' ? 'That password is not correct, or the file is damaged.' : 'This PDF could not be protected. It may already be locked.');
    const out = qpdf.FS.readFile('/out.pdf');
    postMessage({ blob: new Blob([out], { type: 'application/pdf' }), filename: id + 'ed.pdf' });
  } catch (e) { postMessage({ error: String((e && e.message) || e) }); }
};
