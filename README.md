# TokenCare — Clinic Queue Management (MongoDB)

Formerly ClinicFlow. Existing deployment URLs, QR codes, account cookies, storage keys, environment variable names and mobile application IDs are preserved for backwards compatibility.

Next.js + TypeScript web interface, Node.js 24 API, MongoDB + Mongoose database and Flutter Android/iOS staff app. Razorpay payment functionality is preserved (merchant credentials are not included). All runtime records live in MongoDB; there is no SQLite runtime, D1 binding, or mixed database.

## Project structure

```
ClinicFlow_MongoDB/
  web/
    app/              Next.js pages
    components/       shared web UI
    api/dispatch.mjs  Vercel Node function bridge
    worker/api.mjs    shared API, authorization, queue, billing and push
    worker/web/       stylesheet, QR and service-worker assets
    server/
      models.mjs      Mongoose schemas and index definitions
      database.mjs    repository, transaction and connection layer
      config.mjs      environment validation
      owner.mjs       initial owner creation
      index.mjs       standalone Node server
      http.mjs        HTTP bridge
    scripts/          environment initialization, DB and builds
    tests/            API, real replica-set, schema and Vercel-handler tests
    vercel.json       Vercel build and routing
    dist/server/      prebuilt API + web assets
    .env.example      server-only credentials template
    package.json
    package-lock.json
  mobile/
    lib/              Flutter UI and API client
    test/
    bootstrap.py      generates Android and iOS native runners
  deploy/             Nginx/systemd examples for optional VPS
  docs/               credentials, QA, migration and deploy instructions
```

## Run locally (Windows / macOS / Linux)

Use Node.js 24, npm and MongoDB Atlas or a **replica set**. A standalone MongoDB server is not sufficient for queue and entitlement transactions.

One-time install (PowerShell):
```powershell
cd web
$env:MONGOMS_DISABLE_POSTINSTALL="1"
npm ci
```
A normal local npm install or npm ci creates .env from .env.example automatically, only if it is missing. Existing .env files are never overwritten. On macOS/Linux, use `MONGOMS_DISABLE_POSTINSTALL=1 npm ci`. CI/production installs skip template creation; npm run dev also has the missing-file fallback.

Edit private `web/.env` (never commit):
```dotenv
PUBLIC_ORIGIN=http://localhost:4000
PORT=4000
OWNER_EMAIL=your-owner-email@example.com
OWNER_INITIAL_PASSWORD=your-unique-local-password
MONGODB_URI=YOUR_MONGODB_CONNECTION_STRING
MONGODB_DB=clinicflow_dev
```
On a new, empty development database, `npm run dev` generates missing encryption and Web Push keys, initializes MongoDB collections/indexes, creates the first owner and clears OWNER_INITIAL_PASSWORD from .env after creation. Local testing accepts a password of 8–128 characters; prefer a longer password. Existing accounts and keys are never overwritten. Preserve the existing .env keys and owner email when updating an existing installation, and use a separate development MongoDB database, never real patient data. The existing owner password stays unchanged if you edit OWNER_INITIAL_PASSWORD later.

Start with the same command every time:
```bash
npm run dev
```
Open the exact configured PUBLIC_ORIGIN, e.g. http://localhost:4000. The first run builds the frontend/API, and later runs reuse an unchanged build. It binds only to loopback and uses a separate local HTTP session cookie. Sign in as owner via http://localhost:4000/login?next=%2Fsuper-admin. Super Admin is only accessible to the configured owner; clinic accounts cannot enter it. The normal production start command and Vercel require HTTPS. The mobile app still needs a reachable HTTPS deployment.

## Production preparation (manual, secure deployment)

Set a fixed HTTPS PUBLIC_ORIGIN, production database and separate keys. Use `npm run init:env` before installing dependencies when creating a new private production environment, or provision the credentials through your hosting platform. The local install hook skips CI/production. Never regenerate existing account encryption or VAPID keys. The script defaults to local development settings, so change those for production. Keep OWNER_INITIAL_PASSWORD out of deployment configuration. If you want real payments, configure all three merchant keys using your own Razorpay account; leave them blank for trial-only local testing.

