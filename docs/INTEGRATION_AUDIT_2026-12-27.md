# MarimoBlog integration audit — 2026-12-27

**Scope:** GitHub public-site and private-Studio repositories; all 11 connected Cloudflare profiles; production and staging Worker bindings and D1 schemas; selected PR diffs and Actions runs.  
**Mode:** Read-only infrastructure inspection plus repository documentation only. No Worker deployment, D1 migration, secret change, merge, publication, or production write was performed.

## Executive findings

1. **The public article system is not yet a complete live experience.** Both public production and staging D1 databases currently contain exactly one article: the starter “Welcome to marimoblog” row. Both contain zero comments. This is a content/data state, not proof of a broken SQL query.
2. **The new public-site implementation remains in draft PRs.** Public PRs #1–#6 are all open and draft. The GitHub Pages update workflow is configured to run on pushes to `main`, scheduled runs, or manual dispatch; it does not deploy a feature branch merely because its CI is green. PR #6's article renderer, Media Hub, library and related pages are therefore not established as live.
3. **The PR dependency graph has one material integration defect:** public PR #5 sends pageviews to `/api/analytics/pageview`, an endpoint added by PR #4, but PR #5 currently targets PR #3's branch rather than a branch containing PR #4. PR #5's green CI does not prove that the endpoint exists in its target integration state.
4. **Production and staging are materially different.** Studio staging contains the proposed research ledger, source provenance, duplicate discovery and claim/evidence tables; Studio production does not. The four seeded staging research sources are all inactive, and the staging editorial controls are all OFF. No research items are present. This is the correct safe posture until the workflow is approved and rights-reviewed.
5. **The newest PR #6 public-site CI and Studio PR #53 CI pass.** Public PR #3, #4, #5 and #2 also have successful runs on their inspected heads. Public PR #1's earlier `site-quality` run failed because its workflow invoked publication-readiness and static-renderer tests that did not exist in PR #1's own tree. I removed those two downstream-only steps from PR #1's workflow in commit `219e3d35f2c251a57a35cb8bd0e2eac7637fefcb`; the new `verify` run completed successfully. PR #3 retains the downstream checks and its integrated run passed. Studio PR #23 has a successful run. PR #26's exact current head had no matching pull-request run returned by the commit-run query, so its current-head CI is not independently confirmed here.

## 1. GitHub repository state

### Public repository

Repository: `MukeshFiroda01/marimoblog`

| PR | Branch purpose | Current base | Current head | Observed state |
|---|---|---|---|---|
| #1 | Article search/sort and site checks | `main` | `feature/article-search-and-sorting` | Open, draft; one inspected CI run failed at publication-readiness checks |
| #2 | Signed Studio publishing bridge | `main` | `feature/signed-studio-publishing-bridge` | Open, draft; Worker quality run passed |
| #3 | Publication trust, SEO and static article pages | PR #1 branch | `feature/publication-readiness-foundation` | Open, draft; site-quality run passed |
| #4 | First-party analytics API and D1 migration | PR #2 branch | `feature/privacy-first-analytics-api` | Open, draft; Worker quality run passed |
| #5 | Browser pageview sender | PR #3 branch | `feature/browser-pageview-tracking` | Open, draft; site-quality run passed; base does not include PR #4 |
| #6 | Media Hub, local library and inline article imagery | PR #3 branch | `feature/media-hub-local-library` | Open, draft; newest inspected site-quality run passed |

**Dependency interpretation**

- The content/publication chain is #1 → #3 → #6.
- The publishing/analytics API chain is #2 → #4.
- PR #5 requires both the publication-ready site and the analytics API. Its current base is only PR #3, while its code posts to the endpoint introduced in PR #4. This must be reconciled in a dedicated integration branch or a reviewed base/dependency change before merge. Do not merge #5 based only on its green isolated test run.
- PR #6 is correctly based on PR #3 for its declared dependency. It does not need to be merged until the upstream chain has been reviewed.
- No PR was merged or retargeted during this audit.

