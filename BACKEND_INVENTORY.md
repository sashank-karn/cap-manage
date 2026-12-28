# Backend checkpoint

> The target budget is ₹0. Neon Object Storage on the Free plan is the candidate replacement for the original Drive plan, within provider quotas. The isolated integration proof has not been deployed.

This inventory describes the existing Express/MongoDB implementation. The Worker integration probe and future API contracts are separate from the current app. Never use the probe for actual student records.

## Route inventory

All API paths start with `/api/v1`. `GET /healthz`, `GET /storage/health` and `/api-docs` are outside that prefix.

| Prefix | Routes | Present guard and purpose |
| --- | --- | --- |
| `/auth` | POST `/register/student`, `/register/faculty`, `/verify-email`, `/login`, `/refresh`, `/logout`, `/password/request-reset`, `/password/reset` | Public authentication and recovery. |
| `/auth` | GET `/me`, GET `/faculty/requests`, PATCH `/faculty/requests/:id` | Session introspection; requests require admin. |
| `/admin` | GET/POST `/users`, PATCH/DELETE `/users/:id`, POST `/users/:id/activate`, `/deactivate`, `/resend-password-setup`, `/resend-verification` | Authenticated admin account management. |
| `/admin` | GET `/activities`, `/reports/summary`, `/reports/summary.pdf`, `/reports/summary.xlsx`, `/reports/users.xlsx`, `/reports/evaluations.xlsx`, `/reports/evaluations/stats`, `/reports/evaluations/stats.xlsx`, `/file-events`, `/file-events.xlsx`, `/file-events.csv` | Admin monitoring and reports. |
| `/admin` | GET/POST `/reports/schedules`, DELETE `/reports/schedules/:id` | Admin report schedules. |
| `/student` | GET `/dashboard/snapshot`, GET/POST `/todos`, PATCH/DELETE `/todos/:id`, GET `/notifications`, POST `/notifications/:id/read`, GET/POST `/messages`, GET/POST `/preferences/dashboard` | Authenticated user, with records filtered by user in controllers. Student role is not uniformly enforced. |
| `/student` | POST `/submissions/upload`, GET `/submissions/versions`, GET `/submissions/:id/versions/:version/download` and `/preview`, POST `/submissions/:id/versions/:version/restore`, POST `/projects/milestones/complete` | Membership or submission-owner/supervisor checks in controllers. Faculty clients also use the download routes. |
| `/student` | GET `/evaluations`, `/evaluations/:id/history`, `/reports/submissions/timeline` with optional `.csv`, `.xlsx` or `.pdf` | Authenticated student data and exports. |
| `/faculty` | GET `/submissions`, POST `/submissions/:id/evaluate`, GET `/submissions/:id/history`, `/submissions/:id/versions`, POST `/submissions/:id/versions/:version/restore` | Authenticated faculty; controller checks supervising project ownership. |
| `/faculty` | GET `/notifications`, POST `/notifications/:id/read`, GET/POST `/preferences/notifications`, POST `/preferences/notifications/mute` and `/unmute` | Faculty notification preferences. |
| `/faculty` | GET `/reports/progress`, `/reports/progress.xlsx`, `/reports/trends`, GET/POST `/reports/schedules`, DELETE `/reports/schedules/:id` | Faculty reporting. |
| `/projects` | GET/POST `/faculty/projects`, PATCH `/faculty/projects/:id/members`, GET `/student/projects` | Faculty role and ownership for management; authenticated users list their own student projects. |
| `/messages` | GET/POST `/` | Authenticated; project membership and message participation checked by controller. |

## Data classification

