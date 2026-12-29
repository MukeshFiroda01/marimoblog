# Public offer publishing setup

Apply this migration only to the public `marimoblog` D1 database:

- `worker/monetization-offers-migration.sql`

Back up the database first, verify the account/database name, then confirm `monetization_offers` and `monetization_clicks` exist. The migration is additive and repeatable.

The Studio private D1 has separate migrations in the Studio repository. Never apply those private migrations to public D1.

## Worker bridge

The public Worker must have `STUDIO_BRIDGE_SECRET`; the private Studio Worker must have the same value as `BRIDGE_SECRET`. Set Studio's `PUBLIC_API_URL` to the public Worker URL. Keep secrets server-side only.

## Verification

1. Deploy the reviewed public Worker after applying the migration.
2. Deploy the reviewed private Studio Worker after applying its separate private migrations.
3. Create a draft offer in Studio and verify it is absent from `GET /api/monetization/offers`.
4. Add a valid HTTPS destination and a visible reader disclosure; activate and explicitly publish it.
5. Verify it appears in `GET /api/monetization/offers`.
6. Click the public link and confirm Studio shows aggregate click counts.
7. Pause or archive the offer in Studio and confirm the public Worker no longer serves it (allow the 120-second cache lifetime).
8. Verify the click table contains no visitor IP, email, cookie, account ID or user identifier.

Click totals are events, not unique visitors or verified conversions. Payouts must be reconciled against the affiliate partner's own reporting. This system does not process payments or subscriptions.
