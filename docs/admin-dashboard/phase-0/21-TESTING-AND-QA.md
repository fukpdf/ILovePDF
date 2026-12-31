# Testing
| ID | Test | Pass when |
|---|---|---|
| F1 | Edit, preview, publish, rollback | Old content returns |
| F2 | Tool override, AI config | Saved and applied |
| A1 | Wrong password / OTP / reused OTP | 401, logged |
| A2 | Recovery code twice | second fails |
| A3 | Expired or revoked session | 401 |
| A4 | Passkey login | works, wrong origin fails |
| S1 | Every admin route without login | 401/403 |
| S2 | Lower role calls higher API | 403 |
| S3 | CSRF, XSS, SQLi, SSRF, rate bypass, hijack | blocked |
| S4 | Search bundle and logs for secrets | none |
| E1 | Key rotation | old and new records decrypt |
| O1 | Restore, deploy, rollback, error recovery | succeeds in staging |
Also: CI step that imports `server.js`, or remove the unused server.
