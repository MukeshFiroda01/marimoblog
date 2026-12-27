# MarimoBlog launch collection and editorial production plan

## Launch target: exactly 30 varied pieces

MarimoBlog is an anime and entertainment discovery platform, not a feed of thirty text-heavy posts. The launch collection contains seven formats:

| Format | Count |
|---|---:|
| In-depth articles and analysis | 10 |
| Anime news and explainers | 5 |
| Watchlists and recommendations | 4 |
| Reviews and comparisons | 3 |
| Character and universe profiles | 3 |
| Timelines and watch-order guides | 2 |
| Interactive quizzes and polls | 3 |
| **Total** | **30** |

Quizzes and polls count toward this revised 30-piece total. Each must be a complete, usable experience with answer explanations or a clear poll close/result state—not a placeholder card.

## The 30-piece collection

### In-depth articles and analysis (10)
1. **Why Great Anime Power Systems Need Rules, Costs and Counters** — constraints, trade-offs and narrative tension; original systems diagram.
2. **The Anatomy of a Convincing Character Transformation** — motivation, pressure, choice and consequence; four-stage diagram.
3. **How Foreshadowing Rewards Attentive Viewers** — setup, payoff and fair misdirection; spoiler-safe timeline.
4. **When an Antagonist Becomes the Story's Strongest Argument** — competing values and moral conflict; argument map.
5. **Why Found-Family Stories Resonate Across Genres** — trust, belonging and earned relationships; relationship map.
6. **Mystery vs Suspense vs Surprise: Three Different Story Engines** — narrative mechanics; three-way comparison.
7. **How a Fictional World Makes Its Politics Feel Real** — institutions, resources, incentives and consequences; governance map.
8. **What Makes a Training Arc Feel Earned Rather Than Repetitive?** — measurable growth, setbacks and payoff; progression chart.
9. **Power Creep: When Escalation Helps a Story and When It Hurts** — stakes, consistency and character relevance; escalation curve.
10. **How Sound Design and Silence Change an Anime Scene** — pacing, atmosphere and emotional emphasis; original soundscape diagram.

### Anime news and explainers (5)
11. **Anime Industry Briefing: The Week's Verified Announcements** — recurring, date-stamped briefing with primary-source links.
12. **How an Anime Episode Moves from Storyboard to Screen** — production stages; production pipeline.
13. **Why Anime Release Schedules Change** — verified examples and production/scheduling context; release-calendar explainer.
14. **How Manga Adaptations Decide What to Keep, Change or Cut** — adaptation constraints; comparison visual.
15. **What Different Anime Production Roles Actually Do** — direction, animation, compositing, sound and more; role map.

News must be current when published, carry visible publication/update dates, cite primary sources and be rechecked immediately before publication. If no meaningful verified announcement exists, use a clearly labelled evergreen explainer rather than manufacturing news.

### Watchlists and recommendations (4)
16. **Short Anime Series for Viewers Who Don't Want a 100-Episode Commitment** — verified episode counts and spoiler-light notes.
17. **Anime for Fans of Mystery and Puzzle-Box Storytelling** — spoiler-safe recommendations grouped by tone.
18. **Thoughtful Science-Fiction Anime for Big-Idea Viewers** — themes, accessibility and viewing notes.
19. **A Watchlist for People Who Love Strong Character Relationships** — explain why each recommendation fits.

### Reviews and comparisons (3)
20. **What Makes an Anime Adaptation Feel Complete?** — transparent criteria for structure, pacing and ending.
21. **Weekly Releases vs Binge Releases: Which Serves a Story Better?** — audience and narrative trade-offs.
22. **Subtitles vs Dubs: A Practical Guide Without the Fan-War Noise** — performance, accessibility and preference.

### Character and universe profiles (3)
23. **A Character Profile Beyond the Biography** — goals, contradictions, relationships and turning points.
24. **How to Understand a Complex Fictional Faction or Organization** — purpose, hierarchy, incentives and conflicts.
25. **The Anatomy of a Memorable Mentor Figure** — teaching style, flaws and legacy.

