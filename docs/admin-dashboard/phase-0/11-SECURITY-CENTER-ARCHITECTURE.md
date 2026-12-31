# Security Center
Panels: status, MFA, sessions, devices, login history, failures, events, secret age, encryption key version, approvals, recovery, permissions.
No invented score. Show measurable checks: all admins have MFA · 2+ recovery methods · no secret older than policy · last backup restore test date · repo private.
Protection: per-IP and per-account throttling, Turnstile, WAF rate rule for `/api/*`, alerts for new device and repeated failures, CSP with nonce, Origin check on writes.
