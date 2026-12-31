# Encryption and Secrets
| Data | Protection |
|---|---|
| Password | Argon2id or scrypt preferred; check Workers CPU limits before choosing. PBKDF2 only with a documented cost |
| TOTP seed, AI/payment keys | AES-256-GCM envelope encryption in D1 |
| Master key (KEK) | Worker secret, versioned; never in D1 or Git |
| Session token, recovery codes | Store hashes only |
| Public config | Plain |
Each record: ciphertext, random 96-bit IV, wrapped data key, key version; record id as additional authenticated data. Rotation: add KEK v2, rewrap data keys, retire v1. UI shows last 4 characters only; keys are write-only. Delete removes the ciphertext; also revoke at the provider, since old backups may still hold it.
Transport: HTTPS, TLS 1.2 minimum, prefer 1.3, HSTS after checking all subdomains. Current Cloudflare zone settings: unverified. Worker secrets are not a general database.
