# MarimoBlog optional accounts and 1,000-daily-visitor growth plan

**Status:** Planned; no Supabase project, OAuth credentials, database, or production configuration has been created or changed.
**Planning date:** 2026-12-27
**Stacked branch parent:** Public site PR #8 (`research/scaling-and-cost-audit-2026-12-27`), which is based on PR #6 (`feature/media-hub-local-library`).

## Product decision

MarimoBlog should support at least **1,000 daily visitors** as an initial operating target, with a design that can grow beyond it. Reading must remain public and account-free. Accounts are optional and unlock convenience/community features rather than gate content.

Use **Supabase Auth as the identity provider**, initially with Google OAuth. Keep Cloudflare Workers and D1 as the existing application API and data layer. Evaluate file/media storage separately; Supabase Storage is not a dependency of the authentication decision.

This is a design target, not a claim that the deployed stack has passed a 1,000-user load test.

## Correct interpretation of 1,000/day

Daily visitors are not the same metric as monthly active authenticated users (MAU).

- If the same 1,000 people visit each day, that is approximately 1,000 distinct MAU.
- If 1,000 entirely new people authenticate each day for 30 days, that can approach 30,000 MAU.
- Supabase currently lists 50,000 MAU on Free, with unlimited total registered users and social OAuth providers included. MAU counts distinct users who sign in or refresh a token during the billing cycle; repeat sign-ins by the same person do not add another MAU.
- Therefore, 1,000 new authenticated users/day is within the published 50,000-MAU allowance in a 30-day month, assuming no other project usage consumes that allowance and pricing/terms remain unchanged.

Official references (recheck before implementation):
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/jwts

## Proposed architecture

1. **Static public site:** continue serving articles, images, CSS, JavaScript and public discovery data through current static hosting. Reading should not require Supabase or a Worker call.
2. **Supabase Auth:** own Google OAuth sign-in, identity, session issuance and account recovery. Email/password or magic-link login is a later optional provider decision, not a launch dependency.
3. **Cloudflare Worker:** verify Supabase access-token signatures and required claims before accepting authenticated actions. Validate issuer, audience, expiry and subject; use the provider's supported signing-key/JWKS rotation model. Never trust user-supplied IDs or user-editable metadata for authorization.
4. **Cloudflare D1:** continue storing application-owned records such as profiles, bookmarks, comments and preferences. Key user-owned rows by the immutable Supabase subject/user UUID. Add ownership checks to every read/update/delete path.
5. **Storage:** assess Cloudflare R2 or another suitable low-cost object store separately, based on actual media requirements, egress, image transformation needs, public/private access and lifecycle policy. Do not move reader-generated files or article assets until a measured requirement exists.

## Account feature boundaries

### Guest users (default)
- Read all public articles/news/guides.
- Browse Media Hub and quizzes.
- Keep the existing browser-local My Library, including export/import.
- Participate in features that are intentionally anonymous and appropriately rate-limited.

### Signed-in users (opt-in)
- Profile display name and avatar (with safe defaults and user controls).
- Cloud-synced bookmarks, only after explicit user action.
- Reading preferences and cross-device settings.
- Community participation such as comments; moderation and abuse controls remain mandatory.

Do not silently upload the current local library or reading history during sign-in. Offer an explicit import/sync choice and explain what will be stored.

## Security and privacy requirements

- Keep the Supabase publishable/anon client key public by design; never put service-role or secret keys in browser assets.
- Keep OAuth client secrets and privileged credentials out of Git, frontend bundles, logs and issue comments.
- Configure exact allowed redirect URLs and Google OAuth origins; reject wildcard production redirects.
- Use Authorization Code + PKCE where supported by the chosen browser flow.
- Worker verifies JWT cryptographic signature and claims; decoding a JWT is not verification.
- Never authorize using user_metadata/raw_user_meta_data; users can edit it. Use server-controlled application data for roles.
- Do not grant admin privileges based on email domain, display name, avatar or client-side state.
- Add per-user and per-network abuse controls for account-backed writes without treating shared IPs as unique people.
- Add account deletion/export and privacy-policy disclosures before enabling persistent profiles or cloud sync.
- Do not create a Supabase Postgres database dependency for app data unless a later measured architecture review justifies it.

