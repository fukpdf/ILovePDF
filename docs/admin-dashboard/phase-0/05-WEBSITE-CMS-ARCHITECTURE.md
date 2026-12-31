# Website CMS
Reuse the `pages(path, draft, live)` table and HTML rewrite in `admin/src/more.js`.
```mermaid
stateDiagram-v2
 [*] --> Draft
 Draft --> Preview
 Preview --> Draft
 Preview --> Published
 Published --> Archived: newer publish
 Archived --> Published: rollback
```
Add: `content_revisions` (immutable), signed preview URL, image upload to R2 with type and size checks, sanitised rich text (allow-list), block editor for homepage sections, drag to reorder tool cards. Layout or new-component changes still need a developer. The current public branding is the design source; do not restyle it.
**Acceptance:** edit heading, preview, publish, roll back, with no code change.
