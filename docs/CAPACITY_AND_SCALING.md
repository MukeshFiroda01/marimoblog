# MarimoBlog capacity and scaling notes

## What actually serves a reader

The public MarimoBlog site is primarily static content hosted on GitHub Pages. HTML, CSS, JavaScript, generated article pages and static data are served without invoking the Cloudflare API for every asset request. The Cloudflare Worker and D1 handle dynamic features such as comments, votes, publishing/bridge actions and privacy-first analytics. This separation is important: static reading should continue even if a dynamic API quota is reached.

The exact live capacity is not currently benchmarked. The figures below are planning estimates from published free-tier quotas, not a load-test result or a guaranteed service-level commitment.

## Published free-tier constraints

- GitHub Pages has a **soft bandwidth limit of 100 GB/month** and a 1 GB published-site size limit. GitHub can rate-limit or contact the owner if usage exceeds its quotas. Official limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Cloudflare Workers Free currently includes **100,000 Worker requests/day** across the account, with 10 ms CPU time per invocation. Official limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare D1 Free currently includes **5 million rows read/day**, **100,000 rows written/day**, and 5 GB total storage across the account. Official pricing: https://developers.cloudflare.com/d1/platform/pricing/
- Cloudflare enforces D1 daily row limits; exceeding them can cause further D1 queries to fail until the daily reset. Details: https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/

These quotas are account-wide and may be shared with other projects or Workers. Re-check official documentation before relying on them because provider limits can change.

## A realistic planning range for daily readers

GitHub Pages bandwidth is likely to be the first practical constraint for a media-rich site if images are stored in the Pages repository. The formula is:

daily sessions ≈ (100 GB ÷ 30) ÷ average transferred GB per session

Illustrative scenarios, assuming the full 100 GB soft monthly quota is available to MarimoBlog:

| Average transfer per visit/session | Approx. sessions/day at 100 GB/month |
|---:|---:|
| 0.5 MB | 6,600 |
| 1 MB | 3,300 |
| 2 MB | 1,650 |
| 3 MB | 1,100 |
| 5 MB | 660 |

These are arithmetic ceilings before safety margin, crawlers, repeat visits, failed requests, shared account traffic or provider enforcement. A session is not the same as a unique person; a person may visit more than once per day.

For a first launch with optimized images, a reasonable conservative planning target is **about 1,000 daily sessions**, with **1,000–3,000/day as a possible operating range** only if average transfer is kept low and real usage confirms it. Do not advertise this as a guaranteed capacity. Large cover images and galleries can reduce it sharply.

## Dynamic API capacity is a separate ceiling

The Worker Free quota is 100,000 requests/day. If an average session triggers:
- 1 Worker request: theoretical ceiling 100,000 sessions/day;
- 2 Worker requests: 50,000 sessions/day;
- 4 Worker requests: 25,000 sessions/day.

These are request-count ceilings only, not safe user forecasts. Analytics pageviews, comments, votes, article reads, rate-limit checks and other dynamic actions all consume requests and/or D1 operations. A session with several pageviews can produce more than one analytics event. The current implementation must be measured to determine the actual requests and D1 rows consumed per session.

D1 Free's 100,000 row writes/day can also constrain analytics and interactions before the Worker request quota is exhausted. The exact pageview-to-row ratio depends on the SQL statements and indexes in the deployed revision. D1 reads can also become a bottleneck if queries scan large tables or rate-limit history without efficient indexes.

When a dynamic quota is exhausted, comments, votes, analytics or other API-backed actions may fail until reset. Static pages should remain readable if they are served from GitHub Pages and do not require the API for rendering.

## Required safeguards before growth promotion

1. Keep the first-party static reading path independent of the API.
2. Compress images; use responsive variants and modern formats; set dimensions/aspect ratios; lazy-load below-fold images.
3. Avoid serving full-resolution gallery originals to mobile by default.
4. Cache public, read-only API responses where correctness permits; never cache private/admin or user-submitted write responses.
5. Ensure pageview analytics is sampled or rate-limited safely if D1 write usage becomes material; preserve the privacy notice and do not collect raw IP addresses.
6. Add/verify pagination and indexes for comments, analytics and other growing tables; avoid unbounded full-table scans.
7. Monitor Worker requests, CPU errors, D1 rows read/written, GitHub Pages bandwidth and actual transfer per session.
8. Run staged load tests against an isolated environment before any major promotion campaign. Do not load-test production without explicit approval.
9. If sustained traffic outgrows GitHub Pages' soft bandwidth limit, move static delivery to a suitable CDN/static hosting platform before adding a paid database or user-account system.

## Bottom line

