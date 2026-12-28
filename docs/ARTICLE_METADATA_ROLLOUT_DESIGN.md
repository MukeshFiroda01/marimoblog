# Article metadata architecture and rollout plan

Status: design only; no schema or runtime changes in this document.

## 1. Current-state facts

The public article record currently contains `id`, `kind`, `title`, `body`, `anime_id`, `studio_draft_id`, and `created`. The public Worker exposes article list/detail reads and an export used by the static Pages build. The export currently emits the article body and comments into static JSON; the builder derives the excerpt and reading-time estimate itself.

Studio drafts are private rows with `kind`, `title`, `body`, `source_frontmatter`, `anime_id`, `status`, `public_article_id`, and timestamps. Markdown import preserves the complete front-matter block as source text, but only interprets `title`, `kind`, and `status`. The public bridge currently transfers article content, not a typed metadata contract.

The public article renderer escapes article text and splits it into paragraphs. Do not start accepting raw HTML or treating untrusted Markdown as trusted HTML as part of a metadata rollout.

## 2. Product and compatibility goals

- Keep every existing article readable and preserve its current URL/hash route.
- Keep guest access and the current static-first reading experience.
- Keep Cloudflare Workers + D1 as the public API/data layer.
- Keep Studio drafts private until the existing human review and explicit publication process authorizes publication.
- Make metadata optional; legacy rows must not require backfills to render.
- Avoid a single large migration that couples authoring, publishing, static generation, and frontend rendering.
- Do not introduce external image storage or a paid service as a prerequisite. Cover images can initially be HTTPS URLs; assess R2 separately for owned uploads.
- Do not claim that this design or its migration has been applied to staging or production.

## 3. Proposed public article fields

Add nullable/defaulted columns to the existing `articles` table in an additive migration:

| Field | Type | Purpose / validation |
|---|---|---|
| `slug` | TEXT nullable | Human-readable stable URL key; unique when non-null. |
| `author_name` | TEXT nullable | Display attribution; plain text, bounded length. |
| `excerpt` | TEXT nullable | Explicit editorial summary; fallback to current body excerpt. |
| `cover_image_url` | TEXT nullable | HTTPS URL only, bounded length; no arbitrary schemes. |
| `seo_title` | TEXT nullable | Search title; fallback to article title. |
| `seo_description` | TEXT nullable | Search description; fallback to excerpt/body excerpt. |
| `status` | TEXT NOT NULL DEFAULT 'published' | Initially only `published` is served publicly; future workflow states require explicit contract. |
| `published_at` | TEXT nullable | Publication timestamp; legacy rows may remain null and use `created` as display fallback. |
| `updated_at` | TEXT nullable | Content revision timestamp; use for editorial freshness, not as a replacement for `created`. |

A partial unique index on non-null `slug` is preferable to rewriting existing IDs or requiring immediate slug backfills. Generate slugs in the publishing service, normalize Unicode deliberately, reserve route words, and resolve collisions deterministically. Once published, a slug should be immutable by default; a future redirect table is required before supporting slug changes.

Tags should be normalized in a separate `article_tags(article_id, tag, normalized_tag)` table with a uniqueness constraint on `(article_id, normalized_tag)` and an index on `normalized_tag`. This avoids brittle comma-separated strings and allows indexed filtering. Enforce a small maximum tag count and length at the API boundary. Keep tags optional.

Do not add author account IDs until authentication and author identity are designed. A display-only `author_name` is not proof of identity.

## 4. Publication and legacy semantics

- Existing rows receive `status='published'` from the column default; no existing article should disappear.
- Public list, detail, comments, and export queries must explicitly filter `status='published'` after the migration. Before that migration, all existing rows are implicitly public.
- A draft or scheduled status must never be exposed through public list, detail, static export, search, or comment endpoints.
- New public writes must not be enabled merely because the column exists. The signed Studio bridge remains the authorized publishing boundary.
- Legacy `created` remains intact. Do not fabricate historical `published_at` values. Frontend display can fall back to `created` when publication time is absent.
- Keep `id` as the permanent internal identifier. Existing `#/article/:id` links remain valid; slug URLs can be introduced as an additional route with canonical metadata only after compatibility tests.

## 5. Studio draft contract

The private draft table already preserves raw Markdown front matter, but the importer currently interprets only title, kind and draft status. In a later, separate Studio change:

1. Define a versioned allowlisted metadata object (for example, `metadata_version: 1`) for author display name, excerpt, cover image URL, SEO title/description, tags, and intended slug.
2. Parse and validate supported front-matter fields into typed draft fields or a canonical JSON metadata column; retain original `source_frontmatter` unchanged for provenance and round-trip fidelity.
3. Treat unknown front-matter keys as preserved source metadata, not as trusted executable instructions or automatically accepted publication data.
4. Show metadata validation errors in the draft editor and preview. Do not silently truncate or discard invalid values.
5. Include the validated metadata snapshot in the signed publication payload and in the audit detail/hash.
6. Public bridge must validate every field independently. Never trust Studio UI validation alone.
7. The public bridge must write article fields and tags atomically with publication idempotency and the existing site revision bump. Repeated publication requests must not create duplicate articles or duplicate tags.

