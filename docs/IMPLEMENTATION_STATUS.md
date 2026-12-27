# MarimoBlog implementation status register

**Snapshot date:** 2026-12-27  
**Scope inspected:** public repository branch `feature/media-hub-local-library`; open PR metadata for public and Studio repositories; selected source files.  
**Purpose:** evidence-based companion to `docs/SITE_MASTER_PLAN.md`. This register is a snapshot, not a live dashboard.

## Status vocabulary

- **Present in source:** relevant code/page/schema is visible in the inspected branch.
- **PR proposed:** described in an open pull request; not considered integrated or deployed.
- **Partially evidenced:** some underlying pieces exist, but the complete user journey has not been verified.
- **Not verified:** current inspection did not establish implementation or behaviour.
- **Blocked / approval needed:** requires credentials, owner decision, rights review, migration, deployment or other explicit approval.

A PR description is evidence of intended scope and reported tests, not independent proof that the feature is merged, live or working in production.

## 1. Public site status

| Product area | Evidence observed | Status | Remaining verification/work |
|---|---|---|---|
| Static site shell and dark visual system | `site/index.html` exists on PR #6 branch; responsive styles and metadata are present. | Present in source | Browser-test all breakpoints, keyboard navigation and deep links. |
| Homepage | Existing homepage markup and client-side app shell. | Partially evidenced | Audit real module content, empty states, stale data and mobile hierarchy against master plan. |
| Anime discovery | `site/nx-shim.js` contains AniList GraphQL queries, local caching and fallback logic; homepage source includes anime-related UI. | Present in source | Verify provider terms, rate limits, actual API response handling, caching and outage fallback. |
| Anime detail | Detail GraphQL query includes synopsis, studios, characters, staff, relations and recommendations. | Present in source | Browser-test route, loading/error states, spoiler treatment, missing fields and cross-links. |
| Article listing/search/sorting | PR #1 proposes title/excerpt/category search, newest/discussed/title sorting, category filters and pagination. | PR proposed | Confirm PR dependency/base and tests on the current head; test zero/one/many results and sort stability. |
| Article detail and images | PR #3 describes static crawlable article pages; PR #6 describes inline HTTPS images with alt/captions/lazy loading. Existing renderer work is in the branch history. | PR proposed / partially evidenced | Test renderer against malformed Markdown, unsafe URLs, paragraphs, captions, galleries, mobile layout and rights records. |
| Articles/content supply | Production D1 read-only query previously found one short welcome article. Editorial plan contains 30 briefs. | Content gap evidenced in prior snapshot | Recheck production and staging separately before relying on the count; research/write/review articles before publishing. |
| News | Current navigation/UI and article categories exist; PR #1/#3/#6 cover article functionality and content portfolio. | Partially evidenced | No complete verified-news lifecycle has been demonstrated in public site; connect only approved, sourced items. |
| Guides/reviews/profiles/timelines | 30-piece portfolio includes these formats. | Planned content | Create and review actual content; ensure format-specific templates and navigation. |
| Media Hub | PR #6 describes provider allowlisting, click-to-load official embeds, provider caveats and standalone page. | PR proposed | Test each provider URL allowlist, blocked embeds, no-autoplay, mobile and privacy behaviour. |
| My Library | PR #6 describes local save/remove, JSON import/export, duplicate handling and clear-data controls with no account/server sync. | PR proposed | Verify data schema/versioning, malformed import, storage-full behaviour and browser-only network isolation. |
| Social follows | Public source contains Social follow form/list element IDs; Studio README package describes browser-local follows. | Present in source / partial | Verify UI and storage behaviour; distinguish follows from social-network API access. |
| Quizzes | Prior project history identifies Story Sense and Behind the Screen. | Partially evidenced | Re-run quiz regression tests and verify explanations, keyboard use, results and retry. |
| Polls | Public Worker schema contains poll table; Worker has poll-related code. | Present in source | Verify active/closed scheduling, results, abuse controls and UI. Do not claim verified one-person-one-vote. |
| Comments/community | Public Worker schema contains comments; Worker has public API and rate-limit helpers. | Present in source | Verify moderation, XSS handling, article ownership, rate limits, reports and policy. Full community spaces remain later-phase. |
| Trust/legal/SEO pages | PR #3 describes About, Editorial Policy, Privacy, Terms, disclosures, Contact/Corrections, robots, sitemap and static article SEO. | PR proposed | Confirm files and CI on the exact dependent branch; supply monitored contact address before launch. |
| Analytics | Public PR #4 proposes first-party privacy-limited pageview endpoint; PR #5 proposes browser sender. | PR proposed | Dependencies and D1 migration are not integrated; do not assume analytics currently collects pageviews. |
| SEO structured data | PR #3 describes canonical static article pages, metadata, BlogPosting JSON-LD and sitemap generation. | PR proposed | Validate rendered HTML, canonical URL, structured data and generated sitemap on staging. |

## 2. Public Worker and database

### Source observations

- `worker/worker.js` contains CORS handling, bounded JSON parsing, a SHA-256 network hash helper, rate-limit logic and a public AniList GraphQL fallback.
- `worker/schema.sql` defines `articles`, `comments`, `poll` and `hits` tables plus indexes and initial poll options.
- The schema seeds a welcome article only when the articles table is empty.
- PR #2 proposes an authenticated HMAC Studio publishing bridge and expanded public Worker features.
- PR #4 proposes a page analytics table/migration; PR #5 proposes the client-side sender.

