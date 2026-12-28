# CapManage

CapManage supports student capstone projects, faculty feedback, versioned submissions and administrative reporting. The current application uses a Next.js frontend, an Express API and MongoDB. The planned PostgreSQL, Cloudflare, Neon Object Storage and showcase migration is described in [ROADMAP.md](ROADMAP.md).

The [backend inventory and target contracts](BACKEND_INVENTORY.md) document the first checkpoint. The isolated [integration check](prototype/README.md) explains account setup and dummy-data verification.

## Requirements

- Node.js 20 and npm
- A running MongoDB instance
- SMTP credentials for deliverable verification and password-reset email

## Local setup

1. Copy `backend/.env.example` to `backend/.env`. Set `MONGO_URI`, unique access and refresh secrets, and a file encryption key. Generate separate secrets with a secure random generator and keep them private.
2. Optionally copy `frontend/.env.example` to `frontend/.env.local` to override the API address.
3. Run `npm install` from the repository root. The root postinstall also installs the backend and frontend dependencies.
4. Run `npm run dev`. Visit `http://localhost:3000`. The API listens on port 5000, with a health check at `/healthz` and API documentation at `/api-docs`.

Set `ADMIN_EMAIL`, `ADMIN_NAME` and a unique `ADMIN_PASSWORD` in `backend/.env` to create the first administrator at backend startup. Remove the password from the environment after the account has been created. Without it no admin is automatically created. Existing admin passwords are not changed by this setting.

Without SMTP credentials the backend attempts to create an Ethereal test mailbox and logs preview links. This requires network access and does not deliver email to real recipients. Use configured SMTP for real email.

## Commands

- `npm run build` builds both applications.
- `npm test --prefix backend` runs backend Jest tests. Integration tests use an in-memory MongoDB server and may need to download a MongoDB binary.
- `npm run lint` runs both linters.
- `npm run seed` imports demo data from a workbook supplied through `EXCEL_WORKBOOK_PATH`. It creates known demo credentials and is disabled in production. Use only a disposable local database.
- `npm run test:e2e --prefix frontend` runs Playwright tests after building the frontend and installing Playwright browsers.

## Data and deployment

Submission files currently live under `backend/storage`. This directory is ignored for new files, but Git continues tracking files already committed. Review and migrate existing data before removing it from version control. Keep database backups and encryption keys in separate protected locations.

The supplied Docker Compose setup is developmental and requires its own configuration and build-context corrections before use. The application is not yet ready for real student data: session storage, file scanning, backups and deployment access controls require the work in the roadmap. Neon integrations are limited to an isolated, unverified staging probe.