### Timelines and watch-order guides (2)
26. **How to Build a Spoiler-Safe Anime Watch Order** — distinguish release, chronological and recommended order.
27. **A Beginner's Guide to Anime/Manga Credits and Production Lineage** — studios, roles, source material and sequel relationships.

### Interactive quizzes and polls (3)
28. **Behind the Screen: Who Makes an Anime Episode?** — production-role quiz with explanations; no copyrighted frame grabs.
29. **Story Sense: Character Motivation and Plot Logic Quiz** — scenario questions with explanations, not trivia-only guessing.
30. **Which Anime Should We Spotlight Next?** — account-free community nomination poll using the existing public poll API.

## Separate platform experiences

These are product areas, not merely article categories:
- **Discover:** curated collections, trending topics, new releases and recommendation paths.
- **Visual knowledge:** original character relationship maps, timelines, story explainers and power-system diagrams.
- **Media Hub:** official trailers, interviews, announcements and embeds hosted by their original platforms. No autoplay; load only after reader action.
- **My Library:** account-free browser-local saves and export/import. No cloud sync or server-side reader profiles.
- **Community:** discussions, fan theories, topic groups and reader contributions. This is a later phase after the content foundation; do not imply it is already live.
- **Quizzes and polls:** accessible interactive experiences with explanations and result states.

## Editorial image system

### Cover image
- One strong cover image appears after the headline/deck and before the introduction.
- Store descriptive alt text, caption/credit, creator/source, license or permission basis and asset URL with the article.
- Use consistent editorial crops and responsive image variants where supported.
- Never use an anime screenshot, poster, key visual or fan-art image as a cover without documented rights.

### Section images and galleries
- Insert section images only at meaningful transitions, never between sentences or as filler after every few paragraphs.
- Use an image only when it explains a concept, provides useful atmosphere or supports the argument.
- A long article may have zero, one or a small number of section images; relevance matters more than quota.
- Keep comparison images in a single labelled gallery/grid with captions and alt text. Do not scatter gallery images through prose.

### Authoring syntax for the current publishing editor

The article body supports standalone Markdown image blocks. Keep each image on its own block, separated from prose by a blank line:

- Lead cover: `![cover: Descriptive alt text](https://.../cover.webp "Caption · Credit: Creator · License/permission: basis"){width=1200 height=630}`
- Section image: `![Descriptive alt text](https://.../section.webp "Caption · Credit: Creator · License/permission: basis"){width=1200 height=630}`
- Grouped gallery: use two or more consecutive blocks beginning with `gallery:` in the alt text. They render together as one responsive gallery rather than splitting the reading flow.
- Ordinary text paragraphs remain separate. Do not put an image inside a paragraph or add images as filler.
- Only HTTPS image URLs without embedded credentials are rendered as images. Other markup remains escaped text.
- The first `cover:` image becomes the lead image; additional cover markers are not promoted to the lead.
- Put attribution and the permission/license basis in the caption, and keep the full source/rights record in the editorial review notes. A caption alone does not establish that reuse is permitted.

### Performance, accessibility and rights
- Informative images need meaningful alt text; decorative images use empty alt text.
- Captions identify what is shown; credits/licensing are available to readers.
- Lazy-load below-the-fold images; eager-load only the actual lead image when appropriate.
- Set intrinsic `width` and `height` in the supported image-block suffix (or an equivalent aspect ratio) to reserve layout space and prevent layout shift. Dimensions must be positive integers from 1 to 8192.
- Use responsive image sizes, modern formats where supported, compression and sensible file-size budgets.
- Keep mobile data use low; avoid huge originals and unstable third-party hotlinks.
- No autoplay video, intrusive popup or interstitial.
- Prefer original diagrams, commissioned/appropriately licensed assets, public-domain material and official press assets whose terms permit the intended reuse.
- Preserve a per-asset provenance/rights record. If rights are unclear, do not publish.

## Editorial verification and workflow