### Private Studio repository

Repository: `MukeshFiroda01/marimoblog-studio`

Inspected open PRs include #13–#21 (research workflow), #23 (reviewable duplicate candidates), #25–#26 (real-ingestion validation and resumable duplicate discovery), and #53 (audience analytics dashboard), plus #5 (alert test harness). These remain PR proposals unless merged; PR descriptions and test claims are not production evidence.

- PR #23: inspected Actions run passed.
- PR #26: current head SHA did not return a matching pull-request workflow run from the commit-run query; verify its exact head checks before treating it as green.
- PR #53: inspected latest Actions run passed, including syntax/bundle checks and regression tests.
- PR #53 is based on PR #23's branch. Its analytics code includes a public pageview migration and Worker/dashboard changes; do not assume the public production database has that migration.

## 2. Cloudflare connection and resource inventory

All 11 connected Cloudflare profiles were queried read-only. Exactly two profiles currently expose MarimoBlog resources; the other nine returned zero Workers, zero D1 databases and zero Pages projects.

| Resource | Public account | Studio account |
|---|---:|---:|
| Production Worker | `marimoblog-api` | `marimoblog-studio-api` |
| Staging Worker | `marimoblog-api-staging` | `marimoblog-studio-api-staging` |
| Production D1 | `marimoblog` | `marimoblog-private` |
| Staging D1 | `marimoblog-staging` | `marimoblog-studio-staging` |
| Pages projects returned | 0 | 0 |

Across all 11 profiles, the observed inventory is six Workers, four D1 databases and zero Pages projects. The GitHub Pages workflow, not a Cloudflare Pages project, is the configured public-site hosting path. Zone inventory is **not verified**: the attempted account zones endpoint returned HTTP 404, which is not evidence that no zones exist.

### Worker bindings and deployment snapshots

Read-only Worker settings show:

- Public production Worker binds `DB` to the production `marimoblog` D1 database and has the production Studio bridge secret configured. Its allowed origin is the GitHub Pages origin.
- Public staging Worker binds `DB` to `marimoblog-staging`; its allowed origins include the GitHub Pages origin and Studio staging origin.
- Studio production Worker binds `STUDIO_DB` to `marimoblog-private` and points `PUBLIC_API_URL` at the production public Worker.
- Studio staging Worker binds `STUDIO_DB` to `marimoblog-studio-staging` and points `PUBLIC_API_URL` at the public staging Worker.
- Inspected deployment versions: public production #14, public staging #3, Studio production #30, Studio staging #4. These are deployed Worker versions, not proof that the current GitHub PR branches are deployed.

No secret values were read or recorded.

## 3. D1 production/staging facts

All SQL below was read-only. The result metadata reported zero rows written.

### Public D1

| Database | Articles | Comments | Hits | Key schema observation |
|---|---:|---:|---:|---|
| Production `marimoblog` | 1 | 0 | 16 | No `page_views` table |
| Staging `marimoblog-staging` | 1 | 0 | 8 | No `page_views` table |

The only production article is ID 1, kind `News`, title `Welcome to marimoblog`. The staging article count is also one. This explains why the database-backed article list currently has no substantive editorial collection to display.

The pageview migration proposed in public PR #4 / Studio PR #53 is not applied to either public D1 database. Do not deploy analytics code that queries `page_views` until the matching migration and Worker version are deliberately staged and verified.

### Studio D1

- Production `marimoblog-private` has the base Studio tables (`drafts`, sessions, audit log, automation config/runs and alert-delivery state). It does **not** have the proposed research ledger, provenance, claims, duplicate-candidate or editorial-review tables. Its drafts table currently has zero rows.
- Staging `marimoblog-studio-staging` has the research schema, source provenance, claim/evidence, duplicate discovery and editorial-review tables.
- Staging `editorial_controls`: `master_enabled=0`, `research_enabled=0`, `publishing_enabled=0`.
- Four staged sources (Anime News Network, Crunchyroll News, Deadline, Variety) are all `is_active=0`, with metadata-only usage policy. The current source notes explicitly require terms/rights review before activation.
- Staging `research_items` has no rows.

