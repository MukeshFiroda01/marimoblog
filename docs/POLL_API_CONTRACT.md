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

## D1 schema and migration

Fresh databases receive `polls` and `poll_options` from `worker/schema.sql`. Existing databases require the additive `worker/poll-schedule-migration.sql` migration.

The migration:
- Creates scheduled-poll and option tables plus lookup indexes.
- Does not create, activate, publish or schedule a poll.
- Preserves the legacy `poll(option, votes)` table and its rows.
- Is designed to be safely re-run with `IF NOT EXISTS`.

**Deployment dependency:** the migration must be applied to the public MarimoBlog D1 database before deploying the Worker code that queries these tables. Applying the migration or deploying the Worker requires explicit approval and has not been done.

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
