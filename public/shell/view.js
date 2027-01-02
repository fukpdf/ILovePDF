// Put the two addresses here. Their domains must also be added to frame-src in server.js.
(() => {
  const LINKS = { news: '', games: '' };
  const url = LINKS[new URLSearchParams(location.search).get('s')];
  if (!url) return;
  const frame = document.getElementById('vframe'), open = document.getElementById('vopen');
  frame.src = open.href = url;
  frame.hidden = open.hidden = false;
  document.getElementById('vmsg').hidden = true;
})();
