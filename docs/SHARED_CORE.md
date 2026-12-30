# Shared core: spec aur maujooda haalat (30 Dec 2026)

Maqsad interface hai; naya system tabhi jab maujooda hissa kaafi na ho. Status: SPEC complete; implementation sirf neeche likhi.

| Module | Interface (target) | Ab kya hai | Kami |
|---|---|---|---|
| Worker manager | `run(job, {onProgress, signal}) -> result`; job ke baad terminate; crash = `WORKER_CRASH`; concurrency = cores aur memory se | `tool.js` mein do raste (`run`, `runEngine`), `engine-worker.js`, `/workers/workerPool.js` | aik jagah nahi; main thread engines har jagah cancel nahi hote |
| Memory manager | `budget()`, `track(url/canvas/worker)`, `release()` | `BIG`, `THUMBS` (`tool.js`); `result.js` URL revoke | preview URLs/canvas ka markazi release nahi; OOM sirf message regex se |
| File validator | `problem(file) -> ''` ya message | `shell/validate.js`: khali, extension, signature, locked/old Office | MIME par bharosa nahi (jaan boojh kar); doc/xls/ppt signature nahi; structure/password engine dekhta hai |
| Progress manager | `{stage: load, parse, process, write, done, cancelled; pct}` | `bar(pct,label)`; har engine sirf pct | stages nahi |
| Error handler | `EngineError(code, recoverable)`; code se user message; log mein file ka content/naam nahi | har jagah `Error(string)`; `tool.js` catch mein regex | codes nahi |

Codes: `EMPTY, UNSUPPORTED, BAD_SIGNATURE, DAMAGED, PASSWORD, TOO_LARGE, NO_MEMORY, WORKER_CRASH, BROWSER, EXPORT, CANCELLED, INTERNAL`.

Migration: har engine par kaam karte waqt sirf usi ko core par lao; har qadam par e2e. UI aur flow nahi badalte.