For every factual item:
1. Record the thesis, target reader, content format, spoiler level and intended visual treatment.
2. Capture primary sources first: official studio/publisher/platform announcements, credits, interviews and release pages.
3. Use reputable secondary sources for context, not as substitutes for primary evidence.
4. Verify dates, episode counts, names, credits, quotations and release details.
5. Separate documented facts, interpretation and speculation.
6. Attach evidence to claims and record image rights/provenance.
7. Check internal links, SEO title/description, mobile layout, alt text and performance.
8. Require human editorial review before approval and publishing.
9. Re-check time-sensitive news immediately before publication.

A title, card or outline is not a completed piece. Completion means researched/written, assets rights-checked, rendered, reviewed and ready for an explicitly approved publication action.

## Social distribution

Prepare a weekly reviewable content pack from approved articles: X post/thread, Reddit discussion draft tailored to community rules, Telegram and Discord updates, Instagram caption/carousel outline, and YouTube Shorts script. Draft only. Do not auto-post, spam communities or generate WhatsApp distribution.

## Reader experience and infrastructure

- Public reading and discovery work without accounts.
- Browser-local My Library saves links without a reader database or login system.
- Media Hub uses official provider embeds only; provider login, subscription and regional restrictions remain in force.
- Third-party embeds load only after the reader chooses to load them.
- Build mobile-first, accessible, fast pages with progressive enhancement.
- Ads must not break reading: no popups, autoplay, sticky overlays that cover text or deceptive placements.
- Monetization must be labelled and must not influence editorial ratings or recommendations.
- Communities and richer personalization follow only after the 30-piece content foundation and a moderation plan are ready.


## Research and draft progress — 2026-12-27

The following source-backed drafts have been added under `docs/launch-drafts/`:

