# Optional account-synced My Library

MarimoBlog keeps guest libraries in `localStorage` exactly as before. Signed-in readers may explicitly choose **Sync with my account** from `/library/` to copy their saved links to the public D1 database. Nothing is uploaded merely by saving an item or opening the page.

## Data model and privacy

- Rows are scoped to the verified Supabase Auth user ID; email addresses and access tokens are never stored.
- The API validates HTTPS URLs, provider names, title lengths and timestamps.
- Each account is limited to 500 saved items; sync requests contain at most 50 items. The Worker enforces both limits.
- GET and DELETE are always scoped by the authenticated user ID.
- Removing a synced item removes it from that account and the current browser. A separate, explicit **Clear account copy** control removes all saved rows for the current account.
- Clearing browser storage clears only the local copy. The account copy is intentionally not bulk-deleted by that control.
- The API does not fetch saved URLs, crawl them or render their content.

## Public D1 migration

Apply `worker/reader-library-migration.sql` to the existing public D1 database named `marimoblog` before deploying the Worker update. It is additive and safe to run again.

For a fresh database, `worker/schema.sql` includes the same table and index.

## API

- `GET /api/library` — authenticated account's saved items.
- `POST /api/library` — upsert 1–50 validated items.
- `DELETE /api/library?url=...` — remove one URL from the authenticated account.
- `DELETE /api/library?clear=1` — remove all saved items from the authenticated account.

The browser loads the existing Supabase JavaScript SDK only after the reader clicks Sync, then uses the existing public Supabase publishable key and session. No service-role key, paid service or new runtime package is required.
