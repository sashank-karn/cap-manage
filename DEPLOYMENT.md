# Deployment and ownership checklist

CapManage is not yet approved for real student records. The current API uses MongoDB; it supports private Neon Object Storage for encrypted files, but that integration has not been verified against a real bucket. The Cloudflare/Neon PostgreSQL code under `prototype` is an isolated integration check, not the application backend. Deploying that probe does not deploy CapManage.

## Before a staging deployment

Both maintainers should have their own access to the project repository and hosting accounts, with two-factor authentication and recovery methods. Never commit secrets or send passwords, tokens or private keys in chat.

The account owner needs to:

1. Create free Cloudflare and Neon accounts and retain the recovery details. Do not enable a paid plan or enter billing details unless you explicitly choose to do so.
2. In Brevo, verify `noreply-capmanage@sashankkarn.com.np` as a sender and authenticate `sashankkarn.com.np`. Ensure `contact@sashankkarn.com.np` can receive support and administrator mail. Set `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` to the Brevo SMTP login and `SMTP_PASS` to a Brevo SMTP key. Keep the key in the hosting provider's secret store; it is not the Brevo API key. Test delivery periodically: Brevo recommends using each SMTP key at least once every 90 days to avoid inactivity deactivation.
3. Decide where private files and independent backups will live and who can recover them. A personal Google Drive integration would require an OAuth flow on behalf of its owner; a service account cannot own files in a personal Drive. The app does not currently implement that integration. Keep it private and test access revocation and recovery if chosen.
4. Provide access to the hosting dashboards through their normal invitation or sign-in flows. Keep production secrets inside the providers' secret stores, not Git or chat.

## Engineering release gates

- Complete the API and database migration to the selected hosting stack, including data reconciliation and rollback if existing data must be kept. Provision a staging database containing synthetic records only.
- Configure a private Neon bucket with branch-scoped read/write credentials, `FILE_STORAGE_PROVIDER=neon` and the `NEON_STORAGE_*` values from the backend environment example. Verify encrypted upload, download, restoration, cleanup and failure behavior against the real service, including after an API restart. Migrate and reconcile any existing local files before switching. Add quotas, independent backup and restore, and upload recovery; production rejects local-only storage. Downloads authenticate each file before sending it and buffer up to the 50 MiB upload limit, so test concurrent downloads against the host's memory limit.
- Provision a private malware scanner or disable uploads. In the current API, `CLAMAV_HOST` is required for successful production uploads; a missing or failed scan rejects the upload.
- Configure HTTPS, exact frontend origin, separate random access and refresh secrets, the file encryption key and working SMTP. Back up the encryption key separately from the files. `FRONTEND_BASE_URL` must be an HTTPS origin without a trailing slash. Set the frontend API base URL to the deployed API, preferably behind same-origin routing. Test cookies in the target browser and host configuration.
- Repeat the dependency audit and verify the upgraded MongoDB driver and spreadsheet dependencies in the target deployment. Run the repository checks and role-based browser tests, and fix failures. Exercise registration, verification, recovery, login and logout, role permissions, all submission paths, rejected files and error cases. No check should use real student records.
- Configure monitoring, quota alerts, two maintainers, database and object backups, restore tests, release rollback and an account-recovery procedure. Rehearse a return after idle time and an isolated restore.

Only accept real records after both maintainers complete the staging rehearsal and the data owner approves the privacy and retention arrangements. Free-tier quotas, provider availability and policy may change; a free service cannot guarantee a year of uninterrupted operation.
