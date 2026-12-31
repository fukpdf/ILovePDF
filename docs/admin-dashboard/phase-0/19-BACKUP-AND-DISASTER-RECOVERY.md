# Backup and Recovery
Daily D1 export to private R2, plus D1 Time Travel; content, tool and AI config revisions (no plaintext secrets); KEK kept in an offline copy, otherwise encrypted data cannot be restored. Monthly restore test into a scratch database. Targets to agree: RPO 24 h, RTO 4 h. Deploy and rollback through protected GitHub environments with approval and fresh MFA.
Notifications (email): security, API, AI budget, storage, processing failures, scheduled reports, backup, deploy. Trigger → condition → action, with cooldown.
