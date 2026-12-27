// The one download page behaviour for every tool. Native wrappers (Android, iOS, desktop) may set
// window.AppPlatform = { save(blob, name), share(blob, name) } to replace the browser defaults.
let url = null, current = null;
export function clearResult() { if (url) URL.revokeObjectURL(url); url = current = null; }
export function showResult(main, { blob, name, detail = '' }) {
  clearResult();
  current = { blob, name }; url = URL.createObjectURL(blob);
  scrollTo(0, 0);
  const kb = blob.size / 1024, link = main.querySelector('.dl'), share = main.querySelector('.share');
  link.href = url; link.download = name;
  main.querySelector('.info').textContent = [name, kb < 1024 ? Math.max(1, Math.round(kb)) + ' KB' : (kb / 1024).toFixed(2) + ' MB', detail].filter(Boolean).join(' · ');
  const file = () => new File([blob], name, { type: blob.type });
  share.hidden = !(window.AppPlatform?.share || navigator.canShare?.({ files: [file()] }));
  share.onclick = () => (window.AppPlatform?.share ? window.AppPlatform.share(blob, name) : navigator.share({ files: [file()] }).catch(() => {}));
  link.onclick = e => { if (window.AppPlatform?.save && current) { e.preventDefault(); window.AppPlatform.save(current.blob, current.name); } };
}
