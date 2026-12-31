# Audit and Approvals
Existing: append-only triggers on `audit` (Code); the Cloudflare account owner can still alter the database.
Event: id, admin, type, time, target, result, safe metadata. Add hash chain and periodic R2 export with object lock. Never log passwords, OTPs, recovery codes or keys.
| Action | Requirement |
|---|---|
| Content edit | none |
| Delete, publish legal pages | confirm |
| Password, API key, payment, infrastructure | password + fresh MFA |
| Disable MFA, new Super Admin, security policy, destructive ops | above + second admin |
With only one admin, use a 24 h delay with email cancel instead of dual control. Approval binds to the exact payload, expires, and cannot be self-approved.
