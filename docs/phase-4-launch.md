# Bledify release checks

Use a disposable PostgreSQL instance for the browser and database tests. The test setup wipes and seeds data. Never point it at a deployed database.

- Run npm ci, npm run lint, npm run typecheck and npm run build:app.
- Run npm run test:db and npm run test:e2e using the isolated service in GitHub Actions. Check both jobs against the release commit.
- Vercel previews skip migrations unless ALLOW_PREVIEW_MIGRATIONS=1. Only enable this with an isolated preview database. The migration guard does not isolate runtime writes.
- Confirm buyers can access their own orders, sellers see only their store, and administrative changes require the admin role. Verify Supabase row-level policies against seeded roles.
- Check French and Arabic on a phone. Browse past 120 products, switch categories, and retry after a failed load. Compare median homepage and Explore LCP over five cold visits per language against the previous preview.
- Place a cash-on-delivery test order, check stock, cancel it, and verify stock returns once. Test concurrent purchases of the last item. Confirm seller and buyer totals match.
- If enabling Chargily, configure the test key in isolation and check successful, failed and cancelled payments and duplicate webhook delivery before enabling live payments. Keep cash-only inventory free of online deposit requirements.
- For digests, configure CRON_SECRET, RESEND_API_KEY, a verified MAIL_FROM and NEXT_PUBLIC_SITE_URL. Verify with test recipients only.
- Review the deployment logs and test the previous deployment as a rollback option. Confirm schema compatibility before promotion.
