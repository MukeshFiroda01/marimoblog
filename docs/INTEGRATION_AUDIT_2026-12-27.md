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