## Capacity plan for 1,000 daily visitors

The current site is mostly static, so reader traffic should not translate into one Worker request per page asset. Capacity must be measured separately across these layers:

| Layer | What to measure | Initial acceptance target |
|---|---|---|
| Static hosting | monthly bandwidth, average transfer/session, cache behaviour, 4xx/5xx | Sustain 1,000 daily sessions at measured page weight with at least 30% bandwidth headroom |
| Worker API | requests/day, p50/p95/p99 duration, CPU, error and 429 rates | Sustain projected dynamic actions for 1,000 daily sessions without quota exhaustion; retain at least 30% daily request headroom |
| D1 | rows read/written per session, query plans, storage, busy/errors | Sustain projected interactions with at least 30% read/write headroom; no unbounded scans on hot paths |
| Supabase Auth | MAU, OAuth errors, token refresh failures, callback errors | 30,000 MAU planning envelope for 1,000 new authenticated users/day over 30 days, below current 50,000 Free MAU quota |
| Media | bytes transferred, cache hit ratio, image dimensions and egress | Keep large media off the Worker; optimize/responsive images and lazy-load below-fold content |

These are test gates, not guarantees. GitHub Pages bandwidth guidance, Cloudflare account-wide Workers/D1 quotas, and Supabase free-project inactivity behaviour must be rechecked against official provider documentation before launch. Supabase Free projects may pause after a week of inactivity; this operational constraint must be acceptable before choosing it for a production login dependency.

## Implementation sequence

1. **Now — architecture only:** preserve this plan in the roadmap; no credentials or project provisioning.
2. **Core integration first:** finish and validate current public PR dependency chain (#1 → #3 → #6 and #2 → #4 → #7); reconcile Studio dependencies (#23/#25/#26/#53/#54).
3. **Auth prototype branch:** add a small optional Google sign-in UI behind a feature flag, pinned client dependency, local/dev-only redirect configuration, session lifecycle and sign-out. No production credentials.
4. **Worker verification:** implement and test JWT signature/JWKS verification, issuer/audience/expiry checks, ownership enforcement, key rotation and fail-closed behaviour.
5. **Data model:** prepare (but do not apply) additive D1 schema for profiles/bookmarks; use immutable auth subject IDs, uniqueness constraints, pagination and deletion semantics.
6. **Privacy and UX:** guest-first UI, consentful import of local bookmarks, account export/deletion, policy updates and accessible OAuth error states.
7. **Staging validation:** only after explicit approval for staging changes, test Google OAuth callbacks, expired/forged/wrong-audience tokens, cross-user access denial, logout, account deletion and backup/restore.
8. **Capacity validation:** run repeatable load tests against an isolated environment, not production, with realistic static page weight and API action mix. Record p50/p95/p99, error rates, Worker requests, D1 rows and egress.
9. **Release gate:** production rollout only after review and explicit approval. Keep guest reading available if Auth is unavailable.

## Explicit non-goals

- No mandatory account wall.
- No migration of current D1 application data to Supabase Postgres.
- No Supabase Storage adoption by default.
- No automatic cloud upload of browser-local library data.
- No production OAuth client, secret, schema migration, deployment or publishing in this planning change.
- No claim that 1,000/day is already load-tested.

## Decision summary

Proceed with optional Supabase Google Auth as a later, isolated capability. Keep the site guest-first, keep Cloudflare Worker + D1 for app operations, and decide storage independently. The current published 50,000-MAU Free allowance provides room for the 1,000/day growth target, but static-host bandwidth, Worker and D1 limits—not Auth alone—must be measured before promoting capacity claims.