MarimoBlog is not limited to 100,000 readers/day. The 100,000 figure is the Cloudflare Worker request quota, not the static site's visitor cap. With the current free GitHub Pages + Worker + D1 design, plan around roughly **1,000 daily sessions initially** and validate toward **3,000/day** through image optimization and real measurements. Higher traffic may be possible, but the site needs measured bandwidth, API-request and D1-usage data before making a reliable claim.


## Staging-only read-only load check

A bounded harness is available at `scripts/staging-readonly-load-test.mjs`. It is deliberately restricted to HTTPS URLs whose hostname contains `staging`, requires an explicit `STAGING_API_URL`, rejects redirects, and issues only GET requests to `/api/articles` and `/api/poll`. It does not call the heavier `/api/export` route or any POST/DELETE endpoint.

Run from the repository root against the isolated staging Worker only:

```sh
STAGING_API_URL=https://marimoblog-api-staging.mukeshfiroda24.workers.dev VUS=10 DURATION_SECONDS=30 node scripts/staging-readonly-load-test.mjs
```

The example hostname is illustrative: replace it with the actual staging Worker URL shown in Cloudflare. Defaults are 10 virtual users and 30 seconds; hard limits are 20 users and 120 seconds. The report includes request rate, p50/p95/p99/max latency, status counts and network/response-shape errors. A 429, 5xx or network/shape error returns a failing exit code. This is a low-impact API smoke/load check, not a simulation of 1,000 distinct daily readers, a full browser test, or a production capacity guarantee.

Do not run it against production. Confirm the staging Worker is bound to the staging D1 database before testing. No staging test is claimed until the actual staging URL is confirmed and a run is recorded.


### Initial staging endpoint probe — 2026-12-27

The deployed staging hostname was confirmed from the Cloudflare Worker architecture record: `marimoblog-api-staging.mukeshfiroda24.workers.dev`, with its `DB` binding pointing to the separate `marimoblog-staging` D1 database. A single read-only fetch of each permitted endpoint returned:

| Endpoint | HTTP result | Observed fetch latency | Response observation |
|---|---:|---:|---|
| `GET /api/articles` | 200 | 291 ms | JSON array; one starter article returned |
| `GET /api/poll` | 200 | 1,383 ms | JSON `null` (no active poll in this staging response) |

These are individual probe timings, not percentile measurements or a load test. The `null` poll response differs from the current source branch's expected empty-array result, so the harness now accepts either `null` or a JSON array/object for that endpoint while still rejecting primitive response values. This may reflect a deployed Worker/source-version difference; it is not enough evidence to identify the cause. Reconcile the deployed staging Worker version with the reviewed source before relying on it for capacity conclusions.

The bounded load harness has now been executed from GitHub Actions against the isolated staging Worker. The first attempt completed its measurements but exited with a harness aggregation bug (a stale variable reference after the per-endpoint reporting refactor); the fix was committed and the test rerun successfully. The successful run is recorded below.

### Deployed staging Worker source reconciliation — 2026-12-27

The earlier suspected `/api/poll` response-shape mismatch is explained and is not evidence of a stale deployment. A read-only Cloudflare API inspection identified the deployed staging version as `f71de909-bbf2-4b19-9fea-9132da1c1337` (version 3, 100% traffic). Its Worker script was downloaded and SHA-256 compared byte-for-byte with Studio repository `cloudflare-public/worker.js` on branch `feature/draft-frontmatter-ci-check` (Git blob `e7b7d85e95cc473a6ca21d366b286417b635c82b`): both source strings were 23,848 bytes and matched exactly (SHA-256 `b023b7e103b0aad24240877bc558020ac16bbc42479adffdb8a1b59f7dafd003`).

That deployed Studio-integrated Worker implements `activePoll()` and deliberately returns JSON `null` when no poll is currently active. The MarimoBlog PR #6 source file `worker/worker.js` is a different, older poll implementation that returns a collection from its legacy `poll` table. The two source trees therefore have different poll contracts; the staging `null` response is expected for its deployed code. The staging harness correctly accepts `null`, arrays or objects for `/api/poll` and still rejects primitive JSON values.

This confirms the staging Worker source identity and explains the observed response; it does not certify the PR #6 Worker deployment, prove parity of all routes, or replace a concurrent load test. Keep staging and public-production Worker/D1 release sequencing explicit.


### Bounded staging load result — 2026-12-27

Successful run: https://github.com/MukeshFiroda01/marimoblog/actions/runs/52069734131

