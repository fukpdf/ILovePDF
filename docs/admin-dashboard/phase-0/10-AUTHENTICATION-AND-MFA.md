# Authentication and MFA
## Before Phase 1
Good: TOTP (RFC 6238), a code works once, `__Host-` HttpOnly Secure SameSite=Strict cookie, sign out everywhere.
Gaps: one shared admin; password and TOTP seed are fixed Worker secrets; no enrolment QR, recovery codes or passkeys; login limit is **global**, so a stranger making 10 attempts locks the owner out for 15 minutes.
## Target (Phase 1 added accounts, recovery codes, per-address limits; passkeys and QR pending)
Per-admin accounts; passkeys/security keys preferred; TOTP supported (Google, Microsoft, Authy-compatible); 10 one-time recovery codes; enrolment activates only after a valid code; re-enrolment needs fresh MFA; limits per IP and account with progressive delay plus Turnstile; email OTP only as a separately enabled recovery step.
Recovery: recovery code, or second Super Admin, or a documented offline procedure by the Cloudflare account owner with notification and audit. Never a hidden bypass; MFA must be re-enrolled, not switched off.
