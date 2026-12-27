# Phase 1 launch production tracker

This folder contains editorial drafts, not public articles. Nothing in this folder is approved or published automatically.

## Current progress

| Workstream | Target | Current state |
|---|---:|---|
| In-depth analysis | 10 | 6 complete first drafts; human review pending |
| Anime news and explainers | 5 | 5 source-checked drafts; human review and time-sensitive rechecks pending |
| Watchlists and recommendations | 4 | 0 drafted; verify availability/episode data at publication |
| Reviews and comparisons | 3 | 0 drafted |
| Character and universe profiles | 3 | 0 drafted |
| Timelines and watch-order guides | 2 | 0 drafted |
| Interactive quizzes and polls | 3 | 2 quizzes and 1 poll experience implemented; API-connected poll still needs live smoke test |
| **Total** | **30** | **12 article drafts + 2 quizzes implemented; poll UI awaits backend integration** |

## Draft 12

- File: `12-found-family-stories.md`
- Format: source-backed analysis of chosen kinship, practical care and earned belonging across genres
- Status: first draft complete; human review, source-link verification and accessibility review pending
- Visuals: original cover SVG and original relationship diagram in `site/assets/editorial/`
- Third-party imagery: none
- Publication: not approved; not published

## Draft 01

- File: `01-power-systems.md`
- Format: spoiler-free original analysis
- Status: first draft complete; editorial review, final proofread and Studio workflow handoff pending
- Visuals: original cover SVG and original explanatory diagram in `site/assets/editorial/`
- Third-party imagery: none
- Publication: not approved; not published

## Image authoring convention

The public renderer supports standalone image blocks separated from prose by blank lines:

- `![cover: Descriptive alt text](assets/editorial/file.svg "Caption · Credit: creator · License/permission: basis")`
- `![Descriptive alt text](assets/editorial/file.webp "Caption · Credit: creator · License/permission: basis")`
- Consecutive `gallery:` image blocks render together as one responsive gallery.

First-party assets must live under `site/assets/`. External images must use HTTPS and have documented reuse rights. The caption is for reader-facing attribution; it does not replace the editorial rights record. Never use unlicensed anime screenshots, posters, key visuals or fan art.

## Completion definition

A launch piece is complete only after research/writing, factual verification, image-rights review, alt/caption/credit review, rendered mobile check, editorial approval and explicit publication approval. A draft, outline, demo card or quiz shell does not count as a published piece.
