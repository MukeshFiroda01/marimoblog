# MarimoBlog membership and feature allocation

Status: product specification; implementation is staged and not yet enabled in production.

## Product principle

Free readers must have enough useful functionality to discover MarimoBlog, participate, create, and share. Premium should sell depth, convenience, personalization, advanced creation, and analytics—not basic access to anime information or community participation.

Do not make a feature entirely Premium when its free version can attract new readers or create a sharing loop. Each feature should have a useful free core and a clearly differentiated paid upgrade where appropriate.

## Membership identities

- **Free**: default reader identity; no payment or account required for public browsing and guest-compatible features.
- **Premium**: paid membership emblem and Premium entitlements.
- **Creator**: separate creator role/badge for approved creator tools; not automatically a payment status.
- **Verified**: separate identity-verification mark. Payment must never grant verification, and verification must never imply payment.

Celebrity complimentary Premium and identity-verification programme is deferred. Do not implement it in this phase.

## Eight community/discovery features

| Feature | Free experience | Premium upgrade |
|---|---|---|
| Anime Detective | Daily mystery, standard cases, limited daily hints, public community cases and leaderboard participation. | Multi-stage investigations, advanced cases, extra practice, optional hint packs, case history and personal performance insights. |
| Anime Debate Arena | Read, join, comment and vote in public debates; basic spoiler controls. | Host advanced debate formats, create polls, attach structured evidence/source lists, schedule debates, and run private or invite-only rooms. |
| Manga-to-Anime Difference Tracker | Browse basic adaptation comparisons and community-submitted differences. | Detailed chapter-to-episode mapping, omitted/changed scenes, saved comparisons, custom notes and advanced filters. |
| Anime Event Calendar | Browse public events, premieres and release dates; basic event reminders where supported. | Personalized calendar views, multiple watchlists, advanced reminders, saved event collections and export/sync conveniences. |
| Community Tier Lists | Create, browse and share public tier lists with standard templates. | Unlimited saved drafts/lists, advanced templates, private lists, side-by-side comparisons and audience/performance analytics. |
| Fan Challenge Creator | Create and publish basic public quizzes/challenges with standard question formats. | Advanced question types, branching rounds, custom scoring, timed/private challenges, tournament formats and performance analytics. |
| Anime Timeline Explorer | Browse curated franchise timelines and standard watch orders. | Alternate orders, cross-franchise chronology where evidence supports it, custom paths, saved timelines and deeper relationship context. |
| Anime Knowledge Graph | **Keep the graph itself free to explore.** Browse core anime/franchise/character/studio/adaptation relationships, follow links, and share public graph views. This is a discovery and retention engine. | Advanced filters, deeper multi-hop exploration, custom graph paths, saved/private workspaces, comparison views, larger exploration sessions and export/analytics tools. |

### Knowledge Graph decision

The Knowledge Graph is a **hybrid feature, not a Premium-only feature**.

A free graph gives people a reason to explore, discover unexpected connections, share a link, and invite friends. That creates acquisition and repeat visits. Locking the entire graph behind Premium would hide one of the most naturally engaging discovery experiences.

Premium should pay for power-user capabilities around the graph: advanced filtering, deeper traversal, saved paths/workspaces, comparisons and export. Do not artificially hide basic facts or deliberately break useful free exploration. Apply any free usage limits only after measuring real infrastructure cost and user behaviour.

The free graph should include source/provenance links and clear uncertainty labels. Do not invent relationships to make the graph look fuller. Keep the first version lightweight: reuse existing anime metadata/API responses, native browser rendering and lazy loading; avoid a graph database or new client library until measured scale justifies one.

## Additional membership capabilities

| Capability | Free | Premium | Creator |
|---|---|---|---|
| Profile | Basic profile and existing avatar options | More themes, layout controls and showcase sections | Premium profile plus creator presentation |
| Anime statistics | Basic counts and summaries | Genre, completion, seasonal and history analytics | Premium analytics plus audience insights |
| Recommendations | Basic discovery | Preference-aware recommendations and richer controls | Premium |
| Tournaments | Join public events | Advanced tournament modes and personal performance history | Host/publish eligible creator events |
| Personal library | Existing local library and opt-in account sync | Advanced organization, tags, filters, saved views and export | Premium |
| Challenge tools | Basic public challenges | Advanced formats and analytics | Creator publishing and audience tools |
| Publishing | Standard reader participation | No special publishing privilege by default | Creator workflow, scheduling and eligible audience analytics |

Do not remove existing free functionality to manufacture a Premium benefit. Existing guest reading, article browsing, normal quiz participation, basic watchlist/library functionality and public community participation remain available.

## Technical and rollout rules

1. Build a server-verified entitlement foundation before enabling paid-only UI. A hidden button is not access control.
2. The browser must never be trusted to declare its own tier. Worker routes must verify the signed-in account and read entitlement state from the server.
3. Keep guest mode fully functional. Account creation and paid membership are optional.
4. Keep Premium, Creator and Verified as separate concepts/claims.
5. Entitlements need explicit status and optional expiry/revocation; never grant Premium based only on editable user metadata.
6. Do not integrate a payment provider or start collecting money until provider fees, India availability, tax/compliance, refund handling and webhook verification are reviewed.
7. Celebrity/creator complimentary access and identity checks are a later programme, not part of this rollout.
8. No production database migration, deployment, merge, payment activation or publishing without explicit approval.
9. Prefer existing APIs, browser-native capabilities and current infrastructure. Add no dependency unless it provides a necessary, measurable benefit.
10. Track free-to-Premium conversion, feature engagement, return visits, page weight, Worker CPU, database reads/writes and support burden before changing free limits.

## Implementation sequence

- **Phase 0 — Foundation:** server-side entitlement model, safe read endpoint, independent Premium/Creator/Verified labels, test coverage, and a disabled-by-default UI state. No payment provider.
- **Phase 1 — Engagement features:** build the free cores of Anime Detective, Debate Arena, Event Calendar, Tier Lists and the Knowledge Graph. Keep basic creation/participation open.
- **Phase 2 — Premium depth:** add advanced Timeline Explorer, Knowledge Graph workspaces, Difference Tracker detail, advanced challenge/debate tools, analytics and personalization behind server-checked entitlements.
- **Phase 3 — Creator tier:** creator publishing and audience tools, with a separate approval process.
- **Phase 4 — Monetization:** only after the product and operational review, add a payment provider and verified webhook-driven entitlement updates.
- **Later:** celebrity complimentary Premium and identity verification programme.

Each phase should be delivered as reviewable pull requests with tests and no production rollout by default.