This is a healthy separation: the advanced research workflow is present in staging but is not active in production.

## 4. Article flow and likely reason the feature is not visible

The inspected PR #6 branch contains:

- `site/index.html` with an Articles route, search, type filters, sorting and article cards.
- `site/nx-shim.js` which loads the prebuilt `data/articles.json` / `data/a/{id}.json` content and falls back to the Worker where appropriate.
- `scripts/build_data.py` which reads `/api/export`, writes static article data and calls `render_publication()`.
- `scripts/render_publication.py` which writes crawlable `/articles/{id}/` pages and a sitemap.
- Tests covering article discovery, rendering and generated sitemap output.

The current deployment workflow in the inspected branch is configured for `main` pushes (plus scheduled/manual runs). The new article pages are on an open draft branch and are not live merely because PR #6 CI passes. Separately, the production D1 contains only the starter article. These two facts are the first things to resolve before debugging a browser symptom as a JavaScript defect.

A real browser reproduction against the live site was not performed in this audit. The Worker API URLs could not be opened through the web reader; no claim is made that a browser/network request succeeded.

## 5. CI evidence snapshot

| Change | Latest inspected evidence | Result |
|---|---|---|
| Public PR #1 | `site-quality` | Failed at “publication readiness pages and SEO files”; subsequent PR #3 integrated run passed |
| Public PR #2 | `Worker quality` | Passed |
| Public PR #3 | `site-quality` | Passed |
| Public PR #4 | `Worker quality` | Passed |
| Public PR #5 | `site-quality` | Passed in isolation; dependency mismatch remains |
| Public PR #6 | `site-quality` | Passed, including media/library tests |
| Studio PR #23 | `package-ci` | Passed |
| Studio PR #26 | Current head run not returned | Not verified |
| Studio PR #53 | `package-ci` | Passed |

A green test run verifies the checks in that workflow at that commit. It does not prove production deployment, live D1 migration, end-to-end browser behavior, rights clearance, or correctness of cross-PR integration.

## 6. Work queue — safe work that can proceed without owner action

1. Resolve the PR #5 two-parent dependency problem without merging to `main`: create a reviewed integration branch that contains both #3 and #4, then test the combined tree.
2. Inspect and fix the PR #1 publication-readiness test's branch-scope assumption so the foundational PR can pass independently, rather than relying on a later PR to add its expected files.
3. Reproduce article listing and detail navigation on a real browser or Pages preview, including missing static data, stale build state, API failure, direct deep links and mobile layout.
4. Verify the generated article output and sitemap from the exact PR #6 head in CI, including the empty-article and unchanged-export paths.
5. Audit PR #53's duplicated public Worker source against PR #4 to prevent divergence; retain the migration as unapplied until the matching Worker is ready.
6. Independently verify current Studio PR #26 head CI and the staging duplicate-discovery workflow with a non-production test fixture.
7. Keep research controls OFF and all seeded sources inactive until source terms/rights are reviewed. No scheduled fetch or automated publishing should be enabled by default.

## 7. Explicit safety boundary

This audit did not deploy or change any Worker, run a D1 migration, modify secrets, activate research sources, change editorial controls, merge or retarget PRs, publish content, or alter production data. Those operations remain separate release decisions.


## 8. Follow-up completed during this audit

- Fixed the PR #1 workflow scope: removed the two checks that require publication-readiness files introduced only by dependent PR #3. This keeps PR #1 independently testable instead of relying on files not present in its own branch.
- Commit: `219e3d35f2c251a57a35cb8bd0e2eac7637fefcb`.
- Verified the new GitHub Actions `verify` check for that commit completed with **success**.
- This is a CI-only change on the existing feature branch. It does not change the public site, Worker, database, secrets or deployment state.
- Added a source-checked editorial queue at `docs/research/NEWS_QUEUE_2026-12-27.md`. It contains two ready-for-drafting story briefs, one seasonal guide requiring title-by-title India rights checks, and one held story where the original corporate announcement is still missing.


