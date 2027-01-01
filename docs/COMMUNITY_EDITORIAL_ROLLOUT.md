# Community and Anime Editorial Workflows — Rollout

This change adds the public Worker APIs and D1 tables for community debates, tier lists, Daily Detective, curated anime knowledge, Premium graph workspaces and Creator submissions.

## What is included

- Debates: public topics, one PRO and one CON contribution per reader, replies, one-person/one-vote ballots, reader reports and private moderation actions.
- Tier lists: public/private lists, ranked AniList IDs, one vote per reader, reports and private moderation.
- Detective: one IST-day case, progressive hints, server-side answer checking, attempt caps and a daily leaderboard.
- Knowledge data: sourced character relationships, manga chapter/episode ranges, scene differences and franchise watch orders. Every record stores a source title/URL and an editorial evidence note (a short paraphrase identifying the relevant passage, chapter or episode); records cannot be published without at least 20 characters of evidence. All records have an editorial status and spoiler level; only published rows are public.
- Premium: authenticated graph path storage and relationship comparisons are entitlement-gated in the Worker.
- Creator: Creator-only submissions and audience metrics. Studio imports each submission into a private draft; publication then uses the existing source-claim, editorial-review and idempotent publication-lock pipeline. The public Worker only links the final article to its Creator after successful publication.

## D1 migration

For an existing public D1 database, apply the membership migration from PR #93 first if it has not already been applied, then apply worker/community-editorial-migration.sql in Cloudflare Dashboard → Workers & Pages → D1 → marimoblog → Console. Apply each additive migration once; both are repeatable. If this database already has the community tables from an earlier branch, also apply worker/character-relationship-source-license-migration.sql exactly once to add source_license/source_credit; skip that one-time ALTER migration on a fresh database created from the updated worker/schema.sql.

The script is additive and repeatable. It creates new tables and indexes; it does not drop or rewrite existing reader, article, comment or watchlist data.

For a fresh database, worker/schema.sql includes the same tables.

## Worker rollout

Deploy the Worker code from this repository's worker/worker.js only after:
1. The D1 migration is applied.
2. The existing DB, STUDIO_BRIDGE_SECRET, and Supabase Auth configuration are present.
3. Studio is updated with the matching private proxy routes (see the companion marimoblog-studio PR).
4. The new API tests pass.

Do not copy the older cloudflare-public/worker.js snapshot from the Studio repository over this Worker; it is a separate older deployment copy.

## Curating knowledge without inventing facts

Use the private Studio Anime Knowledge Editor to submit records:
- Start with **Bulk relationship discovery**. It imports structured Wikidata (CC0) relationship claims, resolves AniList character IDs and shared anime IDs, and deduplicates reciprocal edges in batches. The importer covers explicitly modeled family/partner/significant-person properties; it does not invent friendship, rivalry, mentorship or other unrecorded relationships.
- For broader relationship coverage, use **ACDB relationship harvest** in Studio. It seeds an ACDB-character-ID → AniList-ID crosswalk from Wikidata, then harvests ACDB's machine-readable per-character relationship graphs at the site's documented one-request-per-second limit. It preserves exact relation labels (friend, rival, wife, student, sibling, etc.) and maps them into the site's graph categories.
- Imported candidates are always `pending`, carry a Wikidata claim/source URL, conservative `major` spoiler level and moderate confidence, and must be checked against the linked claim/reference before publication. No imported record is auto-published.
- Studio's paginated relationship review queue shows 50 pending candidates at a time and supports batch approval/rejection after source inspection.
- ACDB-derived records are marked `source_license=ODbL-1.0`, carry ACDB attribution and remain pending. The public endpoint `/api/anime/relationships/odbl-export` exposes the ACDB-derived dataset under ODbL; do not strip its attribution or relicense those rows. The export response includes the canonical ODbL license URL. It is paginated at up to 1,000 rows per request using `limit` and `offset`.
- Re-run is idempotent; the database upserts matching source records rather than creating a second copy.
- Character relationships require both canonical character IDs, relationship type, source title/URL, confidence, spoiler level and optional season/episode.
- Manga mappings require chapter and episode ranges, mapping type (exact, approximate, or partial), source and confidence. An approximate range is never presented as an exact equivalence.
- Scene differences require chapter/episode coordinates, difference type and source.
- Timeline entries have both release date and curated watch-order position. Release order is not treated as story chronology.

Keep records pending until the source has been checked. Only promote verified records to published. Spoiler filters are applied server-side.

## Moderation and Creator workflow

The private Studio moderation screen can mark reports as reviewing, actioned or dismissed. Debate posts/replies and tier lists can be hidden or debates locked through signed bridge actions.

Creator submissions remain private in submitted/in_review state. The Studio review screen shows Creator identity, status and article views. Import creates a private Studio draft; the creator submission cannot publish directly. It must pass the normal source-claim, evidence and editorial checks, then the locked Studio publication pipeline. A recoverable ownership sync links the resulting public article to the Creator analytics record. Rejection is explicit. No automatic publication, payment or entitlement grants are activated.

## Limits and privacy

- Debate and tier-list creation, posting, replies, voting, reports and Detective attempts are rate-limited.
- Private graph paths are scoped to the authenticated owner and require active Premium or Creator entitlement.
- Creator analytics only aggregate views for articles linked to that Creator's approved submissions.
- Public readers cannot read the Detective answer before solving.
- No production migration or deployment is performed by this PR.
