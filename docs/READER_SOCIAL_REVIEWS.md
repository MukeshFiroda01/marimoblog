# Reader follows and anime/manga reviews

This change adds the first server-side foundation for reader-to-reader follows and public anime/manga reviews. It is additive and does not alter guest browsing or the existing private watchlist rating/note fields.

## Data model

- `reader_follows`: one row per follower/following pair; self-follow is rejected and duplicate follows are idempotent.
- `reader_reviews`: one public review per account and AniList media ID, independently keyed for `ANIME` and `MANGA`. A review contains a 1–10 score, optional text (up to 2,000 characters), and an explicit spoiler flag.
- Public names and optional character avatars are joined from the existing `quiz_profiles` table. A reader needs an existing public reader profile before another account can follow them.

## API

### Follows
- `GET /api/readers/{user_id}` — public profile limited to display name, optional character avatar and follower/following counts.
- `GET /api/readers/{user_id}/reviews?limit=25` — recent public anime/manga reviews by that reader, with spoiler flags and title links. Authenticated blocks hide this activity in either direction.
- `GET /api/follows/status?user_ids=id1,id2` — authenticated bulk follow-state lookup (up to 50 IDs).
- `GET /api/follows/counts?user_id=...` — public follower/following counts.
- `GET /api/follows?user_id=...&direction=followers|following&limit=25` — public list, maximum 50. Continue with the returned last row's `created_at` as `before` and `user_id` as `before_user_id`.
- `POST /api/follows` with `{ "target_user_id": "..." }` — authenticated follow.
- `DELETE /api/follows?target_user_id=...` — authenticated unfollow.

### Reader activity feed
- `GET /api/social/feed?limit=25` — authenticated activity from readers the current account follows, ordered by recent review updates. Blocks in either direction suppress the activity.

### Notifications
- `GET /api/notifications?limit=25` — private inbox for new followers and new anime/manga reviews from readers the account currently follows. Returns a total unread count and a bounded page.
- `POST /api/notifications/read` with 1–50 `event_ids` — mark only events visible to the authenticated reader as read.
- Notification events are pull-based: review writes create one event, not one database row per follower. The API derives recipients from current follow relationships and excludes blocked pairs.
- Events and read markers older than 180 days are pruned during notification-producing writes. Deleting a review also removes its review notification events.
- The existing Social page displays the private notifications inbox alongside the followed-reader activity feed.

### Anime and manga reviews
- `GET /api/reviews?type=ANIME|MANGA&media_id=...` — public aggregate score, review count and up to 50 newest reviews. Authenticated readers also receive their own review separately, even if it is older than the public 50-review page, so the UI can prefill edit controls.
- `POST /api/reviews` — authenticated upsert:
  `{ "type": "ANIME", "media_id": 1, "title": "...", "cover": "https://...anilist.co/...", "rating": 9, "review": "...", "spoiler": false }`
- `DELETE /api/reviews?type=ANIME|MANGA&media_id=...` — delete only the signed-in reader's own review.

The same numeric AniList ID may exist in both media types; the type is always part of the key. A reader can edit their review without creating duplicates. The public aggregate is calculated from the review rows, not client-submitted totals.

### Blocks and reports
- `GET /api/blocks` — authenticated list of the current reader's blocked accounts.
- `POST /api/blocks` with `{ "target_user_id": "..." }` — block a reader; removes follow edges in both directions.
- `DELETE /api/blocks?target_user_id=...` — unblock. Follows are deliberately not restored automatically.
- `POST /api/reports` — authenticated private report intake for a profile or a specific anime/manga review. Supported reasons: spam, harassment, hate, sexual content, violence, misinformation, and other.
- A reader can submit one report per profile or per review. Report intake is rate-limited; reports are stored privately with an open status and are never displayed publicly.
- For authenticated readers, blocked accounts' profiles, reviews and follower/following list entries are hidden in either direction. Anonymous public browsing remains public by design.
- Blocking does not automatically delete reviews or suspend an account. It only removes follow relationships and hides content from the two accounts when they are signed in.

## Privacy and abuse controls

- Writing follows/reviews requires a valid Supabase Auth bearer token; user IDs are taken from the verified session, never from the request body.
- Readers can only remove their own follows/reviews.
- Public review reads do not expose email addresses, access tokens, or private watchlist notes.
- Request bodies, text lengths, rating ranges, media types, cover hosts, and write rates are bounded.
- Spoiler status is returned explicitly so the UI can hide spoiler-marked text until a reader chooses to reveal it.
- Anime and manga detail pages both provide the review form and public review list; Manga browse/detail data is loaded from AniList GraphQL.
- Reviewer names link to public reader profiles with Follow/Unfollow controls and follower/following lists.
- Combined ratings currently use the AniList score as a provisional prior with a visible effective weight of 10, then incorporate MarimoBlog's local mean and review count. This weight is not an external vote count and still requires calibration. AniList list popularity is never treated as a vote count.
- Reports have a private intake table and a private Studio moderation queue. Moderators can move open reports to reviewing, actioned, or dismissed and leave a private audit note. Every status change is recorded in `reader_report_actions`; closed reports are immutable. This is a manual review tool, not automated enforcement or an appeals system. A designated moderator process must be established before broad public rollout.
- Comment replies, reactions, and profile privacy settings remain follow-up work.

## Rollout

1. Review and test this PR with the existing account/watchlist branch.
2. Add the migration `worker/reader-social-reviews-migration.sql` to the public D1 database only after explicit approval.
3. After review and explicit approval, deploy the Worker and then the anime/manga detail and reader-profile UI.
4. Establish a private moderator workflow to triage `reader_content_reports`, including retention, access controls, response times and appeals, before broad public rollout.

No migration, deployment, merge, or production data change has been performed by this PR.
