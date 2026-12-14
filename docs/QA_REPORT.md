# ClinicFlow MongoDB QA — 14 December 2026

## Verified
- Web Next.js 16.3.4 build and TypeScript checking completed successfully.
- Converted runtime to Mongoose 9.13.4 on Node.js 24.24.0, using 13 MongoDB collections. No SQL/D1 compatibility adapter or local SQLite persistence remains.
- Real MongoDB 7.0.28 temporary replica set: **21/21 regression and integration tests passed**. The tests created and removed randomly named disposable databases; no external or real clinic records were involved.
- Actual Mongoose schema and DB indexes, transaction rollback, persisted records across separate Mongo connections, race-safe queue Next, unique active visitors/tokens, repeated walk-in request ID, patient QR/live status, role isolation, password sessions, owner bootstrap, free trial expiry/adjustments, clinic suspension, mocked Razorpay test/live verification, VAPID signature/encryption, Next.js route/asset integrity.
- Fresh archive extraction: npm ci, Next.js build and 14/14 fixture tests succeeded. The extracted production entrypoint then initialized encrypted environment, real MongoDB indexes and owner, started the actual Node server and passed health plus owner password login against a temporary real replica set.
- Real HTTP server integration and local Vercel fetch handler tested (including URL rewrite simulation, cookie authentication, spoofed identity rejection, origin check and body limit).
- Restored the stylesheet that the previous downloaded source archive lacked; the new package builds from complete source. Responsive web components and app UI were preserved.
- Flutter API contract remains the same. The new app requires an explicit HTTPS deployment origin rather than silently using the older D1 host. Public mobile .env asset and optional build-time override were added, with fail-closed HTTPS validation. Four Python native setup/config-copy tests passed. Dart config tests are included but cannot be executed without the Flutter SDK.

- v2.0.2: explicit loopback-only HTTP development startup; tested real temporary MongoDB CLI initialization, owner login, protected admin API, logout, host and origin validation, rejection of HTTP in production and the existing Secure production cookie. Next.js build and all 16 replica-set tests passed.

- v2.0.3: One-command local setup and restart tested against a real disposable MongoDB 7.0.28 replica set. npm run dev generated keys, initialized collections/indexes, created the initial owner, consumed the password, served health and owner login and the protected admin page. Restart preserved owner/keys and reused the unchanged frontend build. All 19 regression/integration tests passed, including safeguards against missing-key regeneration, a different owner, normal-account promotion, wrong origin, production mode and short passwords.

- v2.0.4: Local npm postinstall creates a private blank .env and leaves any existing .env byte-for-byte unchanged; verified with a real two-install npm lifecycle smoke test. CI and production installs skip automatic template creation. All 21 replica-set regression/integration tests passed.

- v2.1.0: Missed patient workflow (Skip & call next, Rejoin at end, Recall next) implemented in staff web and Flutter. The production Next.js build and TypeScript checks passed; **22/22 regression/integration tests passed** against a real temporary MongoDB 7.0.28 replica set. New regression checks confirm preserved token identity, rebooking deduplication, priority ordering, patient count, legacy null order, staff isolation, expiration, concurrency and repeat encrypted push delivery with an intercepted push provider. Four Python mobile configuration tests passed. Flutter/Dart builds and real-device browser notification testing remain pending.

## Not verified
- No Vercel or real Atlas deployment/account access in this turn; local temporary real MongoDB tests passed, not a cloud-specific production acceptance test. No source customer data migration or portal switching.
- Live Razorpay integration requires the merchant's own keys and webhook; the automated tests deliberately used mocked merchant responses, no real charge occurred.
- Browser push cryptography and API behavior checked, but real device permission and notification delivery need verification.
- Flutter/Dart, Android SDK and Xcode are not available here; APK/IPA build, emulator and device tests remain pending, as does store approval.
- Independent security/privacy review, load testing, backups, incident recovery, clinic data protection and production health checks must be completed before real clinic operations. The release is not guaranteed bug-free.
