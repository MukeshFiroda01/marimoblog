# Phase 1 launch production tracker

This folder contains editorial drafts, not public articles. Nothing in this folder is approved, scheduled or published automatically.

## Current progress — 2026-12-27

| Workstream | Target | Prepared | Remaining / qualification |
|---|---:|---:|---|
| In-depth analysis | 10 | 10 first drafts | All 10 need human editorial review |
| Anime news and explainers | 5 | 5 drafts | Recheck time-sensitive facts and availability immediately before publication |
| Watchlists and recommendations | 4 | 4 guides | Complete; recheck runtimes, episode counts and regional availability at publication |
| Reviews and comparisons | 3 | 3 drafts | Complete; all drafts need human editorial review |
| Character and universe profiles | 3 | 3 | Complete; editorial review pending |
| Timelines and watch-order guides | 2 | 2 | Complete; editorial review pending |
| Interactive quizzes and polls | 3 | 2 quizzes | Poll UI and API contract exist in source; live end-to-end smoke test is pending |
| **Total** | **30** | **29 prepared pieces** | **1 remaining** |

**Prepared count:** 27 unpublished article drafts + 2 usable quizzes = 29/30 (96.7%). The poll shell is not counted as complete until the deployed API journey is verified. Prepared does not mean approved or published. The winter seasonal guide is counted within the four-piece recommendation/guide workstream.

### Article inventory

| File | Format | Editorial state |
|---|---|---|
| `01-power-systems.md` | Analysis | First draft; review pending |
| `02-kagurabachi-april-2027.md` | News | Source-backed draft; time-sensitive recheck pending |
| `03-lona-spring-2027.md` | News | Source-backed draft; territory/availability recheck pending |
| `04-winter-2027-india-guide.md` | Guide | Source-backed draft; seasonal availability recheck pending |
| `05-crunchyroll-manga-india.md` | News | Source-backed draft; service/territory recheck pending |
| `06-railgun-f-season-4.md` | News | Source-backed draft; announcement recheck pending |
| `07-gundam-rg-xarx-zero-april-2027.md` | News | Source-backed draft; announcement recheck pending |
| `08-character-transformation.md` | Analysis | First draft; review pending |
| `09-foreshadowing.md` | Analysis | First draft; review pending |
| `10-antagonist-argument.md` | Analysis | First draft; review pending |
| `11-mystery-suspense-surprise.md` | Analysis | First draft; review pending |
| `12-found-family-stories.md` | Analysis | First draft; review pending |
| `13-anime-sound-design-silence.md` | Analysis | First draft; source and editorial review pending |
| `14-training-arc-earned-growth.md` | Analysis | First draft; source and editorial review pending |
| `15-fictional-world-politics.md` | Analysis | Original systems framework; sources and editorial review pending |
| `16-power-creep-escalation.md` | Analysis | Original narrative framework; sources and editorial review pending |
| `17-mystery-anime-watchlist.md` | Watchlist | Five spoiler-light mystery picks; India catalogue checked 27 Dec 2026; pre-publication recheck pending |
| `18-standalone-anime-films-watchlist.md` | Watchlist | Five standalone films; official production/distributor pages and film database runtime records checked 27 Dec 2026; human review pending |
| `19-a-silent-voice-manga-vs-film.md` | Review | Spoiler-free seven-volume manga vs 129-minute film comparison; Kodansha, Kyoto Animation, JFDB and creator/screenwriter interviews checked; human review pending |
| `20-weekly-vs-binge-releases.md` | Review | Research-backed comparison of release strategies; platform field experiment and narrative-engagement studies; source and editorial review pending |
| `21-five-short-anime-series-india.md` | Watchlist | Five compact series; India streaming and episode-count snapshot checked 27 Dec 2026; pre-publication recheck pending |
| `22-himmel-character-profile.md` | Profile | Spoiler-light character analysis based on official studio material and director/sound-director interview; editorial review pending |
| `23-stark-character-profile.md` | Profile | Spoiler-light analysis of fear, competence and courage; official studio/distributor sources; editorial review pending |
| `24-gundam-universal-century-watch-order.md` | Timeline | Beginner core continuity route; official Gundam/Sunrise sources; editorial review pending |
| `25-mobile-suit-gundam-tv-vs-movie-trilogy.md` | Review | Original TV series vs theatrical compilation; Sunrise and Bandai Namco production records; editorial review pending |
| `26-fern-character-profile.md` | Profile | Spoiler-light analysis of discipline, apprenticeship and responsibility; official studio/distributor sources; editorial review pending |
| `27-attack-on-titan-watch-order.md` | Timeline | Main season release order, finale special/film distinction and optional OADs; official portal/Crunchyroll sources; editorial review pending |

## Interactive inventory

- **Story Sense:** 5 questions, four choices each, explanations and score state.
- **Behind the Screen:** 5 questions, four choices each, explanations and score state.
- **Community spotlight poll:** accessible UI and current poll ID/option ID request contract are covered by tests. A live end-to-end test against the deployed Worker remains outstanding; do not claim one-person-one-vote.

## Visual authoring convention

The public renderer supports standalone image blocks separated from prose by blank lines:

- `![cover: Descriptive alt text](assets/editorial/file.svg "Caption · Credit: creator · License/permission: basis"){width=1200 height=630}` (optional intrinsic dimensions)
- `![Descriptive alt text](assets/editorial/file.webp "Caption · Credit: creator · License/permission: basis"){width=1200 height=630}` (optional intrinsic dimensions)
- Consecutive `gallery:` image blocks render together as one responsive gallery.

First-party assets must live under `site/assets/editorial/`. External images must use HTTPS and have documented reuse rights. Captions provide reader-facing attribution; they do not replace the editorial rights record. Never use unlicensed anime screenshots, posters, key visuals or fan art.

## Completion definition

A launch piece is complete only after research/writing, factual verification, image-rights review, alt/caption/credit review, rendered mobile check, editorial approval and explicit publication approval. A draft, outline, demo card or quiz shell does not count as a published piece.