## 9. Deployed analytics endpoint cross-check

A further source-level comparison confirms the integration gap:

- The PR #4 Worker source on `feature/privacy-first-analytics-api` contains the `POST /api/analytics/pageview` route and references the `page_views` table.
- The currently deployed public production Worker source and public staging Worker source both lack that route and lack any `page_views` reference.
- Neither public production nor staging D1 contains a `page_views` table.
- Therefore PR #5's sender must not be treated as functional against either currently deployed API. The matching PR #4 Worker code and D1 migration are both prerequisites; the two PRs need a tested combined integration before release.


## 10. Public article route — source-level diagnosis against deployed main

A comparison of the deployed `main` source with the production D1 and latest Pages workflow narrows the reported “Articles” problem:

- The latest inspected `update-site` run on `main` was successful: run `52008542969`, commit `af5a9e343973050e72fb4d01bc801712f04e105d`, completed Dec. 26, 2026 at 21:06 UTC. It ran `scripts/build_data.py`, uploaded the Pages artifact and completed `deploy-pages`.
- The deployed `main` `site/index.html` contains the Articles route (`#/articles`), the listing function `pgArticles()`, card links to `#/article/{id}`, and the article detail loader `pgArticle(id)`.
- The deployed `main` `site/nx-shim.js` maps list/detail reads through the static export when present and falls back to the public Worker routes.
- The deployed public Worker source has `GET /api/articles` and `GET /api/articles/{id}`; the public production Worker is bound to the production D1 database.
- Production D1 currently has exactly one article row, ID 1, titled “Welcome to marimoblog”. Its body is only 118 characters: “Your daily destination for anime news, seasonal releases, discoveries, and everything happening in the world of anime.” It is a placeholder, not a substantive article collection.
- The richer article renderer, generated crawlable article pages, cover/section image treatment and Media Hub are still on open PR branches, not the deployed main source.

**Diagnosis:** The existing main-branch article route and API path are present in source, and the latest Pages deployment completed successfully. The strongest verified user-facing deficiency is that production contains only one 118-character placeholder article; the improved editorial/article experience is not yet deployed. This is not proof that every browser request succeeds: a real browser reproduction, live network/console inspection and deep-link test remain outstanding. Do not label this a confirmed JavaScript bug or claim it has been fixed.


## 11. Cross-PR integration graph and browser analytics reconciliation — 2026-12-27

### Public repository dependency graph

The current PR bases are not a single linear chain:

- PR #1 (article search/sorting) targets `main`.
- PR #3 (publication/SEO renderer) targets PR #1's branch.
- PR #2 (signed Studio publishing bridge) targets `main`.
- PR #4 (pageview API + D1 migration) targets PR #2's branch.
- PR #5 (browser pageview sender) targets PR #3's branch but requires the API from PR #4.
- PR #6 (Media Hub, local library, article images) also targets PR #3's branch.

PR #5 and PR #6 were siblings and both changed `site/index.html`, `scripts/render_publication.py`, `site/privacy.html` and publication tests. A direct sequence of merging both sibling PRs risks conflicts or losing one branch's changes. A branch comparison confirmed PR #6 did not contain PR #5's SPA/static pageview sender before reconciliation.

### Reconciliation performed on PR #6 branch

To avoid leaving the Media Hub branch without analytics tracking, the PR #5 browser sender was integrated into PR #6's own source:

- Added SPA route tracking for the ten API-supported categories. Guides and Reviews remain distinct reader routes but are aggregated under the API's `articles` category.
- Added generated static article pageview tracking.
- Kept the request payload restricted to route, optional numeric content ID and external referrer hostname; credentials are omitted.
- Added the matching audience-analytics disclosure to the privacy notice.
- Added `tests/pageview-tracking.test.py` and wired it into the PR #6 site-quality workflow.
- Source-level checks confirmed all ten categories, router invocation, deduplication, Guides/Reviews routing, static article tracking and privacy disclosure.
- The updated PR #6 head is `35e8abd7505edeb77c17d298f782e37df5ba78d5`; CI run `52010738892` was queued at the time of this audit.