```bash
npm run build
npm run init:db
read -rsp "Choose a unique 14+ character owner password: " OWNER_INITIAL_PASSWORD
echo
export OWNER_INITIAL_PASSWORD
npm run init:owner
unset OWNER_INITIAL_PASSWORD
```
The production owner initialization command requires at least 14 characters and refuses to overwrite an existing account. On PowerShell, set the one-time environment variable privately using Read-Host -AsSecureString and remove it afterward. No production database, keys, passwords or merchant credentials are bundled. See docs/CREDENTIALS.md.

## Vercel
Use the `web/` directory as your Vercel project root, Framework Preset Other, Node.js 24. The included vercel.json routes the same-origin web and API paths to a serverless Node handler. Set a fixed PUBLIC_ORIGIN for your actual HTTPS production domain; configure environment variables and initialize MongoDB first. See docs/VERCEL_DEPLOY.md. The adapter was tested locally against a real MongoDB replica set; it has not been deployed to your Vercel account or tested against your real Atlas account.

## VPS alternative
After initialization, `npm start` launches the standalone API and web on loopback behind an Nginx HTTPS reverse proxy. See deploy/OPERATIONS.md. MongoDB remains external; no local disk database is used.

## Mobile
Set `mobile/.env` before running bootstrap (public HTTPS origin only):
```dotenv
CLINICFLOW_BASE_URL=https://your-clinicflow-domain.example
```
The generated Flutter project receives its own `mobile/app/.env`. After generation, edit that file directly whenever the server URL changes. Restart/rebuild the app to apply the asset change. From the extracted archive:
```bash
cd mobile
python3 bootstrap.py
cd app
flutter analyze
flutter test
flutter run
```

Flutter and native SDKs must be installed. The script creates platform runners and tests; the archive is source, not compiled or signed APK/IPA. Set the exact NEW MongoDB-backed application’s public HTTPS URL in the mobile .env. An optional --dart-define=CLINICFLOW_BASE_URL=https://YOUR_DOMAIN overrides the file for CI builds. The mobile app deliberately has no default URL, to avoid accidentally connecting to the previous D1-backed production site. Build/sign Android and iOS as documented in mobile/README.md.

## Existing live data and rollout
The previous hosted ClinicFlow site stays unchanged (D1). It is NOT connected to this new MongoDB. No live records or existing private credentials are copied. Provision a fresh MongoDB database, or plan and verify a secure migration before switching real users, printed QR URLs, or app builds. Do not reuse old configuration keys for a fresh installation; if migrating account hashes and push subscriptions, the original encryption/VAPID keys must be retained. See docs/MIGRATION.md.

## Tests
- `npm test`: fixture API tests using actual Mongoose schemas (isolated, no database required).
- `npm run test:replica`: automatically starts a temporary real MongoDB replica set and runs all tests in random disposable databases.
- `MONGODB_TEST_URI=... npm run test:integration`: runs the same suite against an explicitly supplied test replica set, always using and dropping a newly named clinicflow_qa_* database. Never point this at production. The test database user needs permissions to create/drop disposable databases.

Read docs/QA_REPORT.md. Verify a real Vercel deployment, production Atlas connection, device builds and a genuine payment before accepting clinic users and patient data.

## Missed tokens
When the current patient is absent, staff select **Skip — patient absent**. The original token is marked Missed and the next waiting patient is called. When the patient returns, staff choose **Rejoin at end** (default/API) or **Recall next** (immediately after the current consultation). The token number remains the same, the displayed waiting count follows the actual queue, and any opted-in browser receives another turn alert when recalled. Missed tokens expire at the clinic's daily rollover; they can also be cancelled by staff. The same operations are available to doctor and receptionist in web and Flutter. Existing MongoDB records remain compatible; no new indexes or manual migration are required.