| Capability | Status | Remaining work |
|---|---|---|
| Public article read/export | Present in source | Test exact route, output escaping, pagination/limits and public-only visibility. |
| Public comments | Present in source | Test validation, moderation, spam and safe rendering. |
| Poll voting | Present in source | Test atomicity, duplicate/abuse limitations and scheduled open/close states. |
| AniList fallback | Present in source | Test query restrictions, cache behaviour, rate limits and provider outage. |
| Authenticated Studio bridge | PR proposed (#2) | Verify dependency order, matching secrets without exposing values, signed staging smoke and idempotent retry. |
| Analytics endpoint/migration | PR proposed (#4) | Not active until dependencies, migration and deployment are explicitly approved and verified. |
| Public/private separation | Architecture and PR design documented | Perform security tests against deployed bindings and all routes before release. |

## 3. Public repository pull-request dependency map

The last GitHub search returned six open draft PRs:

| PR | Scope | Dependency / release note |
|---|---|---|
| [#1](https://github.com/MukeshFiroda01/marimoblog/pull/1) | Article search, sorting and site syntax checks | Foundation for later article/publication work. |
| [#2](https://github.com/MukeshFiroda01/marimoblog/pull/2) | Authenticated, idempotent Studio publishing bridge | Bridge foundation; staging signature/idempotency test still reported outstanding in PR description. |
| [#3](https://github.com/MukeshFiroda01/marimoblog/pull/3) | Publication trust, SEO and crawlable static articles | Depends on PR #1. |
| [#4](https://github.com/MukeshFiroda01/marimoblog/pull/4) | Privacy-first analytics API and D1 migration | Depends on PR #2; migration prepared, not applied per PR description. |
| [#5](https://github.com/MukeshFiroda01/marimoblog/pull/5) | Browser pageview sender | Depends on PRs #3 and #4. |
| [#6](https://github.com/MukeshFiroda01/marimoblog/pull/6) | Media Hub, local library and inline article imagery | Based on publication-readiness foundation; must be reviewed against dependency chain before integration. |

All six were returned as open and draft by the last search. This does not establish current CI state or mergeability. Do not merge by number order alone; verify base/head, conflicts, CI and dependency graph first.

## 4. Studio status

The Studio repository is separate. Its root `README.md` describes the v2.1 browser-first setup package and explicitly says it has not been deployed. Attempts to fetch `index.html`, `studio/index.html` and `worker/worker.js` at guessed paths returned 404; this is a path mismatch, not evidence that Studio has no application source.

The latest open-PR search surfaced the following work:

| PR | Scope | Reported status / caveat from PR description |
|---|---|---|
| [#13](https://github.com/MukeshFiroda01/marimoblog-studio/pull/13) | Private research ledger schema | Migration proposed; not applied. |
| [#14](https://github.com/MukeshFiroda01/marimoblog-studio/pull/14) | Research registry overview | Depends on #13; research controls default OFF. |
| [#15](https://github.com/MukeshFiroda01/marimoblog-studio/pull/15) | Curated publisher source seed | Metadata only; source/rights review required; no feed fetch. |
| [#16](https://github.com/MukeshFiroda01/marimoblog-studio/pull/16) | Safe RSS/Atom parser and browser Worker bundling | Parser/build foundation; not itself ingestion. |
| [#17](https://github.com/MukeshFiroda01/marimoblog-studio/pull/17) | Manual allowlisted RSS ingestion | Manual-only; no schedule, activation, draft generation or publishing. |
| [#18](https://github.com/MukeshFiroda01/marimoblog-studio/pull/18) | Guarded source management controls | Source activation and research controls default OFF; owner rights attestation required. |
| [#19](https://github.com/MukeshFiroda01/marimoblog-studio/pull/19) | Metadata-only research inbox | Inbox empty until migrations and manual source activation/fetch. |
| [#20](https://github.com/MukeshFiroda01/marimoblog-studio/pull/20) | Manual cross-source clustering | Human grouping only; not independent factual corroboration. |
| [#21](https://github.com/MukeshFiroda01/marimoblog-studio/pull/21) | Human-reviewed claim/evidence ledger | Evidence limited to stored RSS title/summary metadata; human source reading still required. |
| [#23](https://github.com/MukeshFiroda01/marimoblog-studio/pull/23) | Reviewable duplicate-candidate detection and editorial workflow | PR description reports 164 tests passing; approval binds exact content/evidence; controls default OFF. |
| [#53](https://github.com/MukeshFiroda01/marimoblog-studio/pull/53) | First-party audience analytics dashboard | PR description reports 165 tests passing; depends on public analytics chain; migration not applied. |

Other open Studio PRs exist in the search results, including alert reliability and duplicate-discovery work. The table above focuses on the editorial and analytics workflow; it is not a complete Studio PR inventory.

### Studio facts not yet verified

- Actual default branch source file locations and generated bundle path.
- Current deployed Studio UI version and authentication state.
- Whether PRs #13–#23 form a clean, mergeable dependency chain.
- Whether staging private D1 contains matching migrations.
- Whether Studio review/publishing controls remain OFF in deployed configuration.
- Whether the signed bridge is configured and staging-tested end-to-end.

## 5. Infrastructure facts and constraints

- The user previously verified 11 Cloudflare plugin connections.
- The first nine account inventory showed Workers/D1 resources only in the primary and second accounts; the final two profiles were authenticated but not yet included in the full resource inventory.
- Primary account resources previously identified: `marimoblog-api`, `marimoblog-api-staging`, `marimoblog`, `marimoblog-staging`.
- Second account resources previously identified: `marimoblog-studio-api`, `marimoblog-studio-api-staging`, `marimoblog-private`, `marimoblog-studio-staging`.
- R2 inventory previously returned Cloudflare error 10042; R2 availability remains unverified.
- Never put secret values in this register, logs, commits or public source.

## 6. Immediate work queue

1. **Reproduce the article listing/detail issue** on a browser using the exact PR branch and staging API configuration; record URL, console/network errors and expected/actual output.
2. **Resolve public PR dependency graph** by inspecting each PR base/head, changed files, mergeability and latest CI. Do not merge.
3. **Audit Studio source tree** using repository root contents/tree discovery rather than guessed paths; map canonical source and generated bundle.
4. **Verify staging database migrations and Worker bindings read-only**; do not apply migrations.
5. **Build article content only after source research and editorial review**, keeping all new work as drafts.
6. **Run the complete public and Studio test suites** from their exact PR heads and record logs/artifacts.

## 7. Explicit non-authorisations

This register does not authorise:
- merging or closing PRs;
- production or staging deployment;
- applying D1 migrations;
- changing secrets, bindings, domains, DNS or Cloudflare settings;
- activating source ingestion, research automation or publishing controls;
- publishing, scheduling or deleting articles;
- sending social posts, emails or notifications.

## 8. Update protocol

At each substantial work batch, update this file with:
- date and exact branch/commit;
- exact commands/tests and pass/fail counts;
- staging environment and route tested;
- screenshots/log references where available;
- known limitations and unresolved blockers;
- status changes supported by new evidence.

Never upgrade a status based solely on a PR title, roadmap entry, commit existence or prior assistant summary.


## 9. Read-only refresh — 2026-12-27

This section supersedes older inventory notes above where they differ. Full evidence and limitations are in [the integration audit](INTEGRATION_AUDIT_2026-12-27.md).

### Cloudflare: all 11 connections inspected

- All 11 connected Cloudflare profiles were queried. Exactly two accounts contain MarimoBlog resources; the other nine returned zero Workers, zero D1 databases and zero Pages projects.
- Public account: `marimoblog-api`, `marimoblog-api-staging`, D1 `marimoblog`, D1 `marimoblog-staging`.
- Studio account: `marimoblog-studio-api`, `marimoblog-studio-api-staging`, D1 `marimoblog-private`, D1 `marimoblog-studio-staging`.
- Aggregate observed inventory: 6 Workers, 4 D1 databases, 0 Pages projects. The GitHub Pages workflow is the configured public hosting path.
- Zone inventory remains unverified because the attempted zones endpoint returned HTTP 404. R2 remains unverified because the earlier API attempt returned Cloudflare error 10042.

### Production and staging D1 evidence

All SQL was read-only and reported zero rows written.

| Database | Articles | Comments | Other relevant state |
|---|---:|---:|---|
| Public production `marimoblog` | 1 | 0 | Only article is “Welcome to marimoblog”; no `page_views` table |
| Public staging `marimoblog-staging` | 1 | 0 | No `page_views` table |
| Studio production `marimoblog-private` | — | — | Base Studio schema only; zero drafts; research ledger/provenance/duplicate tables absent |
| Studio staging `marimoblog-studio-staging` | — | — | Research/provenance/claim/duplicate schema present; four seeded sources inactive; no research items |

Staging `editorial_controls` are all OFF: `master_enabled=0`, `research_enabled=0`, `publishing_enabled=0`. This must remain the posture until explicit review and release approval.

### GitHub CI follow-up

- Public PR #1's earlier failure was a workflow-scope defect: its branch invoked publication-readiness and static-renderer tests that did not exist in its tree.
- Fixed the PR #1 workflow in commit `219e3d35f2c251a57a35cb8bd0e2eac7637fefcb` by keeping only checks available in that branch. The new `verify` run completed successfully.
- Public PR #2, #3, #4, #5 and #6 had successful inspected runs on their then-current heads; Studio PR #23 and #53 had successful inspected runs.
- Studio PR #26's exact inspected head did not return a matching pull-request workflow run, so current-head CI remains unverified.
- Public PR #5 still has a dependency mismatch: its code posts to `/api/analytics/pageview` from PR #4, but PR #5's base is PR #3. Its green isolated CI is not proof of combined integration.

### New research artifacts

- [Source-checked news queue](research/NEWS_QUEUE_2026-12-27.md): Kagurabachi April 2027 date, LONA / HIDIVE regional caveat, Winter 2027 lineup guide and a held India connected-car lead.
- [GitHub + Cloudflare integration audit](INTEGRATION_AUDIT_2026-12-27.md): detailed account inventory, D1 facts, PR dependency analysis and next safe work queue.

### Still not done

- Real browser reproduction of article listing/detail navigation.
- End-to-end test against a Pages preview with current static export and current staging Worker.
- PR #5 combined integration with both PR #3 and PR #4.
- Full independent current-head CI verification for Studio PR #26.
- Title-by-title India availability audit for the Winter 2027 seasonal guide.
- Editorial review, rights review and publication approval for all article drafts.

No Worker deployment, D1 migration, secret change, PR merge, production data write, research activation or article publication occurred in this refresh.


## 10. Editorial batch completed — 2026-12-27

- Added `02-kagurabachi-april-2027.md`: a sourced report distinguishing the confirmed Japanese premiere date from international streaming territory.
- Added `03-lona-spring-2027.md`: a sourced WIT Studio / HIDIVE report with the India territory caveat stated cautiously.
- Added `04-winter-2027-india-guide.md`: a region-aware seasonal guide based on Crunchyroll's title-level availability fields; broad territory wording is kept separate from explicit India/Indian Subcontinent listings.
- Improved `01-power-systems.md` with sourced case studies from Fullmetal Alchemist, Hunter x Hunter and Jujutsu Kaisen. It now contains early-series spoilers and is no longer marked spoiler-free.
- Updated `docs/LAUNCH_EDITORIAL_PLAN.md` to reflect the four current article drafts and their actual publication status.
- All four remain unpublished drafts. No Studio production draft was created, no D1 row was written, and nothing was scheduled or published.
- Each draft still needs human editorial review. Time-sensitive dates and territory availability must be rechecked before approval; third-party franchise imagery remains excluded unless rights are explicitly established.


## 11. Final CI / stacked-PR follow-up — 2026-12-27

- Public PR #6 head `bf8438faa99e162427bc24ff0a34e274154521fd` completed GitHub Actions run `52008650482` successfully. All 10 substantive site checks passed, including article JavaScript, publication readiness, static article rendering/sitemap, official media embeds and account-free library.
- Public PR #1 CI repair remains green at commit `219e3d35f2c251a57a35cb8bd0e2eac7637fefcb`.
- Studio PR #26 targets `feature/reviewable-duplicate-candidates`, but the default-branch `ci.yml` only triggers pull-request checks for `main`. A workflow change on PR #26's head alone cannot guarantee a run because GitHub reads the default-branch workflow trigger.
- Created draft Studio PR #54, [Run Studio CI for stacked duplicate-discovery PRs](https://github.com/MukeshFiroda01/marimoblog-studio/pull/54), adding the known stacked base branch to the default workflow's PR trigger filter. PR #54 is open, draft and mergeable; its own CI run `52008743194` completed successfully.
- PR #54 was not merged. PR #26 therefore remains without verified current-head CI until the CI-trigger change is approved/merged and PR #26 is re-run.
- Public PR #5's dependency mismatch remains unresolved: pageview sender PR #5 targets PR #3 but needs Worker route/schema from PR #4. No production analytics endpoint or `page_views` migration is deployed.


## 12. Additional India-focused editorial item — 2026-12-27

- Added `05-crunchyroll-manga-india.md`, covering the December 7 catalogue expansion of 60+ manga titles in India, with the Ultimate Fan membership caveat sourced from Crunchyroll's October launch announcement.
- Added its source-checked brief to `docs/research/NEWS_QUEUE_2026-12-27.md` and updated `docs/LAUNCH_EDITORIAL_PLAN.md`.
- Current editorial draft count is now five: one analysis, three news reports and one seasonal guide. All five are unpublished; catalogue and pricing terms need a final pre-publication recheck.


## 13. Public Articles issue — verified diagnosis, not a claimed fix

- Latest inspected public `update-site` workflow on `main`: run `52008542969`, successful deployment from main commit `af5a9e343973050e72fb4d01bc801712f04e105d`.
- Main source contains the `#/articles` listing route, `#/article/{id}` detail route, and `nx-shim.js` list/detail API fallback. The deployed public Worker source contains the corresponding GET article routes.
- Production D1 contains one record only: ID 1, “Welcome to marimoblog”, with a 118-character placeholder body. No substantive editorial collection is in production.
- The improved static article renderer, SEO article pages, media placement and richer article experience are still on open draft PR branches, not on deployed main.
- Best-supported diagnosis: the live site has a very thin placeholder content state and the improved article system is not deployed. A confirmed browser-side failure is **not** established; real browser console/network/deep-link reproduction remains outstanding.
- Detailed evidence: `docs/INTEGRATION_AUDIT_2026-12-27.md`, section 10.


## 14. Original article cover assets — 2026-12-27

- Added four original, franchise-neutral SVG covers under `site/assets/editorial/` for the Kagurabachi date report, LONA report, Winter 2027 India guide and Crunchyroll Manga India report.
- Added cover references, descriptive alt text and in-house rights metadata to each matching draft.
- Checked all four SVGs for balanced element tags, absence of scripts and absence of external image references; all passed.
- Checked each draft's cover path resolves to an existing asset and that alt text/rights notes are present; all four passed.
- These are original editorial graphics, not copied anime key art, posters, manga covers or character likenesses. They are on the PR #6 feature branch and are not deployed to the live site.


## 15. Public/Studio integration audit update — 2026-12-27

- Reconciled PR #5's browser pageview sender into PR #6 because both sibling PRs changed the same article renderer, SPA shell and privacy page. PR #6 now contains SPA tracking, generated static-article tracking, the privacy disclosure and a dedicated contract test.
- Added `tests/pageview-tracking.test.py` and wired it into PR #6 CI. Source-level contract checks passed; latest PR #6 CI run `52010738892` was queued at the time of the audit. New head before this status-register commit: `35e8abd7505edeb77c17d298f782e37df5ba78d5`.
- PR #5 remains an open sibling draft; do not merge it separately after PR #6 absorbs its sender. PR #4 is still required for the analytics API and D1 schema.
- Read-only Cloudflare inspection reconfirmed no `page_views` table in public production or staging. PR #4's migration has not been applied.
- Studio PR #13–#21 overlap heavily and are not independent merge steps. PR #23 is the consolidated candidate; PR #25 and #26 and #53 are stacked on PR #23. PR #23, #25 and #53 have successful CI; PR #26 lacks current-head CI. PR #54's CI-trigger repair has successful CI but remains unmerged.
- Studio staging is provisioned with the research/duplicate-discovery schema and a deployed durable-discovery Worker, but its master/research/publishing controls are all OFF; all four seeded sources are inactive; research items, clusters and duplicate candidates are zero; scan state is idle at generation 0.
- Studio production remains on the older PR #10 Worker and base schema, without research-ledger tables. No production research automation is active.
- Full branch graph, exact run IDs, resource state and safe integration sequence: `docs/INTEGRATION_AUDIT_2026-12-27.md`, section 11.


## 16. Integrated pageview CI completed — 2026-12-27

- PR #6 now includes the pageview sender previously isolated in sibling PR #5, including the generated static article pages and privacy notice.
- Added a dedicated route/payload/privacy contract test. The first run found and exposed a malformed test regex; fixed the test parser rather than weakening the assertion.
- Full PR #6 workflow run `52010862841` passed at head `f29d4ff2bc2e6385cdbf2baf7af1229f3467c564`. The suite covered JavaScript syntax, article image renderer syntax, title matching, publication pages/SEO, static article rendering/sitemap, media embeds/local library, and the new pageview tracking contract.
- PR #6 remains a draft, targets PR #3's branch, and has not been merged. GitHub reports it mergeable with state `unstable`.
- PR #4's Worker endpoint and D1 migration remain separate prerequisites. Public production and staging still have no `page_views` table.


## 17. Studio PR #26 current-head validation — 2026-12-27

- Hardened duplicate-discovery persistence against concurrent editorial changes: token indexing now rechecks eligibility, and candidate insert/refresh rechecks both item statuses and shared-cluster membership.
- Added a regression test for ignored-item and shared-cluster changes between retrieval and persistence.
- The first CI run passed all 181 tests but failed the generated browser-only bundle freshness check. Updated the committed bundle to match the source.
- Full PR #26 workflow run `52011328397` then passed at head `7c0ebdbf01ce3257c7de389a2081990c24dc1c12`: syntax/build, all 181 tests, and bundle freshness.
- These latest source/bundle changes remain branch-only. Studio staging still runs the earlier PR #26 build; no new staging deployment or migration was performed.
- PR #54 is a proactive default-branch trigger improvement, not a prerequisite for the current PR #26 CI: PR #23's own workflow includes the stacked base branch and PR #26 now has a green current-head run.


## 18. Additional researched launch article — 2026-12-27

- Added `06-railgun-f-season-4.md` covering the official title reveal for `A Certain Scientific Railgun F`, returning director/studio and four principal cast members.
- Verified against the official Toaru Project video and independent Japanese/English reporting. The draft explicitly avoids inventing a premiere date, international streaming platform, India availability, meaning of “F”, or a confirmed full manga-arc adaptation.
- Added an original abstract electric-city SVG cover and validated its element balance, absence of scripts/external image references, draft path, alt text and in-house rights metadata.
- Added the story to `docs/research/NEWS_QUEUE_2026-12-27.md` and updated the 30-piece launch tracker.
- Current researched/written draft count is six: one analysis, four news reports and one seasonal guide. All six remain unpublished and require human editorial review.


## 19. Latest public-site verification — 2026-12-27

- The latest public PR #6 head before this status update is `d1ff80ae6c32d3911d6565a9a42520622737b6a6`.
- Full site-quality workflow run `52011667870` passed: inline JavaScript, article-image renderer, title matching, publication/SEO checks, static article rendering/sitemap, Media Hub/local library and SPA/static pageview contract.
- The latest editorial batch also passed the same site-quality workflow; no public deployment or publication occurred.


## 20. Cloudflare inventory completed across all 11 connections — 2026-12-27

- Inspected the final two Cloudflare accounts read-only: both have zero Workers, D1 databases, Pages projects, zones, KV namespaces and Queues.
- Their R2 endpoints return Cloudflare error 10042 because R2 is not enabled through the Dashboard; bucket inventory remains unavailable, not assumed empty.
- Combined with the first nine profiles, the known Workers/D1/Pages/zones/KV/Queues inventory now covers all 11 authenticated connections.
- MarimoBlog's listed resources remain concentrated in the Primary and Second account profiles; no additional free infrastructure was discovered in profiles 3–11.
- Detailed inventory: `docs/INTEGRATION_AUDIT_2026-12-27.md`, section 14.


## 21. Public Worker/D1 binding separation verified — 2026-12-27

- Production `marimoblog-api` binds to public production D1; staging `marimoblog-api-staging` binds to public staging D1.
- Expected secret binding names were confirmed without reading values. No bindings, secrets or Worker settings were changed.
- Detailed IDs, origin allowlists and compatibility dates are recorded in integration audit section 15.


## 22. Additional major franchise draft — 2026-12-27

- Added `07-gundam-rg-xarx-zero-april-2027.md` covering the official April 2027 Fuji TV debut announcement, second PV, additional cast, new mobile suits and shared anime/game RG Project universe.
- Cross-checked against official Japanese and English Gundam announcements plus MANTANWEB, Crunchyroll News and Anime Corner.
- The draft distinguishes Japan's Fuji TV broadcast from the official North America announcement and does not claim an India streaming deal or worldwide simulcast.
- Added an original abstract orbital SVG cover; checked frontmatter, image reference, alt text, rights metadata and absence of scripts/external image references.
- Updated the news research queue and 30-piece launch tracker. Current researched/written draft count is seven: one analysis, five news reports and one seasonal guide. All remain unpublished.


## 23. Performance, image-safety and editorial-count follow-up — 2026-12-27

- Added `tests/article-image-security.test.py` and wired it into `site-quality.yml`. It checks credential-bearing HTTPS URLs, path traversal, HTTP, JavaScript and data URLs, plus HTML injection attempts in image alt text/captions. Latest push workflow run `52013491152` completed successfully; all site-quality steps passed, including the new test.
- Corrected the launch editorial plan count: seven current drafts = one analysis, five news reports and one seasonal guide; 23 of the 30 launch pieces remain. All seven are unpublished and require human editorial review.
- Reviewed the supplied ZIP: it is historical commit `8d8f885ce9a8aa016855b5d8f52a097fc73749cf` from 2026-11-21, not the current PR #6 branch. It must not overwrite newer source.
- Added a source-backed performance/cost audit in PR #8. Static delivery already uses GitHub Pages; current public flows have no live AI-reply endpoint; existing browser/Worker/build caches are in place; generic daily per-user limits are not appropriate for anonymous readers.
- Added PR #7 query-plan regression tests. SQLite `EXPLAIN QUERY PLAN` confirms the existing `comments_by_article(article_id)` index serves descending cursor pagination without a temporary sort in both fresh and legacy schemas. A proposed composite index was removed as redundant. Worker quality run `52013381438` passed.
- The Worker already uses D1 `batch()` for multi-row poll option operations and related article/comment deletion. No speculative indexes or daily quotas were added.
- No D1 migration, Worker deployment, PR merge, secret change, production write, research activation or publishing occurred.


## 24. Eighth launch draft and expanded image-security validation — 2026-12-27

- Added `docs/launch-drafts/08-character-transformation.md`, an evergreen analysis using three independently sourced case studies: Thorfinn in `Vinland Saga`, Mob in `Mob Psycho 100`, and Violet in `Violet Evergarden`.
- Primary/creator/production interviews were used to check the examples, including Makoto Yukimura's explanation of the Thorfinn transformation, the `Vinland Saga` Season 2 staff interview, Yuzuru Tachikawa's `Mob Psycho 100` interviews, and the official `Violet Evergarden` film producer interview.
- Added two original SVG assets: `character-transformation-cover.svg` and `character-transformation-cycle.svg`. Both are included in the editorial rights/asset validator.
- Updated the launch tracker: eight researched/written drafts = two analyses, five news reports and one seasonal guide; 22 of 30 launch pieces remain. All eight remain unpublished and require human review.
- Latest site-quality push run `52013763837` passed. Its editorial validator explicitly reported: **8 drafts, 10 original SVG assets**. The new image-security test and all other site-quality steps passed.
- PR #6 remains open, draft and mergeable. No merge, publishing, deployment, migration, secret change or production write occurred.


## 25. Ninth launch draft — foreshadowing and narrative payoff — 2026-12-27

- Added `docs/launch-drafts/09-foreshadowing.md`, an evergreen craft analysis explaining setup, echo, reframe and consequence.
- The *Odd Taxi* case is checked against the Japan Media Arts Festival award entry and an IMAGICA GROUP creative dialogue with director Baku Kinoshita. The *Attack on Titan* case is checked against interviews with editor Shintaro Kawakubo and creator Hajime Isayama.
- Added two original SVG assets: `foreshadowing-cover.svg` and `foreshadowing-payoff-map.svg`.
- The launch tracker now has nine researched/written drafts: three analyses, five news reports and one seasonal guide; 21 pieces remain from the 30-piece launch target. All remain unpublished.
- Latest site-quality run `52013976731` passed. Editorial validation reported **9 drafts, 12 original SVG assets**; the image-security, article-renderer, Media Hub/library, pageview and remaining site checks also passed.
- PR #6 remains draft/open/mergeable; no production publish, merge, migration, deployment, secret change or production write occurred.


## 26. Community poll API mismatch corrected and quiz contract added — 2026-12-27

- Source comparison found the standalone quiz page still expected the legacy poll shape `[{option,votes}]` and posted `{option}`, while the current public Worker returns an active poll object with `options[{id,label,votes}]` and requires `{poll_id,option_id}`.
- Updated `site/quizzes/index.html` to render the current poll title/category/close time, display the current option labels and vote percentages, submit the numeric poll/option IDs, and scope the local browser reminder to each poll ID. The two standalone quizzes remain account-free and continue to work if the poll API is unavailable.
- Added `tests/quizzes.test.py` to validate all ten quiz questions/explanations and the current Worker poll contract; wired it into `site-quality.yml`.
- Latest site-quality run `52014342508` passed, including the new quiz/poll contract test, image-security test, renderer tests and editorial validator. Editorial validator reported **9 drafts, 12 original SVG assets**.
- PR #6 remains open/draft/mergeable. The poll page is still not live until the matching Worker/poll migration is deployed through the approved integration sequence; no deployment or D1 migration was performed.


## 27. Tenth launch article and poll race-condition hardening — 2026-12-27

- Added `docs/launch-drafts/10-antagonist-argument.md`, an analysis of ideological conflict using *Vinland Saga*. Evidence includes official anime-production interviews with Makoto Yukimura and Shuhei Yabuta, Kodansha's editorial retrospective and a creator interview covering the contrast between Thorfinn and Canute.
- Added two original, franchise-free SVG assets: `antagonist-argument-cover.svg` and `antagonist-argument-map.svg`. No screenshots, character art, logos or third-party images are used.
- Current article portfolio: **11 drafts** — five analyses, five news reports and one seasonal guide — with **16 original SVG assets**. All eleven remain unpublished and require human review.
- The 30-piece launch target also includes three interactive experiences. Two quizzes are implemented. The community poll UI is implemented, but its scheduled-poll API/schema depends on public PR #2. Thus 13 of 30 pieces are prepared/implemented and 17 remain: five analyses, three watchlists, three reviews, three profiles, two timelines and poll backend integration.
- Additional poll resilience: if a poll closes between a successful vote and the follow-up active-poll read, the quiz page now handles a null response without throwing a JavaScript error. The quiz/poll contract test asserts this case.
- Site-quality runs `52051646715` and `52051717704` passed with 11 drafts and 16 SVG assets. A later documentation-only integration-audit update has queued run `52051849304`.
- No production merge, migration, deployment, publication, secret change or production write occurred.


## 28. Media Hub library-label UX improvement — 2026-12-27

- The Media Hub previously saved every link with the generic page title `MarimoBlog Media Hub`, making a reader's local library difficult to scan.
- Added an optional 120-character title/note field. When blank, the saved entry derives a compact fallback label from the validated URL's hostname and path. Values are rendered as text in the library, not HTML.
- Added a regression test for the label field, length cap, fallback and removal of the generic document-title behaviour.
- Site-quality run `52051530843` passed after the poll-race and Media Hub label changes; the later latest-head run `52051646715` also passed with 11 drafts and 16 SVG assets.
- No backend, account, API, storage migration or production change was introduced.


## 29. Eleventh launch article — mystery, suspense and surprise — 2026-12-27

- Added `docs/launch-drafts/11-mystery-suspense-surprise.md`, a sourced narrative-craft analysis distinguishing information gaps, anticipation and expectation reversal.
- Sources include a recorded Alfred Hitchcock interview held by the Digital Library of Georgia, a Library of Congress-hosted narrative-theory text, the Stanford Encyclopedia of Philosophy and interviews/creative dialogue with *Odd Taxi* director Baku Kinoshita and its production team.
- Added two original SVG assets: `mystery-suspense-surprise-cover.svg` and `mystery-suspense-surprise-map.svg`.
- Current portfolio: **11 unpublished article drafts** (five analyses, five news reports and one seasonal guide), **16 original SVG assets**, plus two implemented account-free quizzes. The community poll interface is built but still depends on PR #2's scheduled-poll API/schema.
- Total launch coverage: **13/30 prepared or implemented; 17 remain** (five analyses, three watchlists/recommendation guides, three reviews/comparisons, three character/universe profiles, two timelines/watch-order guides and poll backend integration).
- The eleventh draft is still editorial work-in-progress; all eleven require human review, source/rights checks and final rendering review. No article is published or scheduled.


## 30. Latest integrated source-quality snapshot — 2026-12-27

- Latest PR #6 head: `8915b7b31a4f9be474ce9c0c1dbe73b9a97b23d9`. Site-quality run `52051988203` passed. It validates article routes/rendering, publication pages/sitemap, image safety, Media Hub/local library, all ten quiz questions and poll contract, SPA/static pageview privacy contract, and **11 editorial drafts / 16 original SVG assets**.
- The preceding CI run `52051383887` failed only because the newly authored cover SVG contained an unescaped ampersand. That defect was corrected to `&amp;`; the subsequent run `52051500335` passed, and the latest-head run above passed again. The failure was not hidden or waived.
- Public PRs #1, #2, #3, #4, #6, #7 and #8 are open drafts and GitHub currently reports them mergeable. PR #8 is documentation-only; its one-file branch was refreshed onto the current PR #6 head and is now one commit ahead, zero behind. PR #5 is superseded by the pageview sender integrated into PR #6.
- Studio PRs #23, #25, #26, #53 and #54 are open drafts and currently mergeable; their latest inspected CI runs succeeded. PR #26's test log reports **181 passed, 0 failed**. Older Studio PRs #13–#22 remain open historical/overlapping proposals and must not be merged individually without reconciliation.
- No PR merge, production/staging migration, Worker/Pages deployment, article publication, editorial-control activation, secret change or production write occurred.


## 9. Editorial tracker correction — 2026-12-27

The launch-draft inventory now contains **14 unpublished article drafts**: 8 analyses, 5 news explainers and 1 seasonal guide. Two interactive quizzes are implemented and their 10 questions/explanations are covered by the current site-quality CI. The community poll UI and current Worker request/response contract are also covered by tests, but a live end-to-end smoke test remains outstanding. The prepared launch count is therefore 16/30 (14 article drafts + 2 quizzes), not 17/30; the poll shell is excluded until its deployed backend journey is verified.

The draft sequence is now unique and continuous: `12-found-family-stories.md`, `13-anime-sound-design-silence.md`, and `14-training-arc-earned-growth.md`. All remain unpublished and require human editorial review.



## 32. Live news-feed QA, non-destructive coverage clustering and progress refresh — 2026-12-27

### Browser evidence

- Read-only browser QA navigated the paginated news feed through its own Next control. Both inspected pages rendered 12 cards; no visible loading/empty-state error or card-layout inconsistency was observed.
- Page 1 contains two cards with the exact headline **“Horror Manga Creator Hideshi Hino Dies at 80”**. Their source URLs are different:
  - Anime News Network: `https://www.animenewsnetwork.com/news/2026-12-26/horror-manga-creator-hideshi-hino-dies-at-80/.245246`
  - MyAnimeList News: `https://myanimelist.net/news/75097842?_location=rss`
- These are separate publisher reports about the same event, not the same source URL. The correct response is to identify related coverage, not silently delete one publisher's report.
- Page 2 contains four headlines about the Black Clover final-season announcement and two about the Cosmic Princess Kaguya! spinoff. They are potential event-level overlaps; the browser check did not open external sources to verify article-body equivalence.
- Exact headline duplicates across the two inspected pages were not observed. Browser DevTools console and network-level failures were not available to this inspection.

### Implementation added on public PR #6 branch

- Added `scripts/news_quality.py`, a conservative, deterministic, non-destructive title-clustering helper.
- Added the helper to `scripts/build_data.py` before static feed export and content fingerprinting.
- News cards now display a **Related coverage · N** label when a card belongs to a cluster. Every original card, publisher name and source URL is retained; this does not merge, suppress or rewrite reports.
- The clustering is a review aid based on normalized headline overlap, not proof that two articles contain identical reporting. It is intentionally limited to news items.
- Added seven tests covering exact Hideshi Hino duplicate headlines, the exact four Black Clover titles and two Kaguya titles observed in the live feed, unrelated topics, non-news exclusion, deterministic IDs, no input mutation, build-pipeline wiring and card-label wiring.
- Latest public PR #6 head: `9d5b0f71ad4fe875274d93d5b2fffb59c186123a`. Site-quality run **52063430479 passed**; every workflow step succeeded, including the new clustering tests, article-list runtime fallback, image security, Media Hub/library, quiz/poll contract, pageview privacy contract and editorial asset validation.
- This code is on the unmerged PR branch. The production news feed has not received the new label because no deployment or merge occurred.

### Current PR and integration snapshot

- Public PR #6: open draft, GitHub mergeable; 246 commits ahead / 0 behind its base at inspection. Latest site-quality CI above passed.
- Public PR #17: open draft, mergeable; 23 ahead / 4 behind its base. Refresh it against the latest PR #6 branch before integration.
- Public PR #7: open draft, **not mergeable**; 8 ahead / 24 behind its base. Its D1 pagination optimization is not a release blocker but needs ancestry reconciliation and fresh CI.
- Public PR #1 and #2 each show 3 commits behind their base but are reported mergeable; PR #3 remains based on PR #1 (23 ahead / 0 behind), and PR #4 remains based on PR #2 (22 ahead / 0 behind). Validate the combined dependency chains rather than merging isolated PR heads.
- Studio PR #26: open draft, mergeable; 141 ahead / 0 behind PR #23 at inspection. Studio PR #53: 18 ahead / 0 behind; PR #55: 2 ahead / 0 behind. PR #23 itself is 273 ahead / 2 behind its base and requires a fresh base review.
- Studio PR #56 adds preview-first bulk Markdown import, based on PR #26. Its inspected head `6f6af1e42247ec1fc50a41f8120f5f305c42e412` passed CI run **52062246488** (182 tests, zero failures). The importer creates private drafts only; it has not been deployed or used against staging.

### Plan progress and remaining work

- Editorial launch collection: **16/30 prepared or implemented (53.3%)** = 14 unpublished article drafts + 2 quizzes. **14 pieces remain**: 2 analyses, 3 additional watchlists/recommendation guides, 3 reviews/comparisons, 3 character/universe profiles, 2 timelines/watch-order guides and the poll backend experience. The 14 current article drafts still need human editorial, source freshness, spoiler, accessibility and visual-rights review.
- Phase 0 audit/source-of-truth work is substantially complete. Phase 1 reading foundation is implemented in source and CI-tested but still needs complete route/browser/device and integrated staging verification. Phases 3–5 remain partially complete; AniList failure behaviour, full local-library browser acceptance and live poll scheduling/results are outstanding.
- Studio research, duplicate-candidate and draft-import foundations are substantially implemented and CI-tested. Current staging still runs an earlier build; authenticated endpoint smoke tests, real concurrent D1 race tests, failure injection and full Studio-to-public publishing E2E remain outstanding.
- Approximate implementation-only estimates, not launch-readiness scores: public product **about 60%**, Studio **about 70%**. Editorial collection is separately measurable at 53.3%. Release readiness is materially lower because no current-head integration has been staged, no production release has been approved, and the content has not completed human sign-off.
- Remaining release work: reconcile stacked PR ancestry; run current combined public/Studio CI; validate staging-only schema/migrations and matching Worker deployments after explicit approval; exercise signed publishing, poll, analytics and recovery end-to-end; complete the remaining 14 launch pieces and review the 14 drafts; run mobile/desktop accessibility, performance, security, backup/restore and load tests (including the planned 1,000/day scenario); then obtain explicit production-release approval.

No PR was merged or closed, no migration was applied, no Worker or Pages deployment occurred, no source/research/publishing control was activated, and no article was published.


## 34. Staging probe and importer verification update — 2026-12-27

### Public site / capacity

- Public PR #6 remains open and draft. Its current head is `860b65fb6830fb8b36ab6c69fb463bc9358fa8ad`; GitHub reports the PR mergeable, with 271 commits ahead and 0 behind its base branch `feature/publication-readiness-foundation`. No merge or deployment was performed.
- The GET-only staging load harness is in `scripts/staging-readonly-load-test.mjs`; CI safety checks passed in site-quality run `52066969523` on commit `afda11736236ff68b9d31a69bccb3d8d5137cded`. The later adjustment to accept a `null` poll response is committed after that run and does not yet have a fresh CI result. Treat the harness's latest revision as pending CI.
- Cloudflare architecture inspection confirmed that `marimoblog-api-staging` is bound to the separate `marimoblog-staging` D1 database. A one-request-per-endpoint probe returned HTTP 200: articles in about 291 ms and poll in about 1,383 ms. The poll body was JSON `null`, whereas the current reviewed Worker source returns a query result array. The harness now accepts either null or a JSON collection; reconcile deployed Worker version/source before drawing conclusions.
- These two isolated fetch times are not percentiles or load results. The bounded 10-VU/30-second test has not been run. The container could not resolve the staging hostname. No 1,000-daily-visitor capacity claim is supported yet.

### Studio Markdown import

- Studio PR #56 head `3047f5b801f1fa6abc7118cdaf1281642a05c0df` passed CI run `52066253225`: 183 tests passed, 0 failed.
- Studio PR #59 head `753d20a9b100b9252957319b7b194db7eedf1e2d` passed CI run `52066282231`: 185 tests passed, 0 failed, including Markdown importer runtime tests, regression tests and deterministic browser-bundle equality.
- PR #59 is deliberately stacked on PR #56: its base is `feature/bulk-markdown-draft-import`, and it adds 29 commits for front-matter preservation on top of the bulk importer. PR #56 is the prerequisite layer, not a duplicate; merge order must be #56 first and then #59 (or retarget/rebuild the follow-on only after an approved integration). Neither PR was merged or closed.
- The source-frontmatter migration remains unapplied. It targets private Studio D1 only and must precede deployment of the updated Studio Worker.

### Release constraints unchanged

No production or staging migration, Worker deployment, OAuth provisioning, secret change, PR merge, article publication or production write occurred. The 1,000-daily-visitor target remains unverified; human editorial review and the remaining launch collection work are still required.


## 35. Staging Worker source reconciliation — 2026-12-27

- Cloudflare read-only inspection identified the 100%-traffic staging deployment as Worker version 3, ID f71de909-bbf2-4b19-9fea-9132da1c1337. The deployed script was downloaded and byte-compared against Studio repository cloudflare-public/worker.js at blob e7b7d85e95cc473a6ca21d366b286417b635c82b: 23,848 bytes, exact match, SHA-256 b023b7e103b0aad24240877bc558020ac16bbc42479adffdb8a1b59f7dafd003.
- The /api/poll JSON null response is intentional when no poll is active: the deployed Studio-integrated Worker activePoll() returns null in that case. MarimoBlog PR #6 worker/worker.js is a separate legacy poll implementation returning a collection. This is a source-tree/version contract difference, not evidence of an unexplained stale deployment.
- The staging-only harness accepts null, arrays and objects for /api/poll while rejecting primitive JSON. Its comments and capacity documentation now describe the actual deployed behavior.
- The deployed staging Worker remains bound to the isolated marimoblog-staging D1 database. The 10-VU/30-second load run remains outstanding; the source match and single-request probes do not establish capacity or certify all routes.
- No Worker deployment, D1 migration, secret change, production write, merge or publication was performed.


## 36. Bounded staging load test completed — 2026-12-27

- Added .github/workflows/staging-readonly-load-test.yml: fixed 10-VU/30-second run against the confirmed staging Worker only, GET-only on /api/articles and /api/poll, with workflow_dispatch for later repeat runs. No secrets or production endpoints are used.
- First execution (run 52069639605) completed 2,221 requests with all HTTP 200 and zero request/shape errors, but exited 1 due to a ReferenceError in the final summary status aggregation after the per-endpoint metrics refactor. The harness was corrected to use totals.status_counts and a regression assertion was added.
- Successful rerun: run 52069734131; 1,529 requests in 30.16 seconds (50.69 requests/s); 10 VUs; all 1,529 HTTP 200; zero network/shape errors. Combined p50 191.7 ms, p95 216.1 ms, p99 321.2 ms, max 477.7 ms. /api/articles: 765 requests, p95 217.7 ms; /api/poll: 764 requests, p95 214.3 ms.
- Latest site-quality run for the corrected harness and safety regression checks passed (run 52069734069).
- Result applies only to two read-only endpoints on the Studio-integrated staging Worker, not to the PR #6 legacy Worker source, static image transfer, write paths, analytics, OAuth, Studio, or a 1,000-daily-reader traffic profile. It is a useful staging baseline, not capacity certification.
- No Worker deployment, D1 migration, secret change, production write, PR merge or publication was performed.


## 37. Higher-concurrency staging stress test completed — 2026-12-27

- Added a separate workflow .github/workflows/staging-readonly-stress-test.yml, hard-wired to the staging Worker, 20 VUs, 120 seconds, GET-only, sharing a concurrency lock with the 10-VU workflow. Manual workflow_dispatch is available for repeat runs.
- Successful run 52069986777: 15,452 requests over 120.15 seconds (128.60 requests/s), all HTTP 200, zero network/shape errors. Combined p50 152.2 ms, p95 167.6 ms, p99 202.0 ms, max 489.3 ms. Each endpoint handled 7,726 requests at 64.3/s; /api/articles p95 167.7 ms and /api/poll p95 167.4 ms.
- Read-only staging D1 checks found 1 article and 0 active polls. This confirms the null poll response and also establishes that the test data volume is very small.
- Together with the 10-VU/30-second run, the two read-only staging endpoints have passed bounded concurrency checks. This does not certify 1,000 daily unique visitors or the PR #6 Worker source, static asset/image bandwidth, write routes, analytics, OAuth, Studio UI, or production-sized data. Next capacity validation requires representative staging data and end-to-end static transfer measurements.
- Latest site-quality CI passed on PR #6 head 82d3f5d04bd0c56f6f09e5ba19a5159091d7ed5f (run 52069986713). PR #19 documentation CI passed on head 96ba21cbe8d2f0e2f7f0402b89943fa9cd21cede (run 52070130723).
- No Worker deployment, D1 migration, secret change, production write, PR merge or article publication was performed.


## 38. Staging D1 query-plan audit — 2026-12-27

- Read-only EXPLAIN QUERY PLAN on staging: article list scans articles while the correlated comment count uses covering index comments_by_article. Active-poll lookup scans polls and uses a temporary B-tree for ORDER BY; polls_schedule was not selected. poll_options_poll is present and the article Studio draft-link/anime indexes are present.
- The staging D1 is only 118,784 bytes, with 1 article and 0 active polls. SQL duration was under 0.2 ms on these tiny tables; this is not a measured bottleneck. Do not add indexes speculatively; benchmark realistic poll history and article/comment counts before changing schema.
- All findings are read-only. No migration or D1 write occurred.


## 40. Active-poll query-plan optimization — 2026-12-27

- Follow-up reproduced the earlier temporary-sort plan using 5,000 deterministic synthetic poll rows and SQLite `ANALYZE`: the old `(status, starts_at, ends_at)` index still required a temporary B-tree for the `ORDER BY starts_at DESC, id DESC` tie-break.
- Replaced it with `polls_active_order(status, starts_at DESC, id DESC, ends_at)`. The additive migration creates the ordered index and drops the obsolete `polls_active_window`; the fresh schema uses the same index.
- Added a regression assertion to the Worker suite: after seeding 5,000 representative rows and running `ANALYZE`, the active-poll query plan must use `polls_active_order` and must not contain a temporary B-tree.
- Added a migration-upgrade regression from the earlier `polls_active_window` schema: the migration replaces the old index, remains repeatable and preserves legacy poll vote rows.
- The Worker suite passed 62/62 on the test commit (run 52082197676). This verifies the query-plan property in the CI SQLite runtime; it is not a measured Cloudflare D1 latency improvement or DAU capacity result.
- The migration remains unapplied. No staging or production database was changed.


## 41. Existing public D1 poll schema compatibility recheck — 2026-12-27

- Read-only Cloudflare D1 inspection confirmed both public production and public staging already contain `polls` and `poll_options`. Their existing schemas include extra Studio-managed fields (including `created_at`, `updated_at` and required `image_url`) beyond the standalone PR #6 fresh schema; the PR #6 Worker only reads/writes the shared fields it needs.
- Both databases currently have `polls_schedule(status, starts_at, ends_at)`. Live `EXPLAIN QUERY PLAN` on both databases reproduced the same plan: search via `polls_schedule` plus `USE TEMP B-TREE FOR LAST TERM OF ORDER BY`.
- Updated the additive poll migration to create `polls_active_order(status, starts_at DESC, id DESC, ends_at)` and drop both historical index names (`polls_active_window` and `polls_schedule`). Existing poll tables and extra columns are not rebuilt or altered.
- The migration-upgrade regression now simulates both prior index names and verifies the new index replaces them while preserving legacy poll votes. Worker suite passed 63/63 on commit `6452f1610c533e73a12acf326278f4af1be967e8` (run 52082755777).
- These were read-only schema/query-plan checks. The updated migration remains unapplied to both databases; no staging or production write/deployment occurred.


## 42. Publication base URL validation — 2026-12-27

- The static article renderer previously accepted any string beginning with `https://` as `SITE_BASE_URL`. Credentials, query strings, fragments, malformed ports and backslashes could therefore produce malformed canonical links, sitemap entries or generated asset URLs.
- Validation now parses the configured URL, requires HTTPS and a hostname, rejects embedded credentials/query/fragment, rejects whitespace and backslashes, and forces port validation. Valid GitHub Pages subpaths remain supported.
- Added negative tests for malformed inputs and a positive test for `https://example.test/marimoblog/`.

## 43. Comment target validation before rate limiting — 2026-12-27

- The comment endpoint previously consumed the visitor's five-per-minute quota before checking whether the target article existed. Repeated requests to nonexistent article IDs could therefore exhaust the visitor's quota without a valid comment attempt.
- The Worker now verifies article existence before recording a rate-limit hit. The conditional INSERT remains as a race guard if the article is deleted between the check and write.
- Added a regression that sends five requests to a nonexistent article from one IP, verifies all return 404, then confirms that the same IP can still submit a valid comment.
- Latest PR #6 site-quality run [52087822207](https://github.com/MukeshFiroda01/marimoblog/actions/runs/52087822207) passed. Worker regression suite: **77 passed, 0 failed**; publication renderer tests and the rest of the site-quality checks also passed.
- These changes are branch/CI-only. No Worker deployment, D1 migration, merge, production write or publication occurred.


## 44. Admin authentication fail-closed behavior — 2026-12-27

- Security audit found that `same(requestHeader, env.ADMIN_KEY || '')` treated two empty strings as a successful credential match. If the Worker secret were absent or empty, article create/delete routes could be accessed without authentication.
- The Worker now authorizes only when a non-empty configured secret exists and the supplied header matches it. Missing/empty configuration is denied and follows the normal failed-attempt rate limit.
- Added regression tests for both an absent secret and an explicitly empty secret; each verifies HTTP 403 and no article insertion.
- This is a branch-only code fix. Verify that a strong `ADMIN_KEY` secret is configured in both Worker environments before deployment; never expose or print its value.


## 45. Privacy-first pageview API integration — 2026-12-27

- The static SPA and generated article pages already send a constrained `POST /api/analytics/pageview` event, but the PR #6 Worker did not implement that route. Pageview collection was therefore not end-to-end functional on this Worker revision.
- Added the endpoint with a fixed route allowlist, numeric article/anime content IDs only, hostname-only external referrers, a 512-byte request cap, and a 30-events/minute atomic per-network limit.
- The Worker requires a dedicated `ANALYTICS_HASH_SECRET` of at least 32 UTF-8 bytes and returns HTTP 503 without recording an event if it is absent/weak. It stores a monthly HMAC-SHA-256 network pseudonym, not the raw IP address; old events are opportunistically deleted after 90 days.
- Added `page_views` and its time/route/referrer indexes to the fresh schema, plus additive/idempotent `worker/page-analytics-migration.sql` for an existing D1 database. The migration also adds `hits_by_time` for bounded time-based hit queries/cleanup.
- Regression coverage includes valid/invalid routes, content IDs, hostname syntax, HMAC output, missing-secret fail-closed behavior, concurrent rate limiting, and applying the migration twice to a legacy schema.
- **Rollout is not complete:** migration is not applied and Worker is not deployed. Set the secret in the target Worker and apply the matching migration only after explicit approval; the site sender will otherwise receive 503 until the matching API/schema/secret are live.
