// Ends the opening screen: the name glides into the header logo while the page rises in.
(() => {
  const root = document.documentElement, splash = document.getElementById('splash');
  if (!splash || !root.classList.contains('intro')) return splash?.remove();
  try { sessionStorage.setItem('intro', '1'); } catch (e) {}
  let done = false;
  const finish = () => {
    if (done) return; done = true;
    const word = splash.querySelector('.word'), logo = document.querySelector('.top .logo');
    const a = word.getBoundingClientRect(), b = logo?.getBoundingClientRect();
    const ease = 'cubic-bezier(.7,0,.2,1)', opts = { duration: 700, easing: ease, fill: 'forwards' };
    root.classList.add('reveal');
    if (b && word.animate) {
      word.style.transformOrigin = '0 0';
      word.animate([{ transform: 'none' }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width})` }], opts);
      splash.querySelectorAll('.stage,.track').forEach(e => e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }));
      splash.animate([{ backgroundColor: '#ffffff' }, { backgroundColor: 'rgba(255,255,255,0)' }], opts);
    }
    setTimeout(() => { splash.remove(); root.classList.remove('intro', 'reveal'); }, 720);
  };
  setTimeout(finish, Math.max(0, 3750 - performance.now()));
  splash.addEventListener('click', finish);
})();