| Data | Source and classification | Migration handling |
| --- | --- | --- |
| User, FacultyRequest, RefreshToken | Live account and session data if a user registered or an admin created the account. Seeded users have `metadata.seeded`; demo seed has known passwords. A marker is not proof that other users are real. | Treat unverified records as sensitive. Do not migrate refresh tokens. Reset demo credentials and obtain an owner-approved export. |
| Project, Submission, EvaluationHistory, DocumentVersion | May contain academic records. Seeded project uses a sample description. Tests create isolated in-memory records. | Preserve source IDs, membership, version and approval relationships. Verify ownership, file checksums and counts with the owner before cutover. |
| Message, Todo, Notification, UserPreference, ActivityLog, FileEventLog | Potentially personal, operational and audit data; classification cannot be established from the schema or filename. | Review retention and obtain owner approval before importing, exporting or deleting. |
| Requirement, ReportSnapshot, ReportSchedule | Requirements were imported from a workbook; snapshots and schedules may contain user data and recipients. | Classify with an owner. Do not send scheduled reports from staging. |
| `backend/storage/submissions` and tracked backups | Encrypted files and paths exist in Git history; their authenticity and ownership are unknown. Some previously tracked backup files are already deleted in the worktree. | Preserve remaining files, keys and database metadata. A filename does not establish that a record is demo data. Reconcile before migration. |
| Test fixtures | Jest and Playwright synthetic data; demo seed creates known accounts and is production-disabled. | Use isolated databases and non-sensitive dummy files only. |

## Target permission matrix

These are the target rules. An admin operates within an institution boundary once tenancy exists. Each operation also checks current account status. Current routes do not yet implement all target rules.

| Resource / action | Anonymous | Student | Supervising faculty | Admin |
| --- | --- | --- | --- | --- |
| Register, sign in, request recovery | Yes | Yes | Yes | Yes |
| Own account, sessions, notifications | No | Own | Own | Own |
| Faculty approval and user management | No | No | No | Institution |
| Project and milestones | No | Read current membership | Create and manage assigned project | Institution oversight |
| Upload, read and restore submission | No | Own submission in current project | Read and restore assigned project | Only with explicit audited support policy |
| Evaluate and approve version | No | Read own feedback | Assigned project | Oversight, no implicit grading |
| Project discussion | No | Current participant | Current participant | No implicit access |
| Showcase draft and consent | No | Own team's authorized draft and own consent | Review assigned project | Moderation |
| Published showcase | Approved public page or holder of unlisted URL | Same | Same | Same |
| Private audit/export | No | Own export as supported | Assigned project | Institution, audited |

## Proposed API contracts

These are the shared target contract for implementation and frontend review, not a claim that current Express endpoints conform.

- Session: same-origin secure, HttpOnly cookies. `POST /api/v1/session` creates a session; `GET /api/v1/session` returns allowed user fields; `DELETE /api/v1/session` revokes it. State-changing cookie requests validate origin and use CSRF protection. Session expiry and account deactivation return 401; an authenticated but unauthorized request returns 403. Resetting a password revokes sessions. Decide session TTL and provider during implementation and test rotation/concurrent refresh.
- JSON success: `{ "data": ... }`. Error: `{ "error": { "code": "FORBIDDEN", "message": "Access denied", "requestId": "..." } }`. Use 400 invalid input, 401 unauthenticated, 403 forbidden, 404 absent, 409 conflict, 413 too large, 429 rate limit and 503 dependency unavailable. Never return secrets, stack traces or private file paths. Attach request IDs to server logs.
- Lists: `GET ...?limit=20&cursor=...`, default 20 and maximum 100. Response `{ "data": [...], "page": { "nextCursor": null } }`. Opaque cursor follows stable descending `(createdAt,id)` order, bound to filter and authorization context. Current APIs use mixed pagination and need migration.
- Upload: authenticated `POST /api/v1/projects/:projectId/milestones/:milestoneId/submissions` with multipart `file` and `Idempotency-Key`. Return 202 with `{ "data": { "submissionId": "...", "versionId": "...", "status": "scanning" } }`. Poll the submission for `scanning`, `ready` or `rejected`. A repeat key for the same user and content returns the same result; a different payload returns 409. Determine size and file types after the Worker/scanner proof. Never make scanning failures downloadable. Bind evaluation to `versionId`.

## Evidence needed for this checkpoint

The local proof is in `prototype/`. Use only the dummy database row and private object specified in its README. Deployment and an idle-time return test require Cloudflare and Neon accounts. Verify the security and free-tier limits in those accounts. See [Neon connection guidance](https://neon.com/docs/connect/choose-connection) and [Neon storage](https://neon.com/docs/storage/overview).
