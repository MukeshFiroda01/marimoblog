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