- Target: `marimoblog-api-staging.mukeshfiroda24.workers.dev` only; 10 virtual users; 30-second duration; GET-only requests to `/api/articles` and `/api/poll`.
- 1,529 requests in 30.16 seconds (50.69 requests/second); all 1,529 returned HTTP 200; zero network or response-shape errors.
- Combined latency: p50 191.7 ms, p95 216.1 ms, p99 321.2 ms, maximum 477.7 ms.
- `/api/articles`: 765 requests; p50 191.3 ms, p95 217.7 ms, p99 321.2 ms, maximum 477.7 ms; all HTTP 200.
- `/api/poll`: 764 requests; p50 192.0 ms, p95 214.3 ms, p99 325.2 ms, maximum 401.7 ms; all HTTP 200.

Interpretation: this is a successful bounded concurrency smoke/load result for two read-only API endpoints on the currently deployed staging Worker. It is not a 1,000-daily-reader simulation or certification. It does not exercise the static site and image transfer, write routes, comments, votes, analytics, OAuth, Studio, or the PR #6 Worker source (the staging Worker is the separately verified Studio-integrated public Worker). A larger traffic profile, static asset bandwidth measurement and D1 usage observation remain necessary before capacity claims.


### Higher-concurrency staging stress result — 2026-12-27

Successful run: https://github.com/MukeshFiroda01/marimoblog/actions/runs/52069986777

- Target: isolated staging Worker only; 20 virtual users; 120-second duration; GET-only requests to `/api/articles` and `/api/poll`.
- 15,452 requests in 120.15 seconds (128.60 requests/second); all 15,452 returned HTTP 200; zero network or response-shape errors.
- Combined latency: p50 152.2 ms, p95 167.6 ms, p99 202.0 ms, maximum 489.3 ms.
- `/api/articles`: 7,726 requests (64.30/s); p50 152.3 ms, p95 167.7 ms, p99 193.0 ms, max 489.3 ms; all HTTP 200.
- `/api/poll`: 7,726 requests (64.30/s); p50 152.1 ms, p95 167.4 ms, p99 207.9 ms, max 431.1 ms; all HTTP 200.
- Read-only D1 inspection at the time of validation found 1 article and 0 currently active polls. The low row count means this does not test large article catalogues or growing comment/poll tables.

Interpretation: the two staging read endpoints sustained a bounded 20-VU test for two minutes without observed HTTP, network or response-shape failures. This is a useful stress baseline, not a guarantee of 1,000 daily unique readers. It excludes static site delivery and image bytes, all writes, comments/votes, analytics, OAuth, Studio UI, real visitor think-time and larger production-sized data. The staging Worker is the verified Studio-integrated Worker source, not the separate legacy Worker file in public PR #6. Repeat with representative seeded staging data and measure static asset transfer before any capacity certification.


### Staging D1 query-plan spot check — 2026-12-27

Read-only `EXPLAIN QUERY PLAN` checks were run against the isolated staging D1 database (database size reported as 118,784 bytes at inspection time):

- The article-list query scans `articles`; its correlated comment-count subquery uses the covering `comments_by_article` index.
- The active-poll query scans `polls` and builds a temporary B-tree for its `ORDER BY`; the existing `polls_schedule` index was not selected by this plan.
- `poll_options` has the `poll_options_poll` index. The article table has the unique Studio draft-link index and the anime lookup index.
- The staging database held one article and zero active polls. SQL execution times were below 0.2 ms in this tiny dataset, so the scan is not currently evidence of a bottleneck.

Do not add an index solely from this empty/small-data plan. Before growing poll history, benchmark a representative staging dataset (including many closed/archived polls), compare a partial ordering index on active/scheduled rows, and measure D1 rows read. The article query also needs representative article/comment volume before drawing conclusions.


## Pageview analytics cost and privacy

The site sender makes one `POST /api/analytics/pageview` request per newly tracked SPA route or generated article view. The endpoint is capped at 30 events/minute per Cloudflare network address and inserts one `page_views` row per accepted event. Thus pageview tracking is a direct Worker-request and D1-row-write cost; do not treat it as free or multiply visitor counts by one without accounting for SPA navigation and article-page loads. The sender does not transmit cookies or full URLs. The Worker stores a month-rotating HMAC-SHA-256 pseudonym, a fixed route category, optional numeric content ID, external referrer hostname and timestamp. It requires a dedicated 32-byte-minimum `ANALYTICS_HASH_SECRET`, fails closed if absent, and opportunistically prunes records older than 90 days. Distinct network hashes are not unique people.

For the current PR #6 branch, the endpoint and additive D1 migration are implemented and covered by tests, but the migration has not been applied and the Worker has not been deployed. Pageview collection is not considered live until the reviewed matching Worker, schema migration and secret are all present in the same target environment.
