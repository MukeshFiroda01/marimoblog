# Combined anime ratings

## Current implementation

Anime detail pages show a **Combined community estimate** built from the AniList rating baseline and MarimoBlog's own public reviews.

For the current pilot:
- AniList `averageScore` is preferred and normalized from 0–100 to 0–10.
- AniList `meanScore` is used only when `averageScore` is unavailable.
- MarimoBlog's mean is calculated from authenticated reader reviews (one current review per account/media).
- `combined = (10 × AniList score + local review count × MarimoBlog mean) / (10 + local review count)`
- The prior weight of 10 is an explicit pilot parameter. It is **not** an AniList vote count.
- AniList list popularity is separate metadata, not a rating count and never a substitute for one.
- If only one source has a score, that score is shown; if neither does, the page says no rating yet.

The original AniList score is not overwritten. The page labels the external baseline and MarimoBlog's native result separately.

## External provider policy

AniList is the only external rating source currently wired into the anime detail page because the existing site already retrieves its official media metadata. Do not scrape MyAnimeList or IMDb pages.

A provider can be added only with supported API access or an explicit data licence, a stable provider media identifier, exact media matching, a documented rating scale and score definition, provenance, timestamp, and an actual rating count if the provider exposes one. Never infer vote count from popularity, list membership, followers, views, or ranking.

MyAnimeList requires confirmation of official API access and permitted use. IMDb data must not be scraped or republished without the applicable licence. Until another provider is legitimately integrated, do not display a fabricated multi-platform average.

## Calibration before treating the estimate as mature

The prior weight of 10 is visible and provisional, not statistically optimal. Before removing the pilot label:
1. Collect dated snapshots of external scores and MarimoBlog aggregates.
2. Measure AniList-to-MarimoBlog differences across a broad, correctly matched anime sample.
3. Pre-register a calibration split; estimate prior strength on historical titles and evaluate on held-out titles.
4. Compare calibration error and ranking stability against AniList-only, MarimoBlog-only, and equal-source baselines.
5. Change the parameter only with evidence. Keep source scores separately visible.

## Identity rules

- Anime seasons, films, specials and franchise-level records are not interchangeable.
- Manga and anime IDs are separate namespaces; equal numeric IDs do not prove the same work.
- Manga volumes/editions and serialization records require an explicit canonical mapping.
- Retain provider, provider media ID, source provenance, score scale, score definition, observed timestamp, and vote count only when actually supplied.

## Storage and runtime

This pilot adds no package, table, scheduled job, or extra provider request. It reuses AniList metadata already loaded for the anime detail page and the existing D1 aggregate query for MarimoBlog reviews.