PR #5 remains an open sibling draft. Treat PR #6 as the intended site-side browser-tracking candidate after its new CI completes; do not merge both branches independently. PR #4 remains required for the endpoint and matching D1 schema.

### Studio repository: actual branch overlap and staging state

- PRs #13–#21 are each based on `main`, but later proposals repeat/extend many of the same migration, Worker, browser bundle and test files. They are overlapping historical proposals, not nine independent merge steps.
- PR #23 is the consolidated editorial-intelligence/duplicate-candidate candidate based on `main`; its CI run `51997191542` completed successfully, including syntax/bundle checks, browser-bundle freshness and regression tests.
- PRs #25, #26 and #53 are stacked on PR #23's branch. PR #25 CI `51983278473` passed. PR #53 CI `51998045043` passed. PR #26 has no current-head CI run because its base is a feature branch; PR #54 changes the default CI trigger and its own CI `52008743194` passed, but PR #54 remains unmerged.
- Studio staging D1 currently has the research, claims, provenance, duplicate-candidate and durable scan-state tables. It contains one editorial-control row with all three flags OFF (`0:0:0`), four source rows with zero active, zero research items, zero clusters, zero duplicate candidates, and an idle scan state at generation 0 with zero processed items.
- Studio staging Worker settings/deployment metadata identify the latest staging deployment as “Deploy durable duplicate discovery to Studio staging” (100% traffic).
- Studio production D1 still contains only the base Studio schema (no research-ledger tables). Its Worker settings identify the deployed version as PR #10 alert-transition hardening. No research automation is active in production.

### Public analytics deployment state

Read-only D1 schema inspection on both public production and staging confirms that neither database currently has a `page_views` table. PR #4's migration remains unapplied. This is expected and correct until the API Worker and migration are reviewed together; the browser sender alone must not be deployed as a functioning analytics feature.

### Safe integration order (proposal, not execution)

1. Review/merge PR #1, then PR #3, after confirming current-head CI and mergeability.
2. Review/merge PR #2, then apply PR #4's migration to staging only after explicit approval; deploy the matching staging Worker and verify the API against staging.
3. Integrate PR #6 after PR #3; it now contains the Media Hub and browser pageview sender. Keep PR #5 as a redundant sibling unless its unique changes are found.
4. Validate the complete site + Worker + D1 combination in staging before any production migration or deployment.
5. For Studio, review PR #23 as the consolidated candidate, then its dependent PRs #25/#26/#53 in order. PR #26 has already received successful current-head CI through PR #23's workflow; PR #54 is a proactive default-branch CI improvement, not a prerequisite.
6. Keep Studio research controls OFF and sources inactive until the owner explicitly authorizes a controlled research-ingestion trial.

No merge, migration, secret change, deployment, control activation, article publication or scheduling was performed in this work.


## 12. PR #6 analytics reconciliation — CI result

- The first new contract-test run exposed a malformed regular-expression escape in `tests/pageview-tracking.test.py`. All earlier site checks passed; the failure was isolated to the new route-allowlist parser.
- Replaced the brittle regex for extracting the JavaScript array with a deterministic line/split parser. No production code was changed to silence the failure.
- Re-ran the full PR #6 site-quality workflow at exact head `f29d4ff2bc2e6385cdbf2baf7af1229f3467c564`. Run `52010862841` completed successfully. The job confirms all of these steps passed: inline JS syntax, article image renderer syntax, title matching, publication readiness, static article renderer/sitemap, Media Hub/local library, and the new SPA/static pageview contract.
- PR #6 is still a draft targeting `feature/publication-readiness-foundation`; GitHub reports mergeable, state `unstable`. A green workflow is not authorization to merge or deploy.
- PR #5 remains a sibling draft and is not to be merged separately if PR #6 is accepted with the integrated tracking code.


