# Future apps (Android, iOS, macOS, Windows)

Ready now
- One download page (`donePage` in scripts/build-shell-pages.cjs + public/shell/result.js).
- `window.AppPlatform = { save(blob, name), share(blob, name) }`: a native wrapper sets this; the web uses browser defaults.
- `public/shell/tools.json`: tool id, name, category, URL, accepted files (generated).
- Web manifest linked on every shared page; libraries are self-hosted; files are processed on the device.

Still to do before shipping an app (none of this is built or tested)
- Android/iOS: wrap with Capacitor; implement AppPlatform with its file and share plugins.
- macOS/Windows: wrap with Tauri or similar; implement AppPlatform.save.
- Offline use needs a service worker that caches public/shell and public/vendor.
- Store icons, splash screens, privacy declarations; test large files inside each WebView.

Not added: QR or link sharing, because it needs the file uploaded to a server.
