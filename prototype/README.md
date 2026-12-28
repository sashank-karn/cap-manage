# Free staging integration check

This isolated Cloudflare Worker reads a dummy PostgreSQL row and a private Neon Object Storage object. It does not implement CapManage authentication or submissions. Use only synthetic data.

## Accounts and fixtures

1. Create a Cloudflare account on the Workers Free plan and a Neon account on the Free plan using your personal Gmail address. Keep both accounts on their Free plans; do not enable paid features. Create the Neon project in AWS Asia Pacific (Singapore) (`aws-ap-southeast-1`), a supported Object Storage region. See [Neon regions](https://neon.com/docs/introduction/regions).
2. In the Neon SQL editor run:

   ```sql
   CREATE TABLE IF NOT EXISTS checkpoint_fixture (
     id integer PRIMARY KEY CHECK (id = 1),
     message text NOT NULL
   );
   INSERT INTO checkpoint_fixture (id, message)
   VALUES (1, 'CapManage staging fixture')
   ON CONFLICT (id) DO UPDATE SET message = EXCLUDED.message;
   ```

3. Follow the [Neon Object Storage quickstart](https://neon.com/docs/storage/get-started) to create a **private** staging bucket called `capmanage-checkpoint`. Create a plain UTF-8 object named `checkpoint-fixture.txt` containing `CapManage staging fixture` followed by one LF newline (26 bytes). Use a temporary `storage:write` credential to upload it, then revoke that credential. A bucket is private by default; verify its access level in the console.
4. Create a separate branch-scoped credential with only `storage:read` in Neon Settings → Credentials. Copy the storage endpoint and region from the Neon console's Connect → Storage details, and keep those plus the credential's token ID and S3 secret private. Obtain the Postgres connection string from Connect. See [Neon storage authentication](https://neon.com/docs/storage/authentication).

## Local setup

With Node.js 20 or later installed, run `npm ci` in this directory. Copy `.dev.vars.example` to `.dev.vars` and fill in the private database and storage credentials. Create a unique random `PROBE_SECRET` at least 32 characters long. The endpoint must be HTTPS under `neon.tech`. Do not commit `.dev.vars` or share its contents. Run `npm run check`, `npm test`, and `npm run dev`.

`GET /healthz` reports whether the Worker is running without waking the database. `GET /probe` requires an `Authorization: Bearer <PROBE_SECRET>` header and returns `{ "database": true, "storage": true }` when both dummy reads succeed. Use an API client to set the header and keep the value out of URLs, logs and screenshots. Errors return 503 without credentials or underlying details.

## Staying at ₹0

The current provider limits are allowances, not a promise of continuous availability. Neon Free includes 5 GB of Object Storage per project, 1 GB of Postgres storage per project, 100 compute-hours per project per month, and 5 GB of public network transfer per project per month shared across Postgres, Object Storage and Functions. Free compute scales to zero after five minutes idle. Cloudflare Workers Free includes up to 100,000 requests per day and 10 ms CPU per request. Keep usage within these limits and do not upgrade or enable paid services; a provider can change its plans, so check the linked [Neon plan limits](https://neon.com/docs/introduction/plans) and [Workers pricing and limits](https://developers.cloudflare.com/workers/platform/pricing/) before deployment. Neon Free has no uptime SLA, and this prototype is not a suitable store for irreplaceable files without independent backups.

## Deploy and verify

1. Run `npx wrangler login`. Add `DATABASE_URL`, `PROBE_SECRET`, `NEON_STORAGE_ENDPOINT`, `NEON_STORAGE_REGION`, `NEON_STORAGE_BUCKET`, `NEON_STORAGE_ACCESS_KEY` and `NEON_STORAGE_SECRET_KEY` using `npx wrangler secret put <NAME>`. Paste each value at the interactive prompt. Do not place secrets in commands or chat.
2. Run `npm run deploy`. Check `/healthz`, verify `/probe` returns 401 without the secret, and then confirm the authorized probe returns 200 with both flags true. Confirm the object is inaccessible anonymously.
3. Stop requests to `/probe`. After Neon's compute has scaled to zero, confirm this in the console and request `/probe` again. Record the idle interval, latency and response. A second developer should clone the same revision, run `npm ci`, `npm run check` and `npm test`, then repeat the staging check.

The probe is not the full staging application. The returning-user requirement remains open until a deployed frontend and application login have passed the same idle-time test. Monitor usage and retain independent backups of any important data.
