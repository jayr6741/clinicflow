# ClinicFlow Native Staff App

One original Flutter (Dart) application for Android and iOS. Doctor/Clinic and Receptionist both sign in with their existing email/password; role comes from the existing SaaS server, not a role selector.

## iOS hardening (1.2.0)
- The native runner generator sets iOS deployment target to at least 15.0 (keeps a higher Flutter-generated minimum), the ClinicFlow display name, opaque custom app icons and a per-app Keychain entitlement in all Runner configurations.
- Secure storage uses a device-local Keychain accessibility setting on iOS and verifies the persisted session before completing login. TLS validation remains enabled and no ATS exception is introduced.
- The iOS app is a free staff companion for existing clinic accounts: sign-in and existing-account invitation acceptance stay available; new-account registration and subscription purchase/renewal links are hidden on iOS. Create staff accounts and manage subscriptions separately on the existing website. Android behavior is unchanged.
- Small iPhone/landscape SafeArea, scrollable dialogs and password keyboard action improvements. Layout tests are included; actual Flutter and device tests must run on the target SDK.

## UI refresh (1.1.0)
New branded staff sign-in, mobile navigation, teal/ink live queue card, readable counters, token status labels, and clean empty states. No seeded or hard-coded patient, clinic, staff or token records are included in the runtime app. Queue counters remain hidden until the server confirms the response; failed refreshes are explicitly shown and queue changes disabled. The tests use isolated fixtures only and never populate a clinic.

## Included
- Native Material 3 screens, adaptive scrollable layouts, password visibility.
- Secure session cookie stored through platform Keychain/Keystore, HTTPS requests; passwords and Razorpay credentials are not stored in the app.
- Shared live queue (poll every 5 seconds while foregrounded, pull to refresh), now serving, manual walk-in token creation without phone, cancel waiting token, call next, complete current, today's history.
- Existing public patient QR code and copied booking link.
- Owner-only receptionist invitations, revoke access, clinic settings and subscription status.
- Receptionist registration via invitation code; existing accounts may join another clinic.
- Multi-clinic membership selection, server-enforced plan/trial lock and access roles.
- Subscription purchase/renewal and new clinic onboarding remain on the current website. Native Super Admin and patient apps are intentionally excluded.

## Start on Windows, macOS or Linux
Install Flutter 3.35 or newer (stable), Android Studio/Android SDK, and Python 3. On macOS install Xcode and CocoaPods for iOS. Run `flutter doctor` and resolve the reported platform issues.

Unzip the archive, open a terminal in the extracted folder:
```bash
python bootstrap.py
cd app
flutter run
```
On Windows, use `py bootstrap.py` if needed. The script generates standard native Android/iOS runner files with Flutter, copies provided source, configures Android Internet permission and native icons, sets iOS runner entitlements/deployment target, installs dependencies, runs analyzer and tests. It refuses to overwrite an existing generated app/ directory. If dependencies changed since this source was written, resolve any Flutter analyzer/package compatibility issues first.

For iOS, the bootstrap script creates the app-specific Keychain entitlement and wires the Runner build configurations. On a Mac, verify **Runner → Signing & Capabilities** and select your own Apple signing team/provisioning profile. Choose an available unique app bundle identifier; the generated package identifier is a placeholder. Do not embed signing certificates or secrets in source code. If a future Flutter template changes its structure, bootstrap stops rather than guessing Xcode configuration. Verify its changes in Xcode.

## Server configuration and data
The MongoDB release requires the NEW deployed ClinicFlow HTTPS URL. Edit `mobile/.env` before running bootstrap:
```dotenv
CLINICFLOW_BASE_URL=https://your-clinicflow-domain.example
```
After bootstrap, edit `mobile/app/.env` (the Flutter app's actual asset). The app reads this file at startup from the asset bundle. Restart/rebuild the app after changing the URL; an installed release does not change until rebuilt. If the value is missing or invalid, the app displays its configuration message rather than connecting to an old backend. For CI, `--dart-define=CLINICFLOW_BASE_URL=https://YOUR_DOMAIN` optionally overrides the asset.

**Public configuration only.** Everything in a mobile asset can be inspected; do not put any MongoDB URI, Razorpay key secret, encryption key or password in the mobile .env. These stay only on the server. Preserve existing clinic data via a controlled server-side migration before switching apps or patient QR links.

Queue changes are fetched at most roughly every 5 seconds during foreground use, subject to connectivity. No offline mutation or automatic retry is used (to prevent duplicate tokens after ambiguous network failures); if an action times out, refresh before trying again. The app sends the currently observed serving token ID. The updated server accepts only a matching queue state within an atomic transaction, so simultaneous stale Next actions cannot skip patients. Manual token retries reuse a request ID while the same patient form is retried in the same app session. The app requires the matching updated web/backend release. Background native push notifications are not part of this staff app; existing browser patient notifications remain unchanged.

## Build and release
```bash
flutter analyze
flutter test
flutter build apk --release
flutter build appbundle --release
```
Android APK: `app/build/app/outputs/flutter-apk/app-release.apk`. AAB: `app/build/app/outputs/bundle/release/app-release.aab`. Set a release keystore and configure signing before uploading to Google Play. On a Mac, configure Xcode signing, run `flutter build ios --simulator` for simulator validation, then `flutter run` on a real iPhone and `flutter build ipa --release` for the signed archive. App Store distribution requires Apple Developer Program membership. TestFlight is recommended before production release.

## iOS release checklist
1. Install current supported Flutter/Xcode on macOS; resolve `flutter doctor -v`.
2. Run `python3 -m unittest test_native_setup test_mobile_env` and `python3 bootstrap.py`. Verify Runner entitlements and the unique bundle ID in Xcode.
3. Run `flutter analyze`, `flutter test` and `flutter build ios --simulator` inside app/.
4. On physical iPhone (minimum supported deployment version and a current iOS version), test cold start/login, password eye, lock/unlock, app background/resume, session restoration after force close, logout, network loss/reconnect, role isolation, subscription lock, QR display, manual walk-in token and shared queue. Verify small/notched devices, keyboard and large accessibility text.
5. Build a signed IPA and review via TestFlight before App Store submission. Supply Apple with reviewer access to a dedicated non-production clinic account, publish a real privacy policy covering clinic data, configure App Store Connect app privacy responses, review required SDK privacy manifests and account management/deletion obligations, and check the current App Review Guidelines for your storefront and business model. No claim of review approval is made. If account creation is enabled in an iOS release later, implement compliant account deletion before submission.
6. Keep Razorpay and subscription checkout on the existing web platform. The iOS companion has no in-app links encouraging purchases. Confirm the B2B clinic-account distribution model with Apple.
   
Official references: https://docs.flutter.dev/deployment/ios ; https://developer.apple.com/app-store/review/guidelines/ ; https://pub.dev/packages/flutter_secure_storage/versions/9.2.4

## QA status
Flutter/Dart SDK and Xcode are unavailable in the Linux authoring environment, so this is source code plus native runner bootstrap, not a compiled or device-tested APK/IPA. The Python native-configuration and icon tests passed using isolated generated test fixtures; Flutter widget tests and physical device tests have not run. Run the tests and analyze command after bootstrap; the provided tests verify role mapping, lock logic and token parsing. Verify real account login, restored session, live shared queue, role restrictions, locked clinic, and QR on physical Android and iOS devices using test clinic accounts. No real clinic or patient data was created while building this source.