The Studio publication checklist remains human-attested. Metadata completeness must not automatically approve source accuracy, attribution, media rights, originality, or mobile rendering.

## 6. Static export and cache invalidation

The current export fingerprint is revision-oriented and the site builder writes per-article JSON snapshots. Every metadata write, tag change, publication, unpublication, and deletion must invalidate the export fingerprint/site revision.

Export contract:
- Include only published articles.
- Export only public display fields; never export draft IDs, private source front matter, internal review notes, or private audit data.
- Include slug and metadata in both the list index and per-article detail JSON.
- Preserve existing keys and response shape for current clients; new fields are additive.
- Derive fallback excerpt/SEO values consistently in one shared helper so API, static export, and frontend cannot disagree.
- Empty successful exports must remove stale per-article JSON files; failed/unchanged exports must preserve the last known-good snapshot.
- Ensure the fingerprint changes for metadata-only edits, including tag order normalization and cover image/SEO changes.
- Bound response size and per-article body size; do not regress the current static-first strategy.

## 7. Rendering and security

- Continue escaping all plain-text metadata at render time.
- Validate cover URLs as HTTPS and reject javascript:, data:, file:, protocol-relative, and malformed URLs. Consider an explicit image-host allowlist if arbitrary remote images become a risk.
- Never interpolate title, excerpt, tags, author, or SEO fields into HTML without context-appropriate escaping.
- Do not render raw HTML from article body. If rich Markdown is introduced, use a maintained parser plus a restrictive sanitizer/allowlist and test XSS payloads (event handlers, SVG, javascript URLs, malformed nesting, encoded schemes).
- Add safe fallbacks for missing images and failed image loads; do not make the article body depend on a remote cover image.
- Canonical URLs and structured data must use the configured public origin, not an untrusted Host header.

## 8. Migration and release sequence

### Phase A — contract and tests (no database changes)
- Add contract tests for current legacy article list/detail/export behavior.
- Define metadata validation helpers and fallback rules in isolation.
- Add fixtures representing legacy rows with no metadata.
- Verify current ID routes, comments, static export, and guest reading remain unchanged.

### Phase B — additive public schema (separate reviewed migration)
- Add nullable metadata columns and `status DEFAULT 'published'`.
- Add partial unique slug index and tag table/indexes.
- Preflight with `PRAGMA table_info(articles)` and `PRAGMA index_list(articles)`; inspect table constraints before applying.
- Apply to a disposable test database first, then staging only after explicit approval.
- Verify row counts and legacy article readability. Do not run against production without separate explicit approval.

### Phase C — backward-compatible API/export
- Add metadata validation and additive response fields.
- Filter by published status.
- Add export fingerprint tests for every metadata field and tags.
- Add empty-export, stale-snapshot, failed-export, and unchanged-export tests.
- Verify Studio bridge idempotency and transaction behavior.

### Phase D — Studio authoring and publication
- Extend the typed draft metadata contract and editor preview.
- Preserve raw front matter.
- Add tests for invalid URLs, long fields, duplicate tags, slug collisions, unknown keys, and round-trip imports.
- Publish through the existing signed bridge only; keep publication controls disabled until separately approved.

### Phase E — frontend and SEO
- Render metadata progressively with legacy fallbacks.
- Add slug route as an alias; retain ID route.
- Add canonical, Open Graph and Article structured data with escaping and origin validation.
- Test keyboard, mobile, image-failure, no-JS/static, and screen-reader behavior.

## 9. Required test matrix

| Area | Cases |
|---|---|
| Legacy compatibility | Null metadata, legacy date fallback, ID route, current comment rendering |
| Status isolation | Published visible; draft/scheduled/unpublished absent from every public read/export |
| Slugs | Unicode, punctuation, reserved words, collisions, case normalization, immutable published slug |
| Tags | Duplicate case variants, empty tags, max count/length, filtering and index use |
| Metadata validation | Oversized fields, invalid URL schemes, malformed values, unknown fields |
| Security | HTML/script injection in every text field; malicious image URLs; markdown XSS if Markdown is later enabled |
| Export | Metadata-only invalidation, stable fingerprint, empty export pruning, failure preservation, unchanged preservation |
| Studio bridge | Signature, replay rejection, idempotent retries, atomic article+tag writes, site revision bump |
| Performance | Query plans, bounded list responses, export response size, static page payload, comment pagination |
| Accessibility | Alt text policy, missing cover image, heading order, focus, mobile layout |

## 10. Explicit non-goals for this phase

- No migration, deployment, publication, production data write, or editorial control change.
- No mandatory login; guest reading remains.
- No raw HTML support.
- No change to article IDs or deletion of legacy content.
- No assumption that a display author name represents an authenticated user.
- No external image-storage commitment; evaluate Cloudflare R2 only when upload requirements and cost are measured.

## 11. Open implementation decisions

Before implementation, confirm from the current Studio publication path and public bridge:
- exact payload shape and idempotency key semantics;
- whether article creation and tags can be written in one D1 batch while preserving existing reservation/nonce guarantees;
- whether the public article list is currently built from the API or static JSON in each route;
- the configured canonical public origin and any existing image-host policy;
- whether the existing public D1 migration has already been applied to each target database (inspect schema; do not infer from repository files).

These are implementation preconditions, not reasons to run a migration speculatively.
