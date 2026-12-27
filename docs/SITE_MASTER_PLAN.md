# MarimoBlog — Master Product & Delivery Plan

**Document type:** Source of truth for product scope, architecture, editorial policy, implementation status and release gates.  
**Plan version:** 1.0  
**Prepared:** 2026-12-27  
**Status:** Planning baseline — not a claim that every feature is implemented or approved for release.  
**Repositories:** [Public site](https://github.com/MukeshFiroda01/marimoblog) · [Private editorial Studio](https://github.com/MukeshFiroda01/marimoblog-studio)

> **Operating rule:** This document is the canonical planning reference. Before changing code, content, infrastructure or priorities, compare the proposed work against this file and the live repository. Update this document when an approved decision changes. Never infer implementation from a roadmap item.

---

## 1. Product vision

MarimoBlog is an independent anime and entertainment discovery platform. It should help readers discover what to watch, understand stories and creative decisions, follow verified industry developments, explore media from its original host, and participate in thoughtful community experiences.

It is **more than a conventional text blog**. Its value should come from a connected set of experiences:

- Discovery and recommendations.
- Original analysis, explainers and editorial coverage.
- Current, source-verified anime news.
- Watchlists, reviews, profiles and watch-order guides.
- Visual knowledge: timelines, diagrams, comparisons and relationship maps.
- A media hub that points to or embeds content hosted by its original platform.
- A private, account-free personal library stored in the reader's browser.
- Quizzes, polls and carefully moderated community features.
- A separate private editorial Studio for research, drafting, review and publishing control.

### Product principles

1. **Reader value before volume:** no filler articles or empty feature shells.
2. **Evidence before publication:** factual claims need traceable sources; news needs freshness checks.
3. **Respect rights:** no unlicensed franchise art, screenshots, posters, manga panels, fan art, audio or video.
4. **Reader privacy:** do not require a reader account for core discovery, reading, saving or polling.
5. **Free-first operations:** prefer static hosting, existing Cloudflare resources, browser storage and free/open sources; do not add paid dependencies without explicit approval.
6. **Progressive enhancement:** the site should remain useful on mobile, slow connections and when optional external APIs fail.
7. **Separate public and private systems:** public readers must never receive Studio credentials, unpublished drafts or admin capabilities.
8. **No surprise publishing:** research and drafts are not publication approval.
9. **Honest status:** label planned, built, tested, staged and live features distinctly.
10. **Measured growth:** organic discovery, search quality, reader retention and genuine participation before monetisation.

---

## 2. Audience and use cases

### Primary audiences

- Anime viewers looking for new, seasonal, recent or overlooked series.
- Readers who enjoy story analysis, character writing, world-building and production craft.
- Viewers who want spoiler-aware recommendations and reliable watch orders.
- Fans who follow announcements, release schedules, trailers, interviews and industry explainers.
- Curious newcomers who need accessible context without fan-war gatekeeping.

### Core reader journeys

1. **Discover:** arrive at the homepage, browse a curated collection, filter/search, open a title or article.
2. **Understand:** read an analysis or explainer with useful visuals, source notes and spoiler labels.
3. **Follow news:** see the announcement date, publication/update date, primary source and what is confirmed versus uncertain.
4. **Choose what to watch:** compare recommendations by genre, length, tone, release status and spoiler level.
5. **Explore a title:** view synopsis, metadata, related works, official links, relevant articles and recommendations.
6. **Save privately:** add an anime/article to My Library without creating an account; export or import the local list.
7. **Watch/listen elsewhere:** deliberately load an official/provider-hosted trailer, interview, podcast or stream; remain subject to that provider's login, region and subscription rules.
8. **Participate:** take a quiz, vote in an active poll or join a clearly labelled external community destination.
9. **Return:** find updated collections, new articles and current announcements without being forced into notifications or an account.

---

## 3. Information architecture and navigation

### Primary navigation

The target top-level navigation is:

1. **Home** — editorial front page and entry points.
2. **Discover** — anime catalogue discovery, curated shelves, filters and recommendations.
3. **News** — verified announcements, release updates and industry coverage.
4. **Anime** — title pages and browseable anime catalogue.
5. **Articles** — analysis, explainers and editorial essays.
6. **Guides** — watch orders, beginner guides, timelines and practical explainers.
7. **Reviews** — reviews and transparent comparisons.
8. **Quizzes** — interactive knowledge and story-logic experiences.
9. **Media** — official trailers, interviews, podcasts and other hosted media.
10. **Community** — participation routes and, when built, moderated on-site discussion.
11. **My Library** — local-only saved titles and articles.

Navigation may be adapted for narrow screens, but no core destination should become undiscoverable. Do not add a top-level item merely because a page exists; it must have a useful experience and content.

### Page templates

- Home / editorial front page.
- Discover landing page.
- Search and filter results.
- Anime index and anime detail.
- News index, news detail and recurring briefing.
- Article index, category filters and article detail.
- Guide index and guide detail.
- Review index and review detail.
- Quiz index and quiz result.
- Poll detail and poll archive.
- Media index and media detail/collection.
- Community directory and later topic pages.
- My Library.
- About, editorial standards, contact/corrections, privacy, terms and accessibility.
- Custom not-found, loading, empty, offline/API failure and retry states.

### Content taxonomy

Keep editorial format distinct from topic tags. Suggested formats: Analysis, News, Explainer, Watchlist, Recommendation, Review, Comparison, Profile, Timeline, Watch Order, Quiz and Poll.

Use controlled topic tags such as Storytelling, Characters, Animation, Production, Music, Industry, Fantasy, Science Fiction, Mystery and Adaptation. Avoid uncontrolled tag proliferation and near-duplicate categories.

---

## 4. Homepage experience

The homepage should answer three questions quickly: what is worth reading, what is worth discovering, and what changed recently?

Target modules, ordered by editorial priority:

1. Lead editorial/news feature with title, short deck, category and meaningful cover.
2. Latest verified news with clear dates and source context.
3. Editor-curated anime discovery shelf (seasonal, trending or themed).
4. Featured analysis and explainers.
5. Watchlists/recommendations for different viewer intents.
6. Guides and reviews.
7. Media spotlight (official trailers/interviews; click-to-load).
8. Active poll or quiz, only when a complete experience is available.
9. Community entry points and selected discussion prompts.
10. Footer with editorial standards, corrections, privacy, contact and source policies.

Rules:
- Do not show empty sections, fake counts, fabricated trending labels or stale “latest” claims.
- Do not let an external API outage blank the entire homepage; use a last-known-good/static snapshot where safe and show a truthful stale-data state.
- Keep the first screen fast and legible; defer nonessential network requests.
- Use editorial curation, not a random API dump, as the primary homepage voice.

---

## 5. Discover and Anime catalogue

### Discover capabilities

- Search by title and known alternate titles.
- Browse by genre, year/season, format, status and popularity/trending/score/newest sort.
- Curated shelves: new to anime, short series, hidden gems, mood/theme collections, beginner-friendly paths and seasonal picks.
- Related titles and recommendations with a short explanation of why a title appears.
- Spoiler-aware labels and content notes where relevant.
- Clear filters, result count, pagination/incremental loading and useful no-result states.
- Responsive poster cards with consistent image treatment and metadata.

### Anime detail page

Where data is available and reliable:
- English/romaji title and alternate titles.
- Official synopsis with source attribution and spoiler handling.
- Format, season/year, episode count, status and genres.
- Cover/banner artwork subject to provider terms and hotlink policy.
- Related seasons, sequels, prequels and adaptations.
- Recommendations with rationale.
- Main studio and production credits when verified.
- Official site, publisher/platform and catalogue links.
- MarimoBlog articles, reviews and guides related to the title.
- Save-to-My-Library control.

### Data provider policy

The current code uses AniList GraphQL for anime data and has static JSON build snapshots/fallbacks. Treat AniList as an external dependency, not an owned database.

- Check current API terms, rate limits, attribution and caching expectations before expanding use.
- Do not scrape MyAnimeList or other sites to bypass restrictions.
- Keep provider-specific code behind an adapter so it can be replaced.
- Cache and serve a safe last-known-good snapshot when allowed.
- Validate external responses and never trust remote HTML.
- Avoid collecting personal reader data from discovery requests.

---

## 6. Editorial content strategy

### Launch collection target

The agreed initial editorial collection is **30 complete pieces**:

| Format | Target |
|---|---:|
| In-depth analysis/articles | 10 |
| Anime news and explainers | 5 |
| Watchlists/recommendations | 4 |
| Reviews/comparisons | 3 |
| Character/universe profiles | 3 |
| Timelines/watch-order guides | 2 |
| Quizzes/polls | 3 |
| **Total** | **30** |

The detailed 30-title brief remains in `docs/LAUNCH_EDITORIAL_PLAN.md`. It is a target collection, not a claim that all 30 are drafted, verified or published. Quizzes and polls count only when fully usable, including explanations or a real close/result state.

### Editorial quality standard

Every article brief should record:
- Reader question and search intent.
- Format, intended length and distinct angle.
- Target audience and prerequisite knowledge.
- Spoiler level (none / light / moderate / major) and spoiler boundary.
- Thesis and outline.
- Primary sources and secondary corroboration.
- Claim-to-source ledger for factual assertions.
- Date checked and next review/expiry date where relevant.
- Image/media assets and documented rights.
- SEO title, description, canonical path and internal links.
- Author/editor, review status and correction history.

### Research method

1. Start with primary sources: official studio/publisher/platform announcements, official episode/film pages, production credits, interviews and release notices.
2. Corroborate context with reputable secondary reporting and specialist publications.
3. Check date, territory, timezone, release format and whether an announcement is confirmed, rumoured or speculative.
4. Preserve source URLs, access dates and the exact claim each source supports.
5. Distinguish fact, interpretation, opinion and unresolved information.
6. Do not turn a rumour into a headline that reads as confirmed.
7. Recheck time-sensitive claims immediately before publication.
8. If the evidence is weak or no meaningful announcement exists, do not manufacture news; publish a clearly labelled evergreen explainer or wait.

### News lifecycle

Each news item needs:
- Event/announcement date and timezone if relevant.
- Article publication date and last-verified/update date.
- Primary source link and supporting sources.
- Status: confirmed, developing, corrected, superseded or expired.
- Region/platform/availability notes.
- Recheck trigger and expiry/archive rule.

News should not remain “latest” after it is stale. Corrections should be visible and dated.

### Launch content priorities

The initial 30-piece collection is a balanced library, not a demand to publish all at once. Prioritise:
1. High-quality evergreen pieces that establish editorial identity.
2. A small number of genuinely current, source-rich news explainers.
3. Useful beginner/watch-order/watchlist content.
4. Reviews and profiles with a clear point of view.
5. Complete interactive experiences.

Do not claim search demand, traffic potential or audience preference without actual data. Use Search Console/analytics or documented keyword research when available.

---

## 7. Article reading experience and visual system

### Reading layout

- Headline and short deck first.
- Cover image directly after headline/deck and before the introduction.
- Comfortable reading width, line length, font size and paragraph spacing.
- Clear heading hierarchy, table of contents for long pieces where helpful, and related links.
- Section images only at meaningful transitions; never split a paragraph or interrupt a thought.
- Galleries grouped into a labelled responsive block, not scattered through prose.
- Sources and further reading near the end or contextually beside the relevant claim.
- Visible spoiler labels and spoiler-safe previews.
- Comments/discussion below the article, not interrupting the reading flow.

### Image placement and rights

- Use original diagrams, commissioned art, properly licensed assets, public-domain material, or official press assets only where their terms permit the intended use.
- Never assume that a publicly accessible image is free to reuse.
- No unlicensed anime screenshots, posters, key visuals, manga panels, logos or fan art.
- Every informative image needs meaningful alt text; decorative images use empty alt text.
- Captions identify what the reader is seeing; credits and license/permission basis are recorded.
- Keep a per-asset provenance record: creator, source URL, date obtained, license/permission evidence, permitted uses and attribution.
- Lazy-load below-the-fold images; eager-load only the true lead image.
- Set dimensions/aspect ratio to avoid layout shift; use compressed responsive variants and sensible file-size budgets.
- No autoplay, intrusive popup, interstitial or unrelated decorative image.

### Current implementation note

The current PR branch contains an article image rendering helper and original SVG assets, plus an existing first power-systems draft. Verify the actual renderer and browser behaviour before assuming all planned image patterns are working. The draft is not approved or published.

---

## 8. Media Hub

Purpose: make it easy to find useful official media without hosting or pirating third-party content.

Possible categories:
- Official trailers and teasers.
- Studio/publisher interviews and announcements.
- Creator/production featurettes.
- Podcasts and audio interviews.
- Event panels and official livestream archives.
- Music links where the rights and provider terms allow.

Rules:
- Link to the original platform or use its permitted official embed.
- No downloading, rehosting or bypassing login, subscription, region or age restrictions.
- YouTube, Spotify, SoundCloud, Twitch and similar providers remain the hosts and control playback/availability.
- Do not autoplay.
- Load a third-party player only after the reader deliberately clicks/taps a consent/preview surface.
- Show provider name, title, creator/channel and a direct open-on-provider link.
- If embedding is blocked or unavailable, keep the original link usable.
- Respect provider embed policies, privacy settings, cookie requirements and content restrictions.
- Do not imply MarimoBlog owns or licenses the media.

---

## 9. My Library — privacy-first, account-free

My Library should not require a login, user account, server database, paid service or reader profile.

Initial local-only capabilities:
- Save/unsave anime titles.
- Save/unsave articles and guides.
- Optional personal status such as plan to watch / watching / completed / paused.
- Optional private notes and personal rating, stored only on the device.
- Search, filter and sort saved items.
- Export and import a portable JSON backup.
- Explain that browser data can be lost when site data is cleared or the device/browser changes.

Implementation rules:
- Use browser localStorage initially; consider IndexedDB only if measured storage/scale needs justify it.
- Namespace and version the data schema.
- Validate imported data and cap payload sizes.
- Never send library contents to the server.
- No account sync or cross-device sync in the initial scope.
- Provide a clear reset/export experience without destructive surprises.
- Do not claim data is backed up unless the reader exports it.

---

## 10. Quizzes and polls

### Quizzes

- Complete questions, clear answer choices and accessible keyboard interaction.
- Explain why the answer is correct after submission.
- Show a meaningful result and allow retry.
- Avoid copyrighted frame grabs or unlicensed franchise imagery.
- Do not collect names/email addresses for ordinary quiz participation.
- Clearly label subjective opinion quizzes versus knowledge quizzes.

Initial agreed experiences include:
- Behind the Screen: production-role quiz.
- Story Sense: character motivation and plot logic quiz.

### Polls

The previously agreed poll direction:
- Image-based nominee cards where rights permit.
- Weekly, monthly or custom-duration polls; annual periods are not in the initial scope.
- Start/end scheduling and automatic opening/closing.
- Votes and results update continuously while active.
- Public readers can vote without an account.
- Compact archive focused on winners/results, not a cluttered history feed.
- Studio manages poll drafts, options, schedule and status; public site can only read active/closed public data and submit votes.

Important integrity caveat:
- IP-based rate limiting is abuse mitigation, not proof of one-human-one-vote.
- Do not advertise verified unique voting unless a privacy-respecting identity/verification design is actually implemented and audited.
- Poll image rights and external asset stability must be checked.
- Do not silently reset or manipulate results.

---

## 11. Community

Community is a staged feature, not something to imply is fully live merely because a navigation item or external link exists.

### Early phase

- Curated links to official/approved Discord, Telegram, Reddit, YouTube or other communities.
- Clear external-site labels and moderation/age expectations.
- Reader discussion prompts attached to relevant articles.
- Existing article comments with validation, rate limiting and clear conduct rules.

### Later phase, only after moderation design

- Topic-based discussion spaces.
- Spoiler tags and title-specific spoiler boundaries.
- Report, block/mute and moderation queue.
- Spam/abuse controls, rate limits and audit logs.
- Community guidelines, appeals/corrections and escalation process.
- Privacy/data-retention policy.
- Moderator roles and permissions.

No user-generated community system should launch without a real moderation and abuse-response plan. No automatic social posting or spam.

---

## 12. MarimoBlog Studio — separate private editorial control plane

Studio is a separate private application/repository and must remain isolated from the public reader experience.

### Security boundary (non-negotiable)

- Public site and Studio use separate Cloudflare Workers and separate D1 databases/accounts as already decided.
- Studio may manage public editorial content and its own private research/draft data.
- Public Worker has access only to public/published data and public community interactions.
- Public client must never receive admin keys, Studio bridge secrets, private database credentials or unpublished drafts.
- No public admin route, hidden admin page, embedded secret or credential in static assets.
- Studio must authenticate and authorize every privileged action server-side.
- Secrets stay in Cloudflare secret bindings, never in GitHub code or browser JavaScript.
- Audit privileged changes and preserve attribution/status history.

### Studio modules

1. **Dashboard:** drafts awaiting research, review, approval, scheduled publication, stale news and system health.
2. **Research queue:** topic, audience interest evidence, source links, source quality, claim ledger, freshness and expiry.
3. **Content planner:** editorial calendar, briefs, tags, formats, target audience and status.
4. **Article editor:** structured draft, Markdown/visual blocks, image metadata and preview.
5. **News desk:** primary/secondary sources, announcement time, territory, verification state, update/expiry reminders.
6. **Media catalogue:** provider, title, creator, canonical URL, embed eligibility, rights/availability notes.
7. **Asset/rights register:** file, creator, source, license/permission, attribution and usage restrictions.
8. **Review workflow:** fact-check, copy edit, spoiler review, accessibility, SEO, rights review and final approval.
9. **Publishing controls:** create/update scheduled publication only after an explicit approved action.
10. **Poll/quiz manager:** question/options, images, schedule, results and archive controls.
11. **Community directory:** external destinations and moderation metadata.
12. **Analytics/quality:** content performance, broken links, stale items, errors and editorial corrections.
13. **Audit log:** who changed what, when, and why.

### Editorial states

Use explicit states such as:
- Idea
- Research queued
- Researching
- Brief ready
- Drafting
- Fact-check
- Editorial review
- Rights/accessibility review
- Approved
- Scheduled
- Published
- Needs update
- Archived

A draft must never become published just because it exists or a background job runs. Publication requires an explicit approved workflow transition.

---

## 13. Technical architecture

### Current observed baseline (must be rechecked before implementation)

The repository/branch inspected for this plan shows:
- A static public site in `site/`, with client-side navigation and static data/shim support.
- A Cloudflare Worker in `worker/worker.js` and D1 schema in `worker/schema.sql`.
- An AniList GraphQL integration and static JSON data snapshots through `site/nx-shim.js`.
- A GitHub Actions data update workflow.
- A separate Studio repository and separate Worker/database resources.
- Current public production Worker binding includes D1 `marimoblog`, origin allow-list, and secret bindings. Never expose secret values.
- Current public D1 has an articles table, comments, poll tables and other platform tables; production query previously showed only one short welcome/news article. This is an observed snapshot, not a permanent fact.

### Public site architecture

- Static HTML/CSS/JavaScript delivered from the existing static hosting path.
- Public Cloudflare Worker for narrowly scoped public APIs: published article reads, comments, poll reads/votes and explicitly approved public actions.
- D1 for public editorial records and community interactions.
- Static build/export JSON for read-heavy catalogue and first-screen content where suitable.
- AniList adapter for anime metadata with caching and fallback.
- No public write access to private Studio data.
- Avoid adding a new paid server, managed database or account system.

### Studio architecture

- Separate repository, Worker, D1 and credentials.
- Server-side authenticated admin API.
- Private drafts, research, source evidence, review states and editorial audit records.
- Controlled publishing bridge to public system with explicit approval and validation.
- No shared admin secrets or private DB binding in public Worker.

### Data boundaries

| Data | Public site | Studio |
|---|---|---|
| Published articles | Read | Create/review/manage |
| Unpublished drafts | Never | Read/write |
| Private research/source notes | Never | Read/write |
| Public comments | Read/write under controls | Moderate/manage |
| Poll public state/votes | Read/vote | Configure/manage |
| Admin credentials/secrets | Never | Server-side only |
| Reader My Library | Browser-local only | Never |
| Public anime catalogue snapshot | Read | Curate/monitor if needed |

### External services

- AniList: anime catalogue metadata, subject to its current terms and rate limits.
- YouTube/Spotify/SoundCloud/Twitch etc.: original-host media only.
- GitHub Actions: scheduled data build/update, with bounded requests and failure handling.
- Cloudflare static hosting/Workers/D1 already configured in the project.
- Do not add external services or paid APIs without a cost, privacy and reliability review.

---

## 14. Design system and accessibility

### Visual direction

Use the current restrained dark editorial visual language as the baseline until a deliberate redesign is approved:
- Dark charcoal surfaces, warm off-white text, muted secondary text.
- Restrained green accent and warm amber highlight.
- Clear typographic hierarchy, consistent cards, spacing and image crops.
- Avoid neon, excessive gradients, noisy AI effects and distracting motion.
- Visual polish should support reading, not compete with it.

### Responsive behaviour

- Mobile-first layouts and navigation.
- No horizontal page overflow.
- Touch targets and forms usable on small screens.
- Images and embeds scale to container width.
- Avoid heavy hero media and large uncompressed images.
- Test common narrow widths and desktop layouts.

### Accessibility baseline

- Semantic landmarks and heading order.
- Keyboard-accessible navigation, tabs, filters, quiz/poll controls and dialogs.
- Visible focus states.
- Sufficient contrast and no colour-only meaning.
- Alt text and captions for meaningful images/media.
- Form labels, useful validation and status announcements.
- Respect reduced-motion preference.
- No autoplay audio/video.
- Accessible error, empty, loading and success states.
- Screen-reader review of dynamic route changes and result updates.

---

## 15. SEO, distribution and organic growth

### Technical SEO

- Unique title and description per indexable page.
- Canonical URL and stable slugs.
- Open Graph/Twitter metadata with rights-cleared images.
- XML sitemap and robots rules.
- Structured data only where accurate (Article, BreadcrumbList, VideoObject when requirements are met); never fabricate ratings, authors or dates.
- Internal links between anime pages, articles, guides and collections.
- Clean 404 and redirect behaviour.
- Avoid indexing thin filters, duplicate query URLs or private Studio pages.

### Editorial SEO

- Write to a real reader question, not keyword stuffing.
- Match search intent and answer the question clearly.
- Use descriptive headings, concise introductions and original evidence.
- Link primary sources and relevant internal pages.
- Keep release/news dates accurate.
- Update or archive stale time-sensitive pages.

### Organic distribution

- Create share-ready titles, summaries and canonical links.
- Prepare platform-specific draft copy for X, Reddit, Telegram, Discord, Instagram and YouTube where appropriate.
- Human review before posting.
- No auto-publishing, mass posting, engagement manipulation or spam.
- No paid marketing or sponsored content in the initial growth phase.

---

## 16. Monetisation policy

Monetisation is not a launch blocker. Build trust and useful repeat readership first.

Potential future options to evaluate:
- Clearly labelled display advertising with frequency and layout safeguards.
- Clearly labelled sponsorships that fit editorial standards.
- Affiliate links only with visible disclosure and genuine reader value.
- Optional reader support only if operationally simple and lawful.

Non-negotiable:
- Ads/sponsors must never influence editorial conclusions.
- No disguised sponsored articles.
- No misleading affiliate recommendations.
- No intrusive popups or forced registration.
- Do not add paid infrastructure or subscriptions without explicit cost/benefit approval.
- User's initial preference is organic growth and no sponsored posts/paid marketing.

---

## 17. Privacy, security and abuse prevention

- Publish a plain-language privacy policy and explain third-party embeds.
- Collect the minimum data necessary for comments/polls.
- Do not create reader accounts or server-side reading profiles in initial scope.
- My Library remains local to the browser.
- Validate and bound every API input.
- Escape user content on output; do not inject untrusted HTML.
- Use server-side secrets and least-privilege bindings.
- Restrict CORS to intended origins; CORS is not authentication.
- Rate-limit public writes and admin failures; treat IP-based limits as mitigation, not identity verification.
- Validate article IDs and ownership before comment reads/writes.
- Add moderation/reporting before expanding UGC.
- Review dependency and API changes.
- Keep backups/export procedures for editorial data and document restore tests.
- Do not log secrets or unnecessary personal data.

---

## 18. Performance and reliability targets

Targets to validate on real devices and representative connections:
- Fast first meaningful content and usable navigation on mobile.
- Keep first-screen data bounded; defer noncritical API calls and embeds.
- Use compressed images with width/height or aspect ratio.
- Avoid loading external media players until requested.
- Cache stable public content safely and use stale-while-revalidate only where correct.
- Provide last-known-good data on catalogue/news API outages.
- Retry controls for failed content loads.
- Keep the public site useful when AniList or another external provider is down.
- Monitor Worker errors, D1 failures, broken source links and build failures.
- Do not report performance scores without a recorded test, device, network and date.

---

## 19. Analytics and success measures

Measure only what is useful and privacy-compatible. Do not introduce invasive tracking.

Suggested measures:
- Indexable pages with complete metadata and no critical errors.
- Search impressions/clicks and landing-page intent match.
- Article completion/engagement proxies where privacy-respecting analytics are available.
- Return visits and saves only if they can be measured without uploading local library contents.
- Discover search success and zero-result rate.
- External embed click-through, not third-party viewing completion unless provider supplies it lawfully.
- Quiz completion and poll participation, with clear integrity caveats.
- Broken source/media link rate.
- Editorial freshness and correction rate.
- Build/API availability and error rates.

Do not optimise for raw pageviews at the expense of trust, accuracy or reader experience.

---

## 20. Delivery roadmap and dependencies

### Phase 0 — Source-of-truth and audit
- Keep this master plan current.
- Inventory public and Studio repositories, branches, open PRs and dependencies.
- Map current production/staging Workers, D1 bindings, hosting and workflows.
- Establish a feature status matrix: planned / implemented / locally tested / CI tested / staging tested / production live.
- Reproduce the reported article-section issue before editing code.
- Capture current tests and known failures.

**Exit:** verified architecture map, reproducible issue, no assumed implementation.

### Phase 1 — Public reading foundation
- Repair article listing/detail and API/rendering paths.
- Confirm published-only public reads and no private leakage.
- Complete image renderer, captions, rights metadata, lazy loading and mobile reading flow.
- Improve loading/empty/error/retry states.
- Verify navigation, categories, search, sorting and pagination.
- Test comments and safe public write paths.

**Exit:** a reader can discover and comfortably read real approved content on mobile and desktop.

### Phase 2 — Editorial supply
- Audit all 30 briefs for distinct value, audience question, evidence availability and duplication.
- Build research queue and source/claim ledger.
- Improve the first analysis article with franchise examples and properly cited primary sources.
- Draft a small, high-quality set across analysis, news, guides and watchlists.
- Human fact-check, spoiler review, rights review and final editorial approval.

**Exit:** a credible, varied starter library; no placeholder content.

### Phase 3 — Discover and Anime
- Verify AniList data usage and caching.
- Improve search/filter/sort and curated shelves.
- Complete anime detail, related titles and article cross-links.
- Add stable fallback snapshots and API failure states.

**Exit:** readers can find and understand titles without dependence on a single live API.

### Phase 4 — Media and My Library
- Build official-provider media catalogue and click-to-load embeds.
- Build local-only library, versioned storage and JSON export/import.
- Test provider failures, browser storage limits and privacy boundary.

**Exit:** media discovery works without rehosting; saves remain local.

### Phase 5 — Quizzes, polls and community
- Complete quiz experiences and explanation/result states.
- Complete poll scheduling, active/closed states and archive.
- Audit vote abuse limitations and image rights.
- Improve comments and external community directory.
- Defer full on-site community until moderation tools/policy exist.

**Exit:** interactive features are complete, accessible and honestly described.

### Phase 6 — Studio editorial operations
- Audit private Studio repository and current workflow.
- Build research queue, editorial calendar, draft editor, source/rights registers and review states.
- Add secure preview and explicit publishing approval.
- Verify private/public separation and audit log.
- No automated publication without a human-approved state transition.

**Exit:** editors can research, draft, review and approve without exposing private material.

### Phase 7 — Release readiness and organic growth
- Cross-browser/device/accessibility/performance/security checks.
- SEO, sitemap, canonical, structured data and broken-link checks.
- Editorial standards, privacy, terms, corrections and contact pages.
- Staging smoke/regression and backup/restore verification.
- Human sign-off for release.

**Exit:** documented release checklist passes and user explicitly approves production release.

---

## 21. Testing and acceptance gates

Every feature should pass the relevant checks before it is called complete.

### Functional
- Navigation routes and deep links work.
- API responses match expected schema.
- Search/filter/sort/pagination work with zero, one and many records.
- Empty/loading/error/retry states work.
- Forms validate input and handle network errors.
- Reader library persists locally and import/export validates.
- Quiz and poll states are coherent across active/closed/expired cases.

### Content/editorial
- Every factual claim has source support.
- Primary sources are preferred and secondary context is identified.
- News freshness and region/date are accurate.
- Spoiler labels match the content.
- No filler, fabricated facts, fake metrics or unverified release claims.
- Every asset has documented rights and appropriate alt text.
- Publication approval is recorded.

### Security/privacy
- Public API cannot read drafts/private tables.
- No secrets in public bundles, repository or logs.
- Admin actions require server-side authentication and authorization.
- Inputs are bounded and output is escaped.
- Public writes have abuse controls.
- My Library data never leaves the browser.

### Quality
- Unit/integration tests pass.
- CI is green or every failure is explained and accepted.
- Browser tests on mobile and desktop pass.
- Accessibility keyboard/screen-reader basics pass.
- Performance checks record device/network/date.
- Staging smoke tests pass.
- No production change without explicit approval.

---

## 22. Current known status — snapshot at plan creation

This section is deliberately conservative. It records only evidence observed during planning and must be refreshed.

| Area | Observed status | Not yet established |
|---|---|---|
| Public site | Static site and client-side routing exist in repository branch. | Full route-by-route browser correctness and production behaviour. |
| Public Worker/D1 | Worker and D1 schema exist; production Worker has public DB binding and secret bindings. | Complete security audit and every endpoint's live behaviour. |
| Published articles | Read-only production D1 query showed one short welcome/news article. | Whether a different environment or later content update changed this. |
| Article renderer | Current branch has article image rendering and detail/list code. | Full browser regression and image rights/accessibility validation. |
| Anime discovery | AniList GraphQL and static snapshot code exist. | Current provider terms, rate-limit compliance and complete outage behaviour. |
| My Library | Local storage helper exists in current client shim for caching/comments. | Complete reader-facing save/export/import feature; do not assume built. |
| Quizzes | Quiz page/experiences were previously implemented in the branch. | Full current test status and accessibility acceptance. |
| Polls | Public poll API/schema and poll UI exist in the current project history. | One-person-one-vote integrity; this is not guaranteed by IP rate limiting. |
| Media Hub | Media-related work exists in PR #6. | Provider-by-provider embed compliance and full browser verification. |
| Studio | Separate repository and separate private infrastructure are established. | Full workflow completeness and security audit. |
| Editorial collection | 30 briefs exist in `docs/LAUNCH_EDITORIAL_PLAN.md`; a power-systems draft exists. | All 30 researched/drafted/approved/published. |
| Research memo | `docs/research/power-systems-evidence.md` was added to the PR #6 branch. | Editorial approval and final article rewrite. |
| Deployment | Staging/production resources exist. | No assumption that branch changes are deployed. |

### Branch and release context

- Public PR #6: `feature/media-hub-local-library` into `feature/publication-readiness-foundation`; it is an open draft PR according to the last verified project context.
- Studio is a separate repository; do not confuse Studio changes with public site changes.
- The supplied ZIP archive is dated **2026-11-21**. It is a historical snapshot and must not overwrite newer GitHub branch work.
- No PR merge, production deployment, production migration, article publication or secret change is authorised by this plan.

---

## 23. Decision register

### Confirmed decisions

- MarimoBlog is an anime/entertainment discovery platform, not only a blog.
- Studio is a separate private application/repository with separate Cloudflare Worker and D1; public site remains isolated from private drafts and admin credentials.
- Public site should only expose published content and public interactions.
- Core reader features should not require a login or paid reader account.
- My Library is browser-local; no cloud account/sync in the initial scope.
- Third-party media remains hosted by its provider; embeds are deliberate click-to-load, with no autoplay or access bypass.
- Editorial images must be original, licensed or otherwise explicitly permitted; no unlicensed franchise assets.
- Article images belong at meaningful reading transitions, not between paragraphs or as filler.
- The initial content collection target is 30 varied, complete pieces.
- Polls support weekly/monthly/custom periods, automatic open/close, public voting/results and a compact winners-focused archive; annual is out of initial scope.
- No automated social publishing or spam.
- Organic growth first; no sponsored posts or paid marketing in initial scope.
- Free-first; no paid service/dependency without explicit approval.
- No production deployment, migration, merge, publication or secret/control changes without explicit approval.

### Open decisions (do not silently assume)

- Final public domain/hosting arrangement and canonical URL.
- Whether the public site remains dark-only or gains a user-selectable theme.
- Exact on-site community scope and moderation staffing.
- Analytics provider and privacy approach.
- Monetisation timing and acceptable formats.
- Final publication cadence and named editorial owners.
- Whether My Library eventually needs optional export-based migration or sync (not part of initial scope).
- Exact source/provider contracts and image licensing for each future asset.

---

## 24. How this plan must be used

Before every substantial implementation batch:

1. Read this file and the relevant current repository code.
2. Confirm which repository and branch are being changed.
3. Check whether the task is planned, already implemented, partially implemented or blocked.
4. Inspect existing PRs, tests and dependencies before creating duplicate work.
5. Make the smallest coherent change that advances an approved phase.
6. Run relevant tests and report exact evidence.
7. Update the status table and decision register when implementation or decisions materially change.
8. Keep drafts unpublished and changes off production until explicitly approved.

**Truth rule:** A roadmap item is not an implementation. A commit is not a passing test. A passing test is not a staging deployment. A staging deployment is not production approval. A draft is not an approved article. A public link is not proof of rights.

This document should prevent scope drift and unsupported claims; it does not replace inspection of the live code, data, external provider terms or editorial sources.


## 25. Progress refresh — 2026-12-27

The implementation status register is the dated evidence ledger; the following estimates must not be interpreted as release approval.

- Public product implementation: approximately **60%**; Studio implementation: approximately **70%**. These are rough scope-completion estimates that include unmerged PR work, not launch-readiness scores.
- Launch collection: **16/30 (53.3%) prepared or implemented** — 14 unpublished article drafts and two quizzes. Fourteen pieces remain: two analyses, three watchlists/recommendation guides, three reviews/comparisons, three character/universe profiles, two timelines/watch-order guides and one poll experience/backend. All 14 current article drafts still need human editorial review and final source/rights checks.
- Read-only browser QA found two Hideshi Hino reports from different publishers and multiple related Black Clover/Kaguya announcement headlines. PR #6 now adds non-destructive related-coverage labels; it retains all publisher reports and source links. The latest CI run for PR #6 is 52063430479 and passed.
- Studio PR #56 adds a preview-first Markdown importer that creates private drafts only; CI run 52062246488 passed 182 tests. It is not deployed.
- Integration remains the critical path: PR #17 is four commits behind its PR #6 base; public PR #7 is not mergeable and is 24 commits behind its base; Studio's consolidated base and stacked branches need refreshed ancestry/CI. Staging still needs current-head deployment and end-to-end verification after approval.
- Release gates still outstanding include current combined staging smoke tests, signed Studio-to-public publishing, poll scheduling/results, analytics migration and privacy checks, 1,000/day load testing, accessibility/performance/security checks, backup/restore, human editorial sign-off and explicit production approval.

No production deployment, D1 migration, PR merge, publication, or secret/control change is authorised by this progress refresh.
