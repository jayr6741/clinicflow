# Data migration and safe cutover

The original ClinicFlow_Production archive and hosted D1 database have NOT been changed. The MongoDB version starts with a fresh database; no customer data is bundled. Do not redirect existing clinics/mobile clients to an empty MongoDB database.

If you have real clinics, plan a separate controlled migration:
1. Securely export source tables during a maintenance window, with writes disabled. Keep the existing site and backup recoverable. Never post patient data or credentials into chat or a public repository.
2. Map the source tables to the same-named MongoDB collections in server/models.mjs. Preserve clinic, membership, order, account, token, trial, invitation and audit IDs, email normalization, dates in epoch milliseconds, and customer subscription status. For tokens derive active=true only for Waiting/Serving. Preserve encrypted patient notification values only if keeping the original VAPID encryption keys and equivalent origin; otherwise let users re-subscribe. Convert prior doctor membership to clinic or reception as already defined in the previous release migration. Recreate all model-required unique indexes; reconcile orphaned/conflicting data rather than disabling uniqueness.
3. Preserve the exact original CONFIG_ENCRYPTION_KEY for existing password hashes. Secret values from existing hosted service are not recoverable from the code package. If credentials cannot be securely transferred, use a controlled account recovery/re-enrollment plan. Legacy ChatGPT-only accounts need a native password established before migration. Do not automatically grant admin by email alone.
4. Expire active sessions and force fresh sign-in. Recreate TTL dates for imported rate buckets or discard ephemeral rate buckets and expired sessions. Avoid copying credentials from platform_settings; only trial policy belongs there.
5. In a private staging database, compare row counts, memberships, trial/paid expiries, revenue, QR status and token uniqueness. Verify hashes/login and permissions with authorized test accounts; test actual concurrent queue calls.
6. After staging verification, perform the final export/import and deploy. Update Razorpay webhook URLs and printed QR links or keep stable custom domain. Retain the old site for rollback without accepting parallel production writes. Verify real app clients use the correct origin.

A live production data migration was not performed. Export/import and identity recovery need the actual source data and owner-approved access, so they are intentionally not automated blindly.