| Draft | Format | Research status | Publication status |
|---|---|---|---|
| `01-power-systems.md` | Analysis | Now includes sourced case studies from Fullmetal Alchemist, Hunter x Hunter and Jujutsu Kaisen; still needs editorial refinement and final spoiler/accessibility review | Unpublished |
| `02-kagurabachi-april-2027.md` | News | Official project announcement, production-partner release, platform territory statement and independent reporting checked | Unpublished; recheck India streaming details near launch |
| `03-lona-spring-2027.md` | News | HIDIVE/AMC announcement, WIT teaser and independent reporting checked | Unpublished; India availability not announced in the inspected deal |
| `04-winter-2027-india-guide.md` | Seasonal guide | Official title-by-title territory list checked; independent seasonal summaries used as cross-checks | Unpublished; recheck title-level Indian catalogue before publication |
| `05-crunchyroll-manga-india.md` | India-focused platform news | Crunchyroll's Dec. 1 catalogue and Oct. 7 India membership announcements checked; independent Indian reporting corroborates | Unpublished; recheck current catalogue and membership terms |
| `06-railgun-f-season-4.md` | Major franchise news | Official Toaru Project video plus MANTANWEB, Crunchyroll News and Anime Corner checked | Unpublished; recheck release date and regional streaming before publication |
| `07-gundam-rg-xarx-zero-april-2027.md` | Major franchise / cross-media news | Official Gundam Japan/English announcements plus MANTANWEB, Crunchyroll News and Anime Corner checked | Unpublished; recheck exact schedule and regional streaming before publication |
| `08-character-transformation.md` | Analysis | Three character arcs checked against creator/director interviews and official production material; original four-stage transformation diagram | Unpublished; human review and spoiler/accessibility review required |
| `09-foreshadowing.md` | Analysis | Odd Taxi and Attack on Titan craft examples checked against creator/editor/director interviews and Japan Media Arts Festival material; original payoff map | Unpublished; human review and spoiler/accessibility review required |
| `10-antagonist-argument.md` | Analysis | Vinland Saga official production interviews, Kodansha and creator interview checked; original ideological-conflict framework | Unpublished; human review and spoiler/accessibility review required |
| `11-mystery-suspense-surprise.md` | Analysis | Hitchcock's recorded interview, Library of Congress-hosted narrative theory, Stanford Encyclopedia and Odd Taxi director/production interviews checked; original three-engine map | Unpublished; human review and accessibility review required |
| `12-found-family-stories.md` | Analysis | Journal of Anime and Manga Studies case study on Spy x Family, Margaret K. Nelson's fictive-kinship research, queer kinship scholarship and Oxford folklore/friendship chapter checked; original four-stage bond map | Unpublished; human review, source-link verification and accessibility review required |
| `13-anime-sound-design-silence.md` | Analysis | First draft; source verification and editorial review pending | Unpublished |
| `14-training-arc-earned-growth.md` | Analysis | First draft; source verification and editorial review pending | Unpublished |
| `15-fictional-world-politics.md` | Analysis | Worldbuilding scholarship and practical editorial sources identified; source-link and editorial review pending | Unpublished |
| `16-power-creep-escalation.md` | Analysis | Writing-craft sources include the publisher's book page, author lecture notes and Writing Excuses discussion; source-link and editorial review pending | Unpublished |
| `17-mystery-anime-watchlist.md` | Watchlist | Five spoiler-light recommendations; official title/episode pages and India catalogue checks recorded; recheck availability before publication | Unpublished |
| `18-standalone-anime-films-watchlist.md` | Watchlist | Five standalone films; official production/distributor pages and film database runtime records checked; recheck links and complete editorial review | Unpublished |
| `19-a-silent-voice-manga-vs-film.md` | Review | Spoiler-free seven-volume manga vs 129-minute film comparison; Kodansha, Kyoto Animation, JFDB and creator/screenwriter interviews checked; human editorial review pending | Unpublished |
| `20-weekly-vs-binge-releases.md` | Review | Research-backed comparison drawing on a randomized 84,000-viewer platform trial, an experimental narrative-engagement study and 2025 narrative-memory research; limitations distinguished from editorial judgment | Unpublished; source-link and editorial review pending |
| `21-five-short-anime-series-india.md` | Watchlist | Five compact series; India streaming and episode-count snapshot checked 27 Dec 2026 | Unpublished; catalogue recheck pending |
| `22-himmel-character-profile.md` | Profile | Spoiler-light character analysis based on official studio material and production interview | Unpublished; editorial review pending |
| `23-stark-character-profile.md` | Profile | Spoiler-light character analysis of fear, competence and courage | Unpublished; editorial review pending |
| `24-gundam-universal-century-watch-order.md` | Timeline | Beginner Universal Century core viewing route based on official Gundam/Sunrise sources | Unpublished; editorial review pending |
| `25-mobile-suit-gundam-tv-vs-movie-trilogy.md` | Review | Comparison of 43-episode TV series and three-film compilation using official production records | Unpublished; editorial review pending |
| `26-fern-character-profile.md` | Profile | Spoiler-light analysis of discipline, apprenticeship and responsibility | Unpublished; editorial review pending |
| `27-attack-on-titan-watch-order.md` | Timeline | Main season order, finale special/film distinction and optional OADs | Unpublished; editorial review pending |

The supporting source and fact-check queue is `docs/research/NEWS_QUEUE_2026-12-27.md`. The seasonal guide distinguishes titles whose official availability field explicitly names India/Indian Subcontinent from broad “worldwide excluding …” territory statements. It does not treat every Winter 2027 title as India-confirmed.

The current repository inventory contains twenty-seven unpublished article drafts: ten analyses, five news reports, one seasonal guide, three watchlists, three reviews/comparisons, three character profiles and two timelines. The seasonal guide is counted in the four-piece recommendation/guide workstream, giving four of four pieces prepared there. Two complete quizzes are implemented. The third interactive experience (the community spotlight poll) has a UI and request contract, but its deployed end-to-end API journey remains unverified and is not counted as complete. Current prepared coverage is therefore 29 of 30 pieces (96.7%), with one piece remaining: one fully verified poll experience. This is a preparation count, not a publication-ready count. All twenty-seven article drafts still require human editorial review, final rights checks for visuals and, for time-sensitive items, a pre-publication recheck of dates and availability. Nothing has been published or scheduled.
