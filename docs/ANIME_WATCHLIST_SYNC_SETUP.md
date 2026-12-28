# Anime Watchlist account sync

The anime watchlist remains browser-local for guests. Signing in is optional; the user must explicitly choose **Sync across devices** from the Watchlist page.

## D1 setup

Apply `worker/anime-watchlist-migration.sql` once to the public Cloudflare D1 database named `marimoblog`. The migration is additive and repeatable. It does not modify or migrate existing browser-local watchlists.

Fresh installations already include the table in `worker/schema.sql`.

## Data and limits

The authenticated Worker API stores only:
- Verified Supabase account ID (partition key)
- AniList anime ID and title
- HTTPS cover URL hosted on `anilist.co`
- Watch status, 0–10 personal rating, optional note (maximum 500 characters)
- Update timestamp and a deletion marker

No email address, access token, or external page content is stored in the watchlist table. The Worker validates the Supabase bearer token before every read or write.

Limits: 500 active anime per account, 1,500 total records including deletion markers, 50 records per write batch, and bounded request sizes/rate limits.

## Sync behavior

Sync merges local and account records by AniList ID, preferring the newest millisecond update timestamp. The client uploads bounded batches and reads the account copy again to confirm. The browser keeps a separate local snapshot for each signed-in account; switching accounts changes the active local snapshot before reading or writing remote data, so one account's local records are never uploaded to another account. The first account sync may adopt the existing guest-local list. If the combined history would exceed 1,500 distinct records, sync stops without truncating or overwriting the browser copy. Removing an anime writes a deletion marker; markers are synced so a stale device does not restore an intentionally removed entry. Re-adding an anime creates a newer active record.

**Clear account copy** removes the signed-in account's remote rows only. It does not clear this browser's local copy. If the browser was last synced to a different account, the control requires syncing the current account before allowing a clear.

## Guest behavior

Guests can add, edit, rate, annotate, filter and remove anime without loading the Supabase SDK or calling the Worker. The optional SDK is loaded only after the user clicks **Sync across devices**.