## 13. Studio duplicate-discovery latest CI and trigger clarification

- PR #26's hardened source and regenerated browser-only Worker bundle now pass the current-head workflow: run `52011328397`, head `7c0ebdbf01ce3257c7de389a2081990c24dc1c12`, all 181 tests passed, deterministic build passed, and bundle freshness passed.
- The first run on the hardened source passed all 181 tests but failed only the committed-bundle freshness check. The generated bundle was synchronized and the subsequent full run passed.
- The new write-time guards prevent token insertion for items that became ineligible after selection and prevent candidate persistence/refresh if either item is no longer eligible or both now share an editorial cluster. These changes are in the PR #26 branch only; they have not been deployed to staging.
- Studio staging still runs the earlier durable-discovery build. Its existing schema/idle state and controls-off state remain as recorded in section 11.
- PR #54 is a proactive default-branch CI trigger improvement, not a prerequisite for PR #26's current validation. PR #23's own workflow already includes `feature/reviewable-duplicate-candidates` in its PR filter, and PR #26 has now received successful current-head CI through that base-branch workflow. PR #54 remains an open draft and has no application/runtime changes.
- PR #53's description was corrected: it depends on public PR #4 plus the browser sender now integrated in public PR #6; PR #5 should not be merged separately if PR #6 is accepted. The mirrored pageview endpoint, aggregation action and migration in Studio PR #53 match public PR #4 exactly at the inspected heads.


## 14. Complete 11-account Cloudflare inventory

The final two authenticated connections were inspected read-only, completing the 11-account inventory:

| Connected profile | Workers | D1 | Pages | Zones | KV namespaces | Queues |
|---|---:|---:|---:|---:|---:|---:|
| Profile 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| Profile 8 | 0 | 0 | 0 | 0 | 0 | 0 |

Both accounts returned one standard Cloudflare account. Their R2 bucket endpoints returned error 10042 (“Please enable R2 through the Cloudflare Dashboard”), so R2 inventory remains unavailable; this does not establish that no buckets exist.

Combined with the first nine profiles previously inventoried, all 11 connections are authenticated and the known Workers/D1/Pages/zones/KV/Queues inventory is complete at the API level. Existing MarimoBlog resources remain concentrated in the Primary and Second account profiles; the other nine profiles have no listed Workers, D1 databases, Pages projects or zones.


## 15. Public Worker binding verification

Read-only Worker settings inspection confirms the existing public/staging D1 separation:

- Production `marimoblog-api` binds `DB` to public production D1 `a6e3386e-b0f0-43df-9ae4-856205558548`. It also has the expected origin allowlist and secret binding names `ADMIN_KEY`, `ADMIN_SESSION_KEY` and `STUDIO_BRIDGE_SECRET`; secret values were not read.
- Staging `marimoblog-api-staging` binds `DB` to public staging D1 `7cf4955f-d47a-4031-97e1-c59a5b8904c3` and has a staging origin allowlist plus `STUDIO_BRIDGE_SECRET`; no secret values were read.
- The production Worker compatibility date is `2026-10-27`; staging is `2026-11-21`.
- This confirms that a future PR #4 staging migration must target the staging D1 binding and must not be run against the production ID. No binding or secret was changed.


## 16. Current public PR ancestry and integration readiness — 2026-12-27

The branch graph was rechecked directly using GitHub commit comparisons:

