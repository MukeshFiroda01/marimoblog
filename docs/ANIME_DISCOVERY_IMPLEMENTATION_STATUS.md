# Anime discovery implementation status

This file distinguishes implemented browser functionality from features that still need shared backend services. A UI draft is not considered a production-ready community feature.

## Implemented in the discovery branch

- Anime Discovery Studio entry point and route wiring.
- Detective case builder using catalogue metadata (not yet a scheduled daily mystery/leaderboard).
- Anime cast diagram from AniList character credits. Edges mean cast membership only; interpersonal relations are intentionally not inferred.
- Related-anime release/catalogue timeline (not in-universe chronology).
- Manga adaptation relation viewer with chapter/volume metadata. It does not claim chapter-to-episode equivalences without a trustworthy source.
- Browser-local debate drafts with separate argument sides.
- Browser-local tier lists with editable ranks and text export.
- Portable fan-challenge links containing the prompt set.
- Server-owned Free/Premium/Creator/Verified entitlement storage and authenticated read endpoint, plus a private signed Studio-bridge grant/revoke action. No payment flow is active.

## Existing work to integrate from the reviewable PR stack

- #60 Community Choice awards.
- #61 Daily quiz, streaks and leaderboard.
- #62 account-backed library sync.
- #63 local watchlist.
- #65 cross-device watchlist sync.
- #67 Free/Premium/Creator product allocation.
- #68 server-verified entitlement foundation.
- #69–75 reviews, ratings, profiles, follows and safety controls.
- #87 event calendar, anime utility hub and spoiler-safe reading.

These are separate stacked/parallel PRs; their branch dependencies and checks must be reconciled before integration.

## Still required before calling the product complete

1. Replace browser-local debate drafts and tier lists with authenticated, moderated, cross-device community APIs; add reporting and owner controls.
2. Build the daily Detective case feed, validated answer checking, hint limits, case history and leaderboard.
3. Add source-backed story relationships (family, friendship, rivalry, romance, mentorship, antagonism) with provenance, confidence, spoiler severity and season/episode scope. Cast membership is not enough.
4. Build evidence-backed manga chapter/episode mapping and scene-difference submissions with source references and community review.
5. Curate and validate franchise/watch-order timelines rather than treating release relations as story chronology.
6. Add advanced Premium graph filters, multi-hop paths, saved workspaces, comparisons and export, guarded by the server entitlement endpoint.
7. Connect Creator tools to private Studio publishing and audience analytics without exposing credentials or bypassing publication checks.
8. Add integration/browser tests, mobile/accessibility checks, performance budgets and staged rollout verification.

## Rollout constraints

- No production D1 migration or Worker deployment has been performed.
- No payment provider or checkout is enabled.
- No auto-publishing is enabled by this feature work.
- Free core discovery remains available; Premium and Creator are separate server-verified capabilities; Verified is an independent identity claim.
