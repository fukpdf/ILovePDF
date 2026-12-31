// The homepage is generated with the other shared-layout pages (writes public/index.html).
await import('./build-shell-pages.cjs');
await import('./strip-extras.cjs');
await import('./seo.cjs');
await import('./page-design.cjs');