| Chain | Base → head | Ahead | Behind | Current interpretation |
|---|---|---:|---:|---|
| Site | `main` → `feature/article-search-and-sorting` (PR #1) | 13 | 0 | Cleanly based on main |
| Site | `feature/article-search-and-sorting` → `feature/publication-readiness-foundation` (PR #3) | 22 | 4 | Branch diverged because PR #1 advanced after PR #3's base point; GitHub currently reports PR #3 mergeable. Review the actual 15-file merge diff before integration. |
| Site | `feature/publication-readiness-foundation` → `feature/media-hub-local-library` (PR #6) | 183 | 0 | PR #6 remains stacked on the current PR #3 head |
| Publishing | `main` → `feature/signed-studio-publishing-bridge` (PR #2) | 29 | 0 | Cleanly based on main |
| Publishing | `feature/signed-studio-publishing-bridge` → `feature/privacy-first-analytics-api` (PR #4) | 8 | 0 | PR #4 is stacked on PR #2 |
| Publishing | `feature/privacy-first-analytics-api` → `perf/d1-comment-pagination-index` (PR #7) | 8 | 0 | PR #7 is stacked on PR #4; GitHub reports mergeable |
| Documentation | `feature/media-hub-local-library` → `research/scaling-and-cost-audit-2026-12-27` (PR #8) | 1 | 0 | PR #8's one-file docs branch has been safely refreshed onto the current PR #6 head; GitHub now reports it mergeable. |

### Latest validation

- PR #6 latest-head site-quality runs `52051646715` and `52051717704` passed. They include the poll end-race guard, Media Hub title labels, account-free library import checks, article renderer/security checks, and editorial validation of **11 drafts / 16 original SVG assets**.
- PR #7 Worker quality run `52013381438` passed syntax and 21/21 Worker tests, including both query-plan regressions.
- PR #8 is documentation-only and contains no runtime change. Its branch was rebased onto the latest PR #6 head and is now mergeable.
- PR #3's branch comparison shows four commits behind PR #1, but GitHub reports the PR mergeable. This is not a fast-forward stack; review the merge result and rerun the site checks on the combined head before integration.

### Current Studio branch ancestry

The Studio branch comparisons also show expected stack drift:

| Chain | Ahead | Behind | Interpretation |
|---|---:|---:|---|
| `main` → PR #23 (`feature/reviewable-duplicate-candidates`) | 273 | 0 | Consolidated research-ledger base candidate |
| PR #23 → PR #25 (RSS ingestion regression) | 2 | 3 | Mergeable, but the base advanced after the branch was created; retest after updating |
| PR #23 → PR #26 (durable duplicate discovery) | 133 | 2 | Mergeable; retest the latest combined base before staging |
| PR #23 → PR #53 (analytics dashboard) | 13 | 1 | Mergeable; verify against public PR #4/#6 integration |
| `main` → PR #54 (CI filter) | 1 | 0 | Independent workflow-only improvement |

PR #26's latest inspected CI run passed **181/181 tests** on its current feature head. This does not mean the latest moving PR #23 base has been deployed or that the scanner has been live-smoke-tested. Editorial controls remain OFF; the current staging deployment is the earlier build.

### Corrected integration order

1. Integrate PR #1, then PR #3 after reviewing its four-commit base divergence and validating the resulting combined site.
2. Integrate PR #2, then PR #4. Apply the additive analytics migration to staging only after explicit approval, deploy the matching staging Worker and validate it against staging D1.
3. Integrate PR #6 after PR #3. Its community poll UI requires PR #2's scheduled-poll API/schema; its pageview sender requires PR #4. PR #5 remains superseded by the sender already included in PR #6.
4. Integrate PR #7 with PR #4 if its query-plan regression is accepted.
5. Test the complete site + Worker + D1 combination in staging. Only after separate approval should production migration/deployment be considered.
6. For Studio, retain the consolidated PR #23 → #25/#26/#53 review order; PR #54 is not a current blocker for PR #26 CI.

This is an ancestry and test-status audit only. No PR was merged, no migration was applied, no Worker or Pages deployment was made, and no content was published.


## 17. Final branch-stack and analytics integration checkpoint — 2026-12-27

Current public pull-request ancestry was re-read from GitHub after the latest implementation work:

| PR | Head | Base | Role | State |
|---|---|---|---|---|
| #1 | `219e3d35` | `main` | Article search/sorting | Open, draft, mergeable |
| #3 | `ae00e8b5` | #1 | Publication readiness foundation | Open, draft, mergeable |
| #6 | `0e2266ec` | #3 | Media Hub, local library, quizzes/polls, public Worker/site quality | Open, draft, mergeable |
| #2 | `8c88d2bf` | `main` | Signed Studio publishing bridge | Open, draft, mergeable |
| #4 | `842cd5e5` | #2 | Signed bridge analytics aggregation + pageview API | Open, draft, mergeable |
| #7 | `24e0d78d` | #4 | D1 comment pagination/query plan | Open, draft, mergeable |
| #19 | `72f564cb` | #6 | Auth/growth/performance documentation | Open, draft, mergeable; 0 commits behind #6 |

### Analytics source overlap and release boundary

- The PR #6 branch now independently contains the site-facing `POST /api/analytics/pageview` endpoint and its additive pageview migration. The current #6 Worker has fixed route validation, hostname-only referrers, a 512-byte body cap, a 30/minute atomic network limit, a dedicated HMAC secret, and 90-day retention cleanup. Latest #6 site-quality run [52088453513](https://github.com/MukeshFiroda01/marimoblog/actions/runs/52088453513) passed with **96/96 Worker tests**.
- PR #4 still contains additional integration not present in the PR #6 Worker: the signed Studio bridge and its authenticated analytics aggregation action. Therefore PR #4 is not wholly superseded by the pageview route now present in #6. Do not merge either branch blindly or overwrite the Studio-integrated staging Worker with the standalone PR #6 Worker.
- PR #6 is stacked on PR #3; PR #4 is stacked on PR #2. The two stacks must be reconciled and the combined Worker/schema reviewed before staging release. The deployed staging Worker is the Studio-integrated source, not a byte-for-byte deployment of PR #6's standalone Worker. A separate isolated staging Worker/database or a deliberate integration branch is required for safe end-to-end testing.
- Public PR #19 was synchronized to PR #6 head `0e2266ec8a2925b978f4c1a3afe46da0395008b3`; compare reports 0 commits behind. Its only differing files are `docs/AUTH_AND_GROWTH_PLAN.md` and `docs/PERFORMANCE_AND_COST_AUDIT_2026-12-27.md`; `docs/IMPLEMENTATION_STATUS.md` is identical to #6.
- Studio PR #59 remains an independent private-draft metadata/import-hardening branch. Its private D1 migration is separate from public D1 migrations and must never be applied to a public database.

This checkpoint is source/branch/CI verification only. No migration, secret change, deployment, merge, production write, staging write or publication was performed.


## 18. Integrated Worker hardening and pagination stack sync — 2026-12-27

The Studio-integrated Worker stack (PR #4, based on PR #2) received an additional hardening pass after the standalone public Worker work in PR #6:

- JSON request bodies are now bounded by streamed UTF-8 bytes, not JavaScript character counts.
- Pageview events reject malformed DNS hostname labels and reject content IDs on routes other than article/anime.
- Comment submissions confirm the article exists before consuming a comment quota; the conditional insert remains as a deletion-race guard.
- Poll votes validate positive IDs, active poll status and option ownership before consuming the vote quota, then recheck activity during the conditional update.
- Regression tests cover multibyte body-limit bypasses, malformed referrers, invalid content-ID placement, nonexistent article quota consumption and invalid poll vote quota consumption.
- PR #4 integrated Worker test run [52089466601](https://github.com/MukeshFiroda01/marimoblog/actions/runs/52089466601) passed **24/24**. PR #7 was synchronized to PR #4's latest head; its Worker quality run [52089644278](https://github.com/MukeshFiroda01/marimoblog/actions/runs/52089644278) passed **27/27**, including fresh/legacy D1 pagination query-plan checks. PR #7 is 0 commits behind PR #4 and retains only its two intended pagination files.
- This improves the integrated release candidate, but does not resolve the broader branch-stack/schema integration automatically. Keep the Studio bridge Worker as the source of truth for a combined release; do not deploy the standalone PR #6 Worker over it.

All work above is committed to review branches only. No database migrations, secrets, deployments, merges or publishing actions were performed.
