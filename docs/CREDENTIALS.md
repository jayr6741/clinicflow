# Credentials — ClinicFlow MongoDB version

## Server only
For local development, npm install (or npm ci) automatically creates .env from .env.example only when no .env exists. CI/production installs skip the hook. Fill OWNER_EMAIL, MONGODB_URI, MONGODB_DB and OWNER_INITIAL_PASSWORD for a new database, then npm run dev. Missing encryption and notification keys are generated only for an empty database, and the initial password is cleared after owner creation. Existing installations must preserve their original keys, email and database. For production use npm run init:env only on a fresh private environment and configure its HTTPS origin before deployment. Edit it privately. Never submit any password, API key secret, or MongoDB URI in public chat, commit, or export to the Flutter app.

| Environment name | Source |
|---|---|
| MONGODB_URI | Atlas database connection string with a dedicated application DB user; alternatively TLS replica-set connection string. |
| MONGODB_DB | Database name (example clinicflow). |
| PUBLIC_ORIGIN | Actual HTTPS URL of the deployed web/API domain; for local development only use http://localhost:3000 with npm run dev (match PORT). |
| OWNER_EMAIL | Real Super Admin email. |
| CONFIG_ENCRYPTION_KEY | Automatically created 64-character hex key; keep it safe. |
| WEB_PUSH_VAPID_ENCRYPTED | Automatically generated encrypted notification identity; preserve it for the life of subscriptions. |
| RAZORPAY_KEY_ID | Valid merchant key ID, rzp_test_ or rzp_live_. |
| RAZORPAY_KEY_SECRET | Matching merchant secret key. |
| RAZORPAY_WEBHOOK_SECRET | Unique strong random webhook secret (minimum 16 characters), same in Razorpay dashboard. |
| PORT | Local server port (3000 default; ignored by Vercel). |
| OWNER_INITIAL_PASSWORD | One-time only. Local fresh database: 8+ characters in private .env; npm run dev clears it after use. Production: 14+ characters in a private shell variable for init:owner; unset afterward and never deploy it. |

A typical Atlas URI format (placeholders only):
```
mongodb+srv://DB_USERNAME:URL_ENCODED_DB_PASSWORD@YOUR_CLUSTER.mongodb.net/?retryWrites=true&w=majority
```

Require TLS, appropriate network access, least-privilege DB user and a replica set (Atlas supports transactions). Do not use the Atlas account login password as the DB user password, or allow public unrestricted access without a security review. Initialize the required indexes before deployment: runtime verifies all required indexes and refuses unsafe startup. Use Vercel's protected Environment Variables settings to enter these exact keys. Configure preview/staging environments separately.

## Razorpay
The integration remains unchanged: a valid captured live payment verified server-side activates a plan; test payments do not count as real revenue or paid subscription access. No real key is bundled. No fake UPI flow or manual payment mode has been added.
- Webhook URL: https://YOUR_DOMAIN/api/payments/webhook
- Events: payment.captured and refund.processed
- Complete merchant onboarding/KYC with Razorpay. Use valid test credentials for sandbox and live credentials for real payments. A mocked merchant in test code is not a runtime payment provider. Set all three variables together.
- Before going live, verify authorized success/failure, capture, expiry, renewal, webhook signature/retry and refund with a dedicated non-patient test clinic.

Official: https://razorpay.com/docs/webhooks/ and https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/

## Flutter
Set `mobile/.env` (before bootstrap) or `mobile/app/.env` after generation to the public backend origin. Example: `CLINICFLOW_BASE_URL=https://your-clinicflow-domain.example`. This is bundled public configuration, not a secret store. Restart/rebuild after editing. An optional --dart-define may override the file. For Flutter builds:
`flutter build appbundle --release`
For iOS use a Mac, Xcode signing and a unique bundle ID:
`flutter build ipa --release`
Android keystore and Apple signing credentials must remain private. No MongoDB URI, Razorpay secret, encryption key or owner password in mobile code.
