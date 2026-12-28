# Staging load test

This repository includes a dependency-free, read-only load runner for the public staging Worker.

## What it measures

The default scenario models **1,000 virtual visits over 15 minutes**. Each visit requests:

- `GET /api/articles`
- `GET /api/poll`
- `GET /api/community/integrations`

That is 3,000 read-only API requests, paced over the test window with at most 20 in-flight visitor workers. It reports request success/failure, achieved requests per second, and p50/p95/p99 latency overall and per endpoint.

This is a burst scenario, not 1,000 simultaneous connections and not the average daily traffic pattern. A thousand visits spread uniformly over 24 hours average about 0.012 visits per second; the 15-minute scenario intentionally checks a busier interval.

## Safety

- The target is hard-pinned to the public **staging** Worker hostname.
- The script does not accept a custom base URL.
- It sends GET requests only. It does not sign in, create users, send email, write analytics events, comment, vote, publish, or modify D1.
- Defaults are bounded to 1,000 visits, 15 minutes and 20 in-flight workers.
- Running without `--run-staging` is a dry run and sends no network requests.

## Run from GitHub Actions

1. Open the repository's **Actions** tab.
2. Select **Worker quality**.
3. Choose **Run workflow** on the integration branch.
4. Leave the optional load-test checkbox off for normal CI. Enable **Run the guarded 1,000-visitor read-only staging test** only when the staging Worker is ready for the extra traffic.
5. Review the JSON report in the job log.

The load-test step is deliberately opt-in and is not part of pull-request CI.

## What this does not prove

This read-only test does not validate Supabase sign-up/email confirmation, authenticated Studio routes, page-view POST ingestion, publication/retry behavior, or editorial controls. Those require separate staging E2E checks after the matching branch versions are deployed and test-account/email actions are explicitly approved. It is also not a 100,000-DAU capacity certification; it is an initial bounded API baseline.
