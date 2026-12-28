# MarimoBlog performance and cost audit

**Date:** 2026-12-27  
**Scope:** Public site branch `feature/media-hub-local-library`, public Worker PR chain (#2/#4), the supplied `marimoblog-main.zip`, and the current static-build architecture. This is a source-level assessment, not a production load test.

## Executive findings

The four suggestions raised for review are not all new work:

1. **Cache repeated AI replies:** not currently applicable. MarimoBlog has no live LLM/AI-reply endpoint in the inspected public-site flow. It already caches AniList responses and serves most discovery/news/article data from static JSON.
2. **Daily per-user limits:** do not add a generic daily cap yet. The public product has no reader accounts or authenticated user identity. Existing controls are anonymous network-based, action-specific per-minute limits. A daily quota keyed to IP would unfairly combine readers behind campus, office, carrier-grade NAT or household networks.
3. **Batch D1 writes and add indexes:** use batching for multiple writes that form one logical operation. The Worker already uses D1 `batch()` for multi-row poll options and related article/comment deletion. The main comment-pagination query is already served by the existing `comments_by_article(article_id)` index without a temporary sort; adding a second composite index is not justified by the current SQLite query plan.
4. **Put static files on Pages:** already implemented using **GitHub Pages**. The static site and generated article pages are not routed through the Cloudflare Worker. The Worker is used for writes, optional live reads, exports and the AniList fallback. The inventory inspected on 2026-12-27 showed zero Cloudflare Pages projects, but that is not a reason to migrate hosting.

## Architecture evidence

### Static delivery is already the default

- `.github/workflows/update.yml` schedules a free GitHub Actions build every 15 minutes and deploys the `site/` directory through GitHub Pages when visitor-visible data changes.
- `scripts/build_data.py` creates `site/data/news.json`, home/discovery JSON, article exports, per-article JSON and anime lookup assets. It also embeds first-screen data in `site/index.html`.
- `site/nx-shim.js` reads those static JSON files for news, discovery, article listings and article detail. It calls the Worker for comments when live refresh is requested or the reader has posted, poll operations, and other write paths.
- This means static HTML, CSS, JavaScript, article pages and most data reads do not require a Worker invocation per asset/request.

**Decision:** keep GitHub Pages for the current low-cost deployment. Consider Cloudflare Pages only if there is a concrete need (custom domain/DNS consolidation, preview workflow, build integration or measured delivery issue) that outweighs migration and operational risk.

### Caching already present

- Browser-side AniList GraphQL results are cached in localStorage; the normal default TTL is 600 seconds, with longer TTLs for slower-changing detail/title data.
- Browser requests are coalesced through an in-flight promise map so simultaneous identical requests share one request.
- The Worker AniList fallback uses the Cloudflare Cache API with a 600-second cache lifetime for successful responses and applies a per-network request limit.
- The original FastAPI library has an in-memory TTL cache and single-flight request coalescing; the scheduled static builder imports this library to fetch source data.
- The static build runs on a 15-minute schedule and only deploys when the visitor-visible content fingerprint changes.

There is no LLM-generated answer to cache in the current public site. Adding an AI-response cache now would create unused code and a cache invalidation/privacy problem without reducing current spend.

**Future AI feature rule:** if an AI endpoint is introduced, cache only deterministic, non-personal responses. Key by normalized input plus model/version, prompt/template version and relevant context; use bounded TTL and size; never share private user-specific answers across users. Measure cache hit rate and saved tokens before keeping the feature.

### Limits and abuse controls

The Worker uses atomic D1 rate-limit statements keyed by a one-way hash derived from the Cloudflare network address:
- comments: 5 per network per minute;
- poll votes: 3 per network per minute;
- AniList fallback: 30 per network per minute;
- analytics pageviews: 30 per network per minute;
- Studio bridge: 60 per network per minute;
- failed admin attempts: 10 per network per minute.

The pageview endpoint also applies a 90-day retention policy. These are per-network controls, not proof of a unique human or account. They can affect multiple readers behind one public IP and can be bypassed by distributed networks.

**Decision:** retain action-specific per-minute controls for the anonymous phase. Do not label them as per-user limits. If reader accounts or a costly AI feature are later introduced, add account-level daily request/token budgets at that feature boundary, with a separate abuse limit and clear reset policy. Do not make every visitor register merely to enforce an unused AI quota.

### D1 batching and indexing

Observed D1 usage already batches multi-statement operations where atomicity matters:
- creating/updating a poll inserts its option rows with `env.DB.batch(...)`;
- deleting an article batches comment deletion and article deletion.

Single-row comment, vote and article writes do not benefit from artificial batching. A future multi-record import should validate the full batch first, cap its size, then use D1 batch operations with explicit all-or-nothing expectations.

The public comment cursor query is:

```sql
SELECT id,name,text,created
FROM comments
WHERE article_id=? AND id<?
ORDER BY id DESC
LIMIT ?
```

The existing `comments_by_article(article_id)` index is sufficient for the current SQLite/D1 query planner. A local SQLite `EXPLAIN QUERY PLAN` check returned:

```
SEARCH comments USING INDEX comments_by_article (article_id=? AND rowid<?)
```

It did not report `USE TEMP B-TREE FOR ORDER BY`; because `id INTEGER PRIMARY KEY` aliases rowid, SQLite can traverse the matching index in reverse order and apply the cursor bound. A proposed second composite index was experimentally tested and the planner still preferred the existing index. It was therefore removed rather than adding write/storage overhead without demonstrated benefit.

Other existing indexes observed:
- `hits(ip, what, t)` matches the atomic rate-limit lookup;
- `articles(anime_id)` supports anime/article associations;
- `page_views(created_at)`, `page_views(route, content_id, created_at)` and `page_views(referrer_host, created_at)` support analytics retention and aggregate queries;
- poll and poll-option indexes support schedule and option lookup.

**Decision:** do not add speculative indexes. Capture representative production-like row counts and query plans before any further index. Every additional index increases D1 storage and write amplification.

## Supplied ZIP assessment

The supplied `marimoblog-main.zip` contains commit `8d8f885ce9a8aa016855b5d8f52a097fc73749cf`, dated 2026-11-21. It is an older baseline with 21 files, not the current PR #6 working tree. It is useful for recovering the original site/backend but must not overwrite or replace the newer GitHub branches.

The current working branch contains the newer static-data shim, publication renderer, analytics sender and editorial assets. All implementation decisions above are based on the newer branch where available, with the ZIP used only as a historical cross-check.

## Verification performed

- Inspected current public site `site/nx-shim.js`, `site/config.js`, `scripts/build_data.py` and `.github/workflows/update.yml`.
- Inspected public Worker bridge code, fresh-install schema and analytics migration on their PR branches.
- Reproduced the comment query plan in SQLite using Node 22's `node:sqlite` and Python's SQLite.
- Added a small query-plan regression test in public PR #7. It checks both fresh schema and the original legacy schema and asserts the existing article index is used without a temporary sort.
- The new test passed locally: 2 tests, 2 passed, 0 failed.
- No migration, deployment, merge, production write, new quota or hosting change was performed.

## Next measured scaling work

1. Capture p50/p95/p99 Worker duration and D1 read/write counts when analytics is active; current source inspection is not a load test.
2. Benchmark the static build duration and output size over several scheduled runs; retain the content-fingerprint skip.
3. Measure article/comment row counts and use `EXPLAIN QUERY PLAN` on real query shapes before adding indexes.
4. If live AI features are added, instrument token usage and cache hit rate before selecting daily quotas or model routing.
5. Keep static asset requests off the Worker path and avoid introducing paid services until a measured limit requires them.


## Tracked static source footprint — 2026-12-27

A recursive Git tree inspection of the validated public PR #6 head `784dd96d5a1d5b8878143f767554d0f0a53eeec0` found 40 tracked files under `site/`, totalling **185,405 bytes (0.18 MiB)** before compression. The largest tracked sources were:

| File | Bytes |
|---|---:|
| `site/index.html` | 71,069 |
| `site/quizzes/index.html` | 15,033 |
| `site/nx-shim.js` | 12,244 |
| `site/media/index.html` | 9,170 |
| `site/library/index.html` | 6,802 |
| `site/privacy.html` | 4,660 |
| `site/article-images.js` | 3,620 |
| `site/legal.css` | 2,255 |

The 18+ original editorial SVGs are compact vector assets; all tracked SVGs together were 44,336 bytes in that tree. This is a **tracked-source footprint only**, not the complete deployed artifact or real per-session transfer. Generated `site/data/` JSON, generated article pages, runtime AniList cover/banner images, third-party fonts, and embedded media are not included in that measurement. The site shell itself is lightweight; external images and media are likely to dominate actual transfer. Measure the generated Pages artifact and browser network transfer on representative article, anime, Media Hub and quiz journeys before making a bandwidth-capacity claim.


## GitHub Pages capacity envelope and policy check

GitHub's current Pages limits document lists a **soft bandwidth limit of 100 GB/month**, a **1 GB published-site size limit**, and a **10-minute deployment timeout**. It also says the 10-builds-per-hour soft limit does not apply when building and publishing with a custom GitHub Actions workflow. The current MarimoBlog scheduled workflow runs every 15 minutes (four scheduled builds per hour), and the site is built through GitHub Actions.

Official provider reference: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

For a simple 30-day planning month at 1,000 daily sessions (30,000 sessions/month), 100 GB/month corresponds to a theoretical average of about **3.3 MB of GitHub Pages transfer per session**. The tracked `site/` source footprint measured above would be about **5.6 GB/month** if every one of the 30,000 sessions fetched every tracked site file once, before compression and browser caching. That is only a rough tracked-source ceiling: generated JSON/article pages are excluded from the Git tree measurement, and externally hosted images/fonts/embeds are not GitHub Pages transfer. The actual transfer must be measured from the generated deployment artifact and browser network logs.

**Policy caveat:** GitHub says Pages is not intended or allowed as free hosting for sites primarily directed at facilitating commercial transactions or providing commercial SaaS. MarimoBlog is currently a content blog, but before turning monetization into a transaction-heavy or SaaS-like product, review the current GitHub Pages terms and choose a hosting path that explicitly fits the business model. A CDN in front of Pages does not remove the need to comply with provider terms.


## D1 query-efficiency findings — 2026-12-27

Two avoidable database-cost risks were found and addressed in the proposed Worker branches:

1. **Poll option N+1 reads.** Studio's poll list and public poll history previously loaded nominees with one query per poll. They now load the poll rows once and fetch all related options in one query, grouping them in memory. The list is capped at 100 polls and history at 30. Poll IDs are passed as one JSON array binding and expanded with SQLite `json_each(?1)`, rather than using up to 100 individual placeholders. Cloudflare D1 documents a maximum of 100 bound parameters per query and explicitly recommends `json_each()` for lists. Official references: https://developers.cloudflare.com/d1/platform/limits/ and https://developers.cloudflare.com/d1/worker-api/prepared-statements/.

2. **Time-filtered hit scans.** The Worker reports recent hit counts with `WHERE t > ?` and periodically prunes old hits with `WHERE t < ?`. The existing `hits_by_ip(ip, what, t)` index cannot efficiently serve time-only predicates. A new `hits_by_time(t)` index is included in the fresh schema and additive existing-database migrations. Regression tests inspect `EXPLAIN QUERY PLAN` for both the count and cleanup statements and require the timestamp index to be used.

**Production verification:** a read-only query against the connected production `marimoblog` D1 database showed only `hits_by_ip` on the `hits` table; `hits_by_time` is not yet present in production. This is expected because no migration has been applied. Public PR #2's latest Worker CI **52058014643 passed**; public PR #4's refreshed analytics CI **52058077859 passed**; Studio PR #53's mirrored Worker/migration CI **52058155576 passed**. No database writes or migrations were performed.


## Privacy review: analytics network identifiers

A further review found that the first analytics draft used a plain SHA-256 digest of the network address plus a public month marker. Because the input space of public IP addresses is enumerable and the marker is in source code, that construction is vulnerable to offline dictionary matching; it should not be described as anonymous or irreversible.

The revised Worker uses **HMAC-SHA-256** with a dedicated server-side `ANALYTICS_HASH_SECRET` of at least 32 bytes. If the secret is absent or too short, the pageview endpoint fails closed with HTTP 503 before recording either a pageview or its pageview rate-limit hit. The key is never sent to browsers. The month marker remains part of the HMAC input so distinct-network estimates naturally rotate monthly; rotating the secret also resets continuity. The setup guide and privacy notice now describe this accurately.

This is still pseudonymous network-level measurement, not individual-person analytics: readers sharing an IP may be grouped, and the operator must protect the secret. The secret has **not** been provisioned and the Worker has **not** been deployed. The keyed-HMAC implementation passed public PR #4 Worker CI **52058368977**, its public privacy disclosure passed PR #6 site CI **52058462321**, and the Studio mirror passed CI **52058498630**. Configure the secret through Cloudflare's dashboard before enabling pageview collection.


## Current-branch reconciliation addendum — 2026-12-27

This audit was originally prepared against the PR #6 source snapshot and should be read as a source-level assessment, not a current production capacity certification. The active integration branch is `feature/media-hub-local-library`; the public PR #17 branch is based on an older ancestor and diverges from the current PR #6 head. Its docs are being ported separately rather than merging its stale workflow/test files over the newer PR #6 implementation.

The tracked-source byte count above is not the generated GitHub Pages artifact size or actual browser transfer. The 1,000-daily-visitor target remains unverified until a repeatable test measures realistic static page weights, API request mix, Worker p50/p95/p99 and error/429 rates, D1 reads/writes and egress with headroom. Do not describe the site as load-tested or guaranteed to support that target based on source size or provider quotas alone.

The authentication plan remains optional and guest-first. Supabase Auth is a proposed identity provider only; no project, OAuth credentials, production secret, schema change or deployment is part of this branch. Cloudflare Workers and D1 remain the application API/data layer; object storage remains a separate decision.
