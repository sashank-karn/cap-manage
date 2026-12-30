# CapManage

CapManage supports student capstone projects, faculty feedback, versioned submissions and administrative reporting. The current application uses a Next.js frontend, an Express API and MongoDB. The planned PostgreSQL, Cloudflare, Neon Object Storage and showcase migration is described in [ROADMAP.md](ROADMAP.md).

The [backend inventory and target contracts](BACKEND_INVENTORY.md) document the first checkpoint. The isolated [integration check](prototype/README.md) explains account setup and dummy-data verification.
The [deployment checklist](DEPLOYMENT.md) separates account-owner actions from the engineering work still required.

## Requirements

- Node.js 20.19 or newer and npm
- A running MongoDB instance
- SMTP credentials for deliverable verification and password-reset email

## Local setup

1. Copy `backend/.env.example` to `backend/.env`. Set `MONGO_URI`, unique access and refresh secrets, and a file encryption key. Generate separate secrets with a secure random generator and keep them private.
2. Optionally copy `frontend/.env.example` to `frontend/.env.local` to override the API address.
3. Run `npm install` from the repository root. The root postinstall also installs the backend and frontend dependencies.
4. Run `npm run dev`. Visit `http://localhost:3000`. The API listens on port 5000, with a health check at `/healthz` and API documentation at `/api-docs`.

CapManage sends mail as `noreply-capmanage@sashankkarn.com.np` and uses `contact@sashankkarn.com.np` for support and the default bootstrap administrator. Set `ADMIN_EMAIL`, `ADMIN_NAME` and a unique `ADMIN_PASSWORD` to create the first administrator at backend startup. Remove the password from the environment after the account has been created. Without it no admin is automatically created. Changing this setting does not rename existing accounts or change their passwords.

In development, without SMTP credentials the backend attempts to create an Ethereal test mailbox and logs preview links. This requires network access and does not deliver email to real recipients. For Brevo delivery, verify the sender and domain in Brevo, and configure `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` as the SMTP login shown in Brevo, and `SMTP_PASS` as a Brevo SMTP key (not an API key). The SMTP login can differ from the sender address. Production requires configured SMTP; test mailboxes are never used there. Set these values separately in every deployed environment's secret or configuration store. Brevo recommends using each SMTP key at least once every 90 days to avoid inactivity deactivation; periodically verify delivery and account status.

## Commands

- `npm run build` builds both applications.
- `npm test --prefix backend` runs backend Jest tests. Integration tests use an in-memory MongoDB server and may need to download a MongoDB binary.
- `npm run lint` runs both linters.
- `npm run seed` imports demo data from a workbook supplied through `EXCEL_WORKBOOK_PATH`. It creates known demo credentials and is disabled in production. Use only a disposable local database.
- For a workbook-free local demo, set `MONGO_URI` to a separate database named `capmanage_demo` (or beginning `capmanage_demo_`) and set a strong `DEMO_PASSWORD` in your local environment, then run `npm run seed:demo --prefix backend`. This creates fictional student, faculty and administrator accounts under `capmanage.example.invalid` and a sample project. The command refuses production and other database names and never changes existing demo passwords. Do not publish those accounts or use real data in the demo database.
- `npm run test:e2e --prefix frontend` runs Playwright tests after building the frontend and installing Playwright browsers.

## Data and deployment

Local development stores submission files under `backend/storage`, which is ignored by Git. Previously tracked submissions are removed from the current repository version but remain in existing Git history; removing them from the current tree does not erase that history. The API also supports private Neon Object Storage when `FILE_STORAGE_PROVIDER=neon` and the `NEON_STORAGE_*` settings are configured. It encrypts uploads before sending them to the bucket; the storage credential requires read and write scopes. A synthetic storage check has passed against the configured private Neon bucket, but the complete application still needs staging verification. Existing local files are not automatically migrated. Keep database backups, file backups and encryption keys in separate protected locations.

After configuring a separate private staging bucket, run `npm run storage:check --prefix backend`. This creates two small synthetic encrypted objects, checks upload, anonymous access, copy and download, and attempts to remove only those objects. If the process is interrupted or cleanup fails, inspect the staging bucket for leftover synthetic objects. The check does not connect to MongoDB, test malware scanning or deploy the application.

Refresh credentials use HttpOnly cookies; access tokens are held in browser memory. Production requires HTTPS and an exact `FRONTEND_BASE_URL` origin (and, if needed, explicit `CORS_ALLOWED_ORIGINS`). Serve the frontend and API on the same site where possible: browsers may block cross-site cookies. Set `CLAMAV_HOST` and optionally `CLAMAV_PORT` to a private clamd service; production uploads are rejected when scanning is unavailable. Configure a real SMTP account, persistent storage, independent database and file backups, and monitoring before accepting real data. Protect and back up the encryption key separately; losing it makes encrypted files unreadable.

The Docker Compose setup is for local development: create `backend/.env` as described above, then run `docker compose up --build` from the repository root. It starts a local MongoDB and binds the services to localhost. It is not a production deployment. The application is not yet ready for real student data: real-provider storage verification, backups, deployment access controls and an end-to-end staging verification remain necessary. The API still uses MongoDB; the Neon PostgreSQL integration is an isolated probe, not a migrated application backend. Free service limits and availability can change, so zero-cost availability for a year cannot be guaranteed.
