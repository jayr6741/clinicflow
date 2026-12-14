# ClinicFlow MongoDB 2.0.2 — 14 December 2026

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

## Set up the database and build

Use Node.js 24, npm and MongoDB Atlas or a **replica set**, not a standalone MongoDB server. Multi-document transactions are required for queue and entitlement consistency.

```bash
cd ClinicFlow_MongoDB/web
MONGOMS_DISABLE_POSTINSTALL=1 npm ci
npm run build
npm test
npm run init:env
```

The environment variable on the npm command avoids an optional test MongoDB binary download during installation (on Windows PowerShell use `$env:MONGOMS_DISABLE_POSTINSTALL="1"; npm ci`). Only the isolated replica-set test command downloads a test binary if absent.

Edit the generated private `.env` (do not commit): set your MongoDB Atlas connection URI, database name and owner email. Keep the default local origin for development, or set the actual HTTPS origin for deployment. Encryption and Web Push VAPID secrets are created automatically. Add real Razorpay keys when ready; leave all three empty to allow only trial access.

Initialize indexes and owner from your trusted workstation/server before deploying:
```bash
npm run init:db
read -rsp "Choose a unique 14+ character owner password: " OWNER_INITIAL_PASSWORD
echo
export OWNER_INITIAL_PASSWORD
npm run init:owner
unset OWNER_INITIAL_PASSWORD
```
The owner creation command refuses to overwrite an existing account. For PowerShell, set the one-time environment variable privately before running init:owner, then remove it. Never add the raw password to source or a deployed environment. See docs/CREDENTIALS.md.

## Run locally (Windows / macOS / Linux)

In `web/.env`, set:
```dotenv
PUBLIC_ORIGIN=http://localhost:3000
PORT=3000
MONGODB_DB=clinicflow_dev
```
Use a separate development MongoDB replica-set database, real database credentials and your own local test owner. Keep the generated encryption and VAPID keys. After running the initialization commands above, run:
```bash
npm run dev
```
Open http://localhost:3000 (or set PUBLIC_ORIGIN to http://127.0.0.1:3000 and use that exact URL). The dev command builds the frontend/API and binds to loopback. It uses an isolated cookie name for local HTTP. `npm start` and Vercel require HTTPS; do not expose the development server on a public interface or use production patient data locally. Mobile devices must use a reachable HTTPS deployment; localhost on your phone is not your PC.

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
