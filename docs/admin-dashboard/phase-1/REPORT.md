# Phase 1 Acceptance Report
Verified locally (`wrangler dev`, local D1, headless Chromium). **Not deployed; not verified on real Cloudflare.**

## Flow
Password → authenticator code (or recovery code) → dashboard. New accounts: password → QR enrolment → recovery codes → own password. Sensitive changes ask for password + code again (valid 5 minutes).

## Design
- Passwords: scrypt (N=2^15, r=8, p=3), `node:crypto`. TOTP: `otpauth`. QR: `qrcode-generator`.
- Secrets: AES-256-GCM envelope, versioned `KEK_n` Worker secrets, record context authenticated. Sessions and recovery codes stored as hashes.
- RBAC: one role per account, `module.action` permissions, deny by default, checked on server. Custom roles.
- Audit: append-only table (triggers). Old `audit` table is kept; new events go to `admin_audit_logs`.
- New tables: admin_users, admin_roles, admin_mfa, admin_recovery_codes, admin_sessions, admin_webauthn_credentials, admin_audit_logs, admin_settings, admin_secrets. Additive only. Rollback: revert the merge; new tables can stay unused.
- Differences from Phase 0: role permissions are stored as JSON instead of join tables; scrypt chosen over Argon2id (native in Workers).
- The single owner login from Worker secrets is replaced by the one-time bootstrap.

## Status
| Item | Status |
|---|---|
| Dashboard layout, navigation, dark/light, mobile | COMPLETED & VERIFIED locally |
| Bootstrap, login, TOTP, recovery codes | COMPLETED & VERIFIED locally |
| Passkeys (second factor after password) | COMPLETED & VERIFIED with a virtual authenticator; real phones and security keys NEED VERIFICATION |
| Trusted devices, new-device alerts | COMPLETED & VERIFIED locally |
| Roles, including custom role edit/delete | COMPLETED & VERIFIED locally |
| Sessions, audit log, encryption service | COMPLETED & VERIFIED locally |
| Settings save, content, announcement, ads, tool switches, inbox, backup buttons | COMPLETED & VERIFIED locally (main paths) |
| Email alerts | IMPLEMENTED; tested against a fake mail service, real delivery NEEDS VERIFICATION |
| End-to-end and UI tests in the repository | COMPLETED |
| Route overlap with the queue Worker | RESOLVED: dashboard API moved to /admin/api/* |
| Cloudflare staging deployment, password hashing check on the Free plan (Durable Object) | BLOCKED: needs owner's Cloudflare account |

## Tests
`npm test`, `npm run test:e2e`, `npm run test:ui`. PDF tools were not re-tested; no files outside `admin/` and `docs/` changed.
