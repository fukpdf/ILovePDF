# Local-only architecture

## Rules
1. User files never leave the device. No upload, no server fallback.
2. Code for a tool downloads only when it is needed.
3. Heavy work runs in Web Workers, never on the main thread.

## Flow
Home (tool cards + links only) -> tool page (shared header, footer, upload UI)
-> file selected: progress bar starts and the engine downloads in parallel
-> process in worker -> download page -> terminate worker, revoke blob URLs, drop buffers.

## Runtime
- Worker pool sized from `navigator.hardwareConcurrency` / `deviceMemory`; 1 on low-end devices.
- Transfer `ArrayBuffer`s (no copies); chain workers for multi-step jobs.
- Stream and chunk where the format allows (page rendering, images). Libraries such as
  pdf-lib need the whole file in memory, so there is no unlimited file size.
- Terminating a worker is what releases its code and memory. Scripts loaded on the
  main thread cannot be unloaded, so engines must live in workers.

## Phases
1. Security: no uploads, no private data in git. (this branch)
2. Base: tool registry, lazy loader, worker pool, lifecycle and cleanup.
3. Move tools into workers one by one, testing each.
4. Site speed: shell, routing, prefetch of related links.

## Open items
- `translate` sends document text to api.mymemory.translated.net.
- `word-to-excel` is configured but has no browser handler.
- `server.js`, `routes/`, `uploads` handling still exist; remove after checking accounts/admin/blog needs.
- Database is still in git history; `npm audit` issues are not fixed.
