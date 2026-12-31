# Feature Inventory
## A. Existing and working (verified)
- Public homepage with tool list (live fetch). Individual tools were **not** tested.
- `admin/` Worker, run locally: password + TOTP login, Overview screen, Tools screen.

## B. Existing but incomplete
| Feature | Gap |
|---|---|
| `admin/` Worker: Content, Ads, Backup, Announcement, Inbox, Audit | Code present, not exercised; `database_id` is a placeholder and routes are commented out |
| Express admin (`routes/admin*.js`, `public/admin/`): blog, flags, media, analytics, backup | Server does not start; routes misprefixed |
| User accounts (email + Google) | Needs the Node server or another backend |

## C. Not developed
RBAC and multiple admins · recovery codes · passkeys · session/device list · dual approval · AI Control Center, model and prompt registries · AI admin assistant · visual builder · revision history with rollback · SEO center · infrastructure dashboard · notification/automation center · monetisation beyond ad slots.
