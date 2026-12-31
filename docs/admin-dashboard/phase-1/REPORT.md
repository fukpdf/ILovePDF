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
| Dashboard layout, navigation, dark/light, mobile/tablet | COMPLETED & VERIFIED |
| Bootstrap, login, TOTP, recovery codes | COMPLETED & VERIFIED |
| Roles, administrator management, last Super Admin guard | COMPLETED & VERIFIED |
| Sessions, revoke, idle expiry, password-change invalidation | COMPLETED & VERIFIED |
| Audit log with filters and pages | COMPLETED & VERIFIED |
| Encryption and secret service (no UI yet) | COMPLETED & VERIFIED (unit tests) |
| Global settings (English only) | COMPLETED & VERIFIED for page load and permissions; saving in the UI NEEDS VERIFICATION |
| Custom roles | PARTIALLY: create and assign; no edit or delete |
| Notifications | PARTIALLY: in-dashboard bell only, no email |
| Trusted devices, new-device alerts | NOT IMPLEMENTED |
| Passkeys / WebAuthn | NOT IMPLEMENTED (table only) |
| Existing content, ads, announcement, inbox, tools, backup screens | NEEDS VERIFICATION: render and main APIs tested, not every button |
| Public website and PDF tools | No files changed outside `admin/` and `docs/`; public admin-Worker endpoints tested; PDF tools not re-tested |
| Real Cloudflare deployment | BLOCKED: needs owner setup |

## Tests
`npm test` (encryption and secret store). A separate local end-to-end run: 55 checks passed (auth, MFA, replay, rate limits, CSRF origin, RBAC, escalation, sessions, audit, public endpoints).

## Limits and remaining risks
- Workers free plan CPU limit is too low for password hashing.
- Login throttling is per address; no Turnstile yet.
- The Cloudflare account owner can still alter the database.
- No audit retention policy; admin tables are not in the manual backup.
