# MarimoBlog community poll API contract

Status: source implementation and local regression coverage added on 2026-12-27. The scheduled-poll migration has **not** been applied to any Cloudflare D1 database, and the Worker has **not** been deployed.

## Why this contract exists

The public page at `site/quizzes/index.html` consumes a scheduled poll object. The previous Worker endpoint returned a legacy array of `{option, votes}` rows and accepted `{option}` on vote submission. That shape did not match the page, which expects numeric poll/option IDs, labels, closing time and a returned updated poll object.

The new contract aligns the page and Worker while retaining the legacy `poll(option, votes)` table for existing export consumers.

## Read the active poll

`GET /api/poll`

Returns `null` when no poll is currently active. Otherwise:

```json
{
  "id": 12,
  "title": "Which anime should we spotlight next?",
  "category": "Community spotlight",
  "ends_at": 1800000000,
  "options": [
    {"id": 31, "label": "Series A", "votes": 4},
    {"id": 32, "label": "Series B", "votes": 7}
  ]
}
```

Only a poll whose status is `active`, whose start time has arrived and whose end time is still in the future is returned. Options are ordered by `position`, then ID.

## Submit a vote

`POST /api/poll/vote`

Request:

```json
{"poll_id": 12, "option_id": 31}
```

Success returns the refreshed active-poll object in the same shape as the GET endpoint.

- Invalid or non-positive IDs: HTTP 400.
- Poll is not active or has expired: HTTP 409.
- Option does not belong to that poll: HTTP 404.
- More than three accepted vote requests from the same Cloudflare visitor IP in 60 seconds: HTTP 429.
- Oversized request body: HTTP 413.

The vote update is conditional on the poll still being active and on the option belonging to the selected poll. The browser stores a reminder in local storage, but that is not identity verification. IP-based throttling is abuse friction, not a reliable one-person-one-vote guarantee. The UI must not claim otherwise.

## Poll creation and activation — current operational limitation

There is currently **no public or Studio poll-authoring endpoint/UI**. The migration creates empty tables; it does not seed a poll. A poll with status `scheduled` is not automatically promoted to `active` by a cron job or the Worker. Until poll management is implemented, an operator must create the poll and its options through the authenticated Cloudflare D1 dashboard, then verify the public GET endpoint. Do not expose arbitrary poll writes to readers.

Example operator workflow in the public D1 console after the migration is approved and applied:

1. Insert the poll with an explicit UTC Unix-time window. For a poll intended to start immediately and close in seven days:

```sql
INSERT INTO polls (title, category, starts_at, ends_at, status)
VALUES (
  'Which anime should we spotlight next?',
  'Community spotlight',
  unixepoch(),
  unixepoch() + 7 * 24 * 60 * 60,
  'active'
)
RETURNING id, starts_at, ends_at;
```

2. Use the returned poll ID to insert options:

```sql
INSERT INTO poll_options (poll_id, label, position)
VALUES
  (12, 'Series A', 0),
  (12, 'Series B', 1),
  (12, 'Series C', 2);
```

Replace `12` with the actual returned ID. Confirm the row, options and time window in D1, then check `GET /api/poll`. The public API only exposes rows marked `active` whose time window contains the current time. This example is documentation only; no poll has been inserted into staging or production.

Operational notes:
- `scheduled` is currently a stored status, not an automated scheduling mechanism.
- Expired polls stop being served even if their status remains `active`; an operator may mark them `closed` later.
- If multiple active polls overlap, the API serves the one with the latest start time (then highest ID).
- The browser disables all poll choices while a vote request is pending and after a successful vote in that browser. This is a usability safeguard, not server-side duplicate-vote prevention.

## D1 schema and migration

Fresh databases receive `polls` and `poll_options` from `worker/schema.sql`. Existing databases require the additive `worker/poll-schedule-migration.sql` migration.

The migration:
- Reuses existing scheduled-poll tables when they are already present. The currently inspected public production and staging D1 databases already contain compatible `polls` and `poll_options` columns, though their table definitions include additional Studio fields.
- Replaces the prior `polls_active_window` and Studio `polls_schedule` indexes with `polls_active_order`; it does not alter existing poll rows or the additional Studio columns.
- Creates scheduled-poll and option tables plus lookup indexes.
- Does not create, activate, publish or schedule a poll.
- Preserves the legacy `poll(option, votes)` table and its rows.
- Is designed to be safely re-run with `IF NOT EXISTS`.

**Deployment dependency:** the migration must be applied to the public MarimoBlog D1 database before deploying the Worker code that queries these tables. Applying the migration or deploying the Worker requires explicit approval and has not been done.

## Active-poll lookup index

The active-poll query filters by status and start/end window, then selects the latest start time with ID as a deterministic tie-breaker. The schedule index is ordered as `(status, starts_at DESC, id DESC, ends_at)`, allowing SQLite to satisfy the ordering from the index instead of building a temporary B-tree. The migration replaces the earlier `polls_active_window` index; the fresh schema uses the same index definition. A regression test seeds representative poll rows, runs `ANALYZE`, and asserts the query plan uses `polls_active_order` without a temporary sort.

## Export cache invalidation

The `/api/export` fingerprint includes the sum of legacy poll votes and scheduled `poll_options.votes`. A scheduled-poll vote therefore invalidates the cached export fingerprint even though the legacy export payload remains backward-compatible.

## Verification

The Worker regression suite now covers:
- Empty state when no poll is active.
- Active poll response shape expected by the public page.
- Numeric ID validation and option-to-poll ownership.
- Vote count updates and rate limiting.
- Expired-poll read and vote behaviour.
- Additive migration against a legacy schema, idempotent re-application and preservation of legacy poll rows.
- Scheduled-poll vote invalidation of the export fingerprint.

A successful local/CI regression suite does not prove that production D1 has the migration or that the deployed Worker serves this contract. Those remain separate, approval-gated integration steps.
