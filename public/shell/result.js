// The one download page behaviour for every tool. Native wrappers (Android, iOS, desktop) may set
// window.AppPlatform = { save(blob, name), share(blob, name) } to replace the browser defaults.
// The finished file is also kept in IndexedDB on this device (one per tool page, up to an hour), so a
// reload or a browser that drops the tab does not lose it. Storage problems never block the download.
let url = null, current = null, turn = 0;
const KEEP = 3600e3;
const db = () => new Promise((res, rej) => {
  const r = indexedDB.open('results', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('r');
  r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => rej(r.error);
});
async function store(mode, work) {
  const d = await db();
  try {
    return await new Promise((res, rej) => {
      const t = d.transaction('r', mode), q = work(t.objectStore('r'));
      t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error);
    });
  } finally { d.close(); }
}
const purge = () => store('readwrite', s => {
  s.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (Date.now() - c.value.at > KEEP) c.delete(); c.continue(); };
}).catch(() => {});
purge();
// Frees the memory only; the saved copy stays (leaving the page).
export function releaseResult() { turn++; if (url) URL.revokeObjectURL(url); url = current = null; }
// The person starts again or picks new files: the saved copy goes too.
export function clearResult() { releaseResult(); store('readwrite', s => s.delete(location.pathname)).catch(() => {}); }
function paint(main, { blob, name, detail }) {
  if (url) URL.revokeObjectURL(url);
  current = { blob, name }; url = URL.createObjectURL(blob);
  const kb = blob.size / 1024, link = main.querySelector('.dl'), share = main.querySelector('.share');
  link.href = url; link.download = name;
  main.querySelector('.info').textContent = [name, kb < 1024 ? Math.max(1, Math.round(kb)) + ' KB' : (kb / 1024).toFixed(2) + ' MB', detail].filter(Boolean).join(' · ');
  const file = () => new File([blob], name, { type: blob.type });
  share.hidden = !(window.AppPlatform?.share || navigator.canShare?.({ files: [file()] }));
  share.onclick = () => (window.AppPlatform?.share ? window.AppPlatform.share(blob, name) : navigator.share({ files: [file()] }).catch(() => {}));
  link.onclick = e => { if (window.AppPlatform?.save && current) { e.preventDefault(); window.AppPlatform.save(current.blob, current.name); } };
}
export function showResult(main, { blob, name, detail = '' }) {
  releaseResult();
  scrollTo(0, 0);
  paint(main, { blob, name, detail });
  const mine = turn, key = location.pathname;
  // Save, read it back, then hand out the stored copy so the in-memory one can be freed.
  store('readwrite', s => s.put({ blob, name, detail, at: Date.now() }, key))
    .then(() => store('readonly', s => s.get(key)))
    .then(v => { if (mine === turn && v?.blob?.size === blob.size) paint(main, v); })
    .catch(() => {});
}
// After a reload: bring back this tool's finished file, unless the person already started something.
export async function restoreResult(main) {
  const mine = turn;
  const v = await store('readonly', s => s.get(location.pathname)).catch(() => null);
  const upload = main.querySelector('[data-step=upload]');
  if (!v?.blob?.size || Date.now() - v.at > KEEP || mine !== turn || upload.hidden || !main.isConnected) return;
  paint(main, v);
  main.querySelectorAll('[data-step]').forEach(e => (e.hidden = e.dataset.step !== 'done'));
}
