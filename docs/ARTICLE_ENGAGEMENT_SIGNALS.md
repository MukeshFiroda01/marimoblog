# First-party audience signals: article engagement

## Purpose

Add one low-volume, privacy-conscious signal that page views alone cannot provide: whether a sampled article visit reached a meaningful portion of the article body. This is intended to improve editorial decisions in Studio later; it is not a popularity score or a substitute for search-console data.

## Events

The existing `page_views` table stores two event types:

- `page_view`: one public route view. Existing counts and referrer reports continue to include only this event type.
- `article_read`: at most one coarse reading event for a sampled article page session.

A reading event is emitted only when the reader has viewed at least 25% of the article body and the tab has been in the foreground for at least five seconds. The browser stores the highest crossed bucket from 25, 50, 75, 90 and 100. Foreground duration is rounded to seconds and capped at 1,800 seconds. Hidden-tab time is excluded. It does not prove that text was read or understood.

A random UUID is created for each page-view session. A partial unique index on `(session_id,event_type)` prevents duplicate page-view or reading events for that session. The UUID is not a user account ID and is not reused across page sessions.

## Sampling and reporting

- The existing stable 5% browser sample is reused. If browser storage or secure random generation is unavailable, analytics opts out.
- Page-view totals, top pages, referrers and distinct monthly network hashes remain based only on `page_view` rows. Reading events do not inflate page-view counts.
- `article_engagement_7d` reports sampled page views, estimated 75%/90% reads, completion rates and mean foreground seconds by article.
- Counts are multiplied by 20 to estimate site-wide totals. Ratios are computed from the same sample; with small denominators, rates can be noisy. Average foreground seconds are not multiplied.
- The metrics are for directional editorial learning, not ranking articles with tiny samples. Do not treat one-week low-volume percentages as statistically stable.

## Data minimisation

- Store only the route, article ID, referring hostname on the page-view event, monthly rotating keyed network hash, timestamp, coarse progress bucket, capped foreground duration and random page-session UUID.
- Do not store raw IP addresses, full referrer URLs, page text, keystrokes, or a cross-site browsing profile.
- A separate event rate limit bounds reading-event writes to 10 per network per minute; page-view writes retain their existing limit.
- Existing opportunistic cleanup attempts to remove rows older than 90 days. This is not a guaranteed retention deadline.

## Rollout

For an existing public D1 database, apply `worker/page-engagement-migration.sql` **once**, after the existing page analytics migration and before deploying the Worker code that writes engagement events. The migration is additive and preserves existing rows by assigning them the default `page_view` event type. Do not execute this one-time migration twice.

**If PR #57's partner media-kit route migration is also being enabled on this database, apply the migrations in this order:** (1) `page-analytics-migration.sql` if the `page_views` table does not exist; (2) `page-analytics-partners-migration.sql` to rebuild the route constraint; (3) this `page-engagement-migration.sql` to add the four engagement columns; (4) deploy the Worker containing both features. Do not run the partners table-rebuild migration after this engagement migration, because that rebuild would drop `event_type`, `progress_bucket`, `duration_seconds`, `session_id` and any `article_read` events. Back up D1 and verify the database target before running either one-time migration.

Fresh databases use the updated `worker/schema.sql` and do not need the one-time engagement migration.

This pull request does not apply migrations, deploy Workers, change production secrets, or publish content. Review and approve those operational steps separately.

## Known gaps

This adds first-party article reading-depth signals only. It does not yet collect Google Search Console impressions/queries, click-through rates, search-position history, external trend demand, newsletter conversions, or reliable returning-reader identity. Those sources must remain separate and clearly labelled when integrated. Google Trends' approximate RSS traffic buckets must never be represented as MarimoBlog audience demand.
