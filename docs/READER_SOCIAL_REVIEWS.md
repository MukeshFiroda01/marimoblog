# Reader follows and anime/manga reviews

This change adds the first server-side foundation for reader-to-reader follows and public anime/manga reviews. It is additive and does not alter guest browsing or the existing private watchlist rating/note fields.

## Data model

- `reader_follows`: one row per follower/following pair; self-follow is rejected and duplicate follows are idempotent.
- `reader_reviews`: one public review per account and AniList media ID, independently keyed for `ANIME` and `MANGA`. A review contains a 1–10 score, optional text (up to 2,000 characters), and an explicit spoiler flag.
- Public names and optional character avatars are joined from the existing `quiz_profiles` table. A reader needs an existing public reader profile before another account can follow them.

## API

### Follows
- `GET /api/follows/counts?user_id=...` — public follower/following counts.
- `GET /api/follows?user_id=...&direction=followers|following&limit=25` — public list, maximum 50. Continue with the returned last row's `created_at` as `before` and `user_id` as `before_user_id`.
- `POST /api/follows` with `{ "target_user_id": "..." }` — authenticated follow.
- `DELETE /api/follows?target_user_id=...` — authenticated unfollow.

### Anime and manga reviews
- `GET /api/reviews?type=ANIME|MANGA&media_id=...` — public aggregate score, review count and up to 50 newest reviews.
- `POST /api/reviews` — authenticated upsert:
  `{ "type": "ANIME", "media_id": 1, "title": "...", "cover": "https://...anilist.co/...", "rating": 9, "review": "...", "spoiler": false }`
- `DELETE /api/reviews?type=ANIME|MANGA&media_id=...` — delete only the signed-in reader's own review.

The same numeric AniList ID may exist in both media types; the type is always part of the key. A reader can edit their review without creating duplicates. The public aggregate is calculated from the review rows, not client-submitted totals.

## Privacy and abuse controls

- Writing follows/reviews requires a valid Supabase Auth bearer token; user IDs are taken from the verified session, never from the request body.
- Readers can only remove their own follows/reviews.
- Public review reads do not expose email addresses, access tokens, or private watchlist notes.
- Request bodies, text lengths, rating ranges, media types, cover hosts, and write rates are bounded.
- Spoiler status is returned explicitly so the UI can hide spoiler-marked text until a reader chooses to reveal it.
- The current release includes the review form and public review list on anime detail pages. Manga review endpoints are ready, but a manga detail/browse UI is not part of this PR. Block/report tools, comment replies, reactions, notifications, and profile privacy settings remain follow-up work and should be designed before broad public rollout.

## Rollout

1. Review and test this PR with the existing account/watchlist branch.
2. Add the migration `worker/reader-social-reviews-migration.sql` to the public D1 database only after explicit approval.
3. Deploy the Worker and then add the UI to anime and manga detail pages and reader profiles.
4. Add moderation/block/report controls before opening public reviews to unrestricted use.

No migration, deployment, merge, or production data change has been performed by this PR.
