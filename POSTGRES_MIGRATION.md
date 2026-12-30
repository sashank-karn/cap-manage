# PostgreSQL migration worklist

Status: an isolated connection pool, migration runner, draft identity/project schemas and partial identity/project repositories exist, but the running backend still uses MongoDB and must not be pointed at a PostgreSQL URL. The draft schemas and synthetic identity/session and project membership operations passed a rolled-back check against the dedicated Neon demo database; nothing was applied persistently. The repositories are not wired to the API and do not implement complete workflows.

The new database is intended for synthetic portfolio-demo data; there is no requirement to import existing MongoDB documents or files. Keep existing MongoDB and encryption keys intact until the replacement has been tested.

## Existing persistence inventory

The following Mongoose models and their calling controllers, services, jobs and tests require replacements:

- Identity and sessions: `User`, `FacultyRequest`, `RefreshToken`, and `UserPreference`. Preserve normalized unique emails, password hashing, account lockout, role checks, verification/reset expiry, token revocation and session rotation. PostgreSQL does not provide MongoDB TTL indexes; expire tokens in queries and add a cleanup strategy.
- Projects and submissions: `Project`, `Submission`, `DocumentVersion`, `EvaluationHistory` and `FileEventLog`. Map project members and message participants to relationship tables, preserve ownership and faculty authorization, submission version ordering and encrypted-object references. Keep file encryption and object storage independent of database migration.
- Collaboration and activity: `Message`, `Notification`, `Todo` and `ActivityLog`. Replace population and array membership queries with explicit joins while preserving access restrictions, sorting and pagination.
- Reporting and requirements: `Requirement`, `ReportSchedule` and `ReportSnapshot`. Replace MongoDB aggregations and retain the `(moduleName, rawRowIndex)` uniqueness rule and owner restrictions.

Project milestones, submission versions and preferences include nested data. Design their relational mapping against actual query and update behavior, not merely field names. Model database constraints and transaction boundaries explicitly, especially concurrent submission versions, refresh-token rotation and account changes.

## Implementation and release gates

1. Add a PostgreSQL driver, a separately validated `DATABASE_URL` and versioned, repeatable schema migrations. Never log the connection string. Use TLS and least-privilege credentials.
2. Introduce PostgreSQL repositories and migrate identity/session workflows first, followed by projects, files, messaging, reports and background jobs. Preserve the API contract or update the frontend and its tests together.
3. Replace the MongoDB test harness with an isolated PostgreSQL test database. Cover role authorization, transactions, retries, token expiration, concurrency and all browser workflows. Tests must refuse to run destructive setup against the live or demo database.
4. Create a safe demo seed/reset mechanism with isolated visitors or another explicit controlled-access model, quotas and fictional records. Existing `seedDemoFixtures` is deliberately disabled in production and is not a public demo implementation.
5. Verify the Render-compatible Brevo HTTPS transport with actual staging delivery, and arrange private malware scanning. Keep production uploads fail-closed until scanning is verified.
6. Deploy to staging with provider secrets configured in dashboards, test a wake-up after idle, file upload/download, verification emails, session cookies, role permissions and reset. Only then update the deployment instructions and retire the MongoDB backend.

Do not set `NODE_ENV=development` on a public service to bypass production configuration checks. Do not commit environment files or provider secrets.
