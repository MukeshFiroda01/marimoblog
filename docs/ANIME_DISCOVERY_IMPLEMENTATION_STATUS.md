# Anime discovery and community implementation status

This status distinguishes code paths that are implemented from datasets and deployment work that are still required. A backend endpoint or UI does not imply that the production site is already running it.

## Implemented in the reviewable PR stack

### Public discovery UI (PR #93)
- Anime Discovery Studio entry point and routes.
- AniList-powered Detective clue helper, character cast map, related-media browser, manga catalogue lookup and portable fan challenge creation.
- Server-verified Free/Premium/Creator/Verified membership view.

### Community and knowledge APIs (consolidated PR #95)
- Debates: public topics, one PRO and one CON argument per reader, replies, one vote per reader, reporting and moderation actions. Spoiler-marked bodies are withheld server-side until each item is explicitly revealed. Hidden debates/posts and their nested replies cannot be fetched directly; author edits cannot restore moderator-hidden arguments.
- Tier lists: public ranked AniList entries, one vote per reader, reporting and moderation, stable public detail URLs and copy-link sharing. Private lists are excluded from direct share URLs.
- Daily Detective: IST-day case publication, progressive hints, private answer validation, atomic hint/attempt reservation, attempt limits, scoring and opt-in leaderboard. Calendar dates are validated; editorial source links are withheld until a correct solve.
- Character relationships: source URL/title, confidence, relation type, episode scope and spoiler severity; only reviewed published records are public.
- Manga adaptation ranges and scene differences: source metadata, confidence, mapping type and spoiler filtering.
- Franchise timelines: curated in-universe order stored separately from release dates.
- Premium graph tools: filtered relationship exploration, character-name path selection, saved-path listing/creation/deletion and 2–5-franchise comparisons with relationship-type breakdowns. Saved paths and comparisons respect spoiler scope, paths must follow actual published relationship edges, and path quotas are enforced server-side.
- Creator: Creator-only draft submission, private draft retrieval, total/7-day article views and top-article analytics. Publication requires all five editorial attestations and an explicit signed Studio action; retries are idempotent.
- Public responses use reader display names rather than exposing raw account IDs. Detective leaderboard visibility requires opt-in.

### Private Studio controls (marimoblog-studio PR #92)
- Community report queue, hide/lock actions and report disposition.
- Daily Detective case authoring and source-backed relationship, manga mapping, scene-difference and timeline curation.
- Creator access grant/revoke and entitlement lookup, Creator draft review, complete draft preview, editorial checklist, explicit publish/reject and per-submission audience metrics.

## Data not yet populated

The feature infrastructure does not manufacture story facts:
1. No production Detective daily cases have been seeded by the editor yet.
2. Character-to-character relationships need source-reviewed entries.
3. Manga chapter/episode mappings and scene differences need sourced entries.
4. Franchise watch orders need curated, sourced entries.

Until records are reviewed and published, these pages correctly show empty or unavailable states.

## Still required before production completion

1. Merge the prerequisite account/social PR stack in dependency order, then PR #93 and PR #95; merge Studio PR #92 after its public API dependency is available.
2. Apply worker/community-editorial-migration.sql to the existing public D1 database.
3. Regenerate and commit the Studio dashboard bundle with `npm run build:studio`; deploy the matching public Worker and private Studio Worker only after both CI pipelines pass and the migration is reviewed.
4. Populate and independently verify initial Detective, character, manga and timeline datasets.
5. Run authenticated browser tests on desktop/mobile, test real Supabase sessions and verify rate limits, spoiler filters, report handling and entitlement boundaries.
6. Exercise and audit the Studio Creator grant/revoke process with real test accounts; payment checkout remains disabled.
7. Run a small beta, review analytics and moderation load, then tune quotas and performance.

## Rollout constraints

- No production D1 migration or Worker deployment has been performed.
- No payment provider or checkout is enabled.
- Creator submissions do not auto-publish.
- Existing public site, user records and Studio remain unchanged until the PR stack is reviewed, merged and deployed.
