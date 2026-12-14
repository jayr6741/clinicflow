# Vercel deployment

The previous hosted website is unchanged. This release includes a Vercel-compatible Node function and a MongoDB Atlas-compatible backend. No Vercel production deployment has been created. User account, plan, database access and domain are still required.

1. Create or use a dedicated MongoDB Atlas cluster/replica set. Configure a database user with access limited to the target DB and safe network connectivity from Vercel. Use TLS, backups and a region near the function region. Review costs and access settings before provisioning. Do not expose a clinic database publicly.
2. Initialize .env locally following README. Do not add it to Git; commit only source and .env.example. Run npm run init:db and npm run init:owner with a private one-time password. Store the password in a password manager.
3. Import the project through a private source repository into Vercel, choose root directory `web`, Framework Preset Other, Node.js 24. The included vercel.json sets npm run build, output directory vercel-static and all application routes to api/dispatch.mjs. The function serves hashed Next.js assets, protected Super Admin page and APIs from the same origin.
4. Add production environment values listed in CREDENTIALS.md. Set PUBLIC_ORIGIN to the actual canonical HTTPS Vercel/custom domain. Set isolated variables for preview/staging deployments. Rebuild/redeploy after changing env.
5. Verify /api/health, /login, /super-admin authorization, registration, trial and QR patient flow using test accounts. Verify real MongoDB index creation and queue concurrency, then test browser notifications and Razorpay.
6. Set CLINICFLOW_BASE_URL in mobile/.env (or generated mobile/app/.env) to the deployment and rebuild the staff app. Printed QR codes contain the public domain; preserve or reissue them as part of a controlled migration.

Vercel Hobby is for non-commercial personal usage. For a commercial subscription SaaS, use an eligible Pro/Enterprise plan; check provider pricing and healthcare-data obligations before launch. This source has not been published to Vercel; the included handler passed local real-Mongo regression tests, but actual platform routing, quotas, and network connectivity still require deployment smoke tests.

Official docs:
- https://vercel.com/docs/functions/runtimes/node-js
- https://vercel.com/docs/project-configuration/vercel-json
- https://vercel.com/docs/marketplace-storage
- https://vercel.com/docs/limits/fair-use-guidelines
