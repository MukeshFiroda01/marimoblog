# Daily Anime Quiz — rollout notes

The public quiz feature adds a randomized five-question daily challenge, unlimited unranked practice, streak tracking, XP scoring and weekly/all-time leaderboards.

## What is stored

- Question bank: prompt, four answer choices, correct choice, explanation, category and difficulty.
- Daily session: Supabase user UUID, India-time day key, selected question IDs, shuffled choice order, progress and final score.
- Answer rows: selected choice and correctness for each daily question.
- Quiz profile: display name, optional MyAnimeList character avatar URL, XP, current/best streak and leaderboard opt-in.

Email addresses, passwords, access tokens and Supabase service-role credentials are not stored in D1. Public leaderboard rows expose only the display name, optional character avatar, XP and streak. Participation is opt-in and off by default. Guest practice does not create an account record, count toward a streak or appear on the leaderboard.

## Apply the public D1 migration

This migration is separate from the original schema because existing databases already contain production data.

1. Open Cloudflare Dashboard → Storage & Databases → D1 → `marimoblog` → Console.
2. Open `worker/quiz-migration.sql` from this repository.
3. Paste the complete SQL into the D1 Console and execute it once.
4. Confirm that `quiz_questions` contains at least 50 published questions and that the `quiz_profiles`, `quiz_daily_sessions` and `quiz_answers` tables exist.

Do not run this migration until the code PR has been reviewed and explicitly approved for rollout. It is additive and does not modify existing articles, comments, polls or analytics.

## Daily rules

- One ranked daily challenge per signed-in account per day, based on Asia/Kolkata (IST).
- Each challenge contains five distinct questions. Both question order and answer order are shuffled. The selector avoids questions from the previous seven daily sets whenever enough unused questions remain.
- A user can resume an unfinished daily challenge on the same day.
- A streak advances only after all five answers are submitted. Missing a calendar day resets the active streak to one on the next completed challenge.
- Scoring: 100 XP per correct answer, +100 XP for a perfect five, and +50 XP for completing the set.
- Practice mode is unlimited and unranked. The browser remembers up to 500 recently served question IDs and asks the Worker to avoid them; when fewer than five unseen questions remain in the selected pool, it starts a new cycle and may reuse older questions. This history stays in local browser storage and is not synced to an account.
- Weekly leaderboard totals the last seven IST day keys. All-time leaderboard uses accumulated XP.
- Leaderboard participation defaults to off. Users explicitly opt in and can opt out at any time.

## XP ranks and achievements

The quiz hub derives a lightweight rank from existing XP; no extra database columns or libraries are required:

| Rank | Lifetime XP |
|---|---:|
| Rookie | 0 |
| Scout | 500 |
| Ace | 1,500 |
| Elite | 3,000 |
| Legend | 6,000 |
| Mythic | 10,000 |

The profile also shows milestone badges for the first completed Daily 5, 3/7/30-day best streaks, a perfect five-question day, and 5,000 lifetime XP. These are calculated from the existing quiz profile and today's saved session. The "Perfect five" badge reflects today's result, not an unrecorded historical achievement.

## Authentication

The Worker validates each ranked request against the existing Supabase Auth `/auth/v1/user` endpoint using the existing public publishable key. No service-role key is used. The browser sends its current Supabase access token in the Authorization header; the Worker never stores the token.

## Rollout verification

Before production use:
- Apply the migration only after approval.
- Deploy the updated public Worker.
- Verify guest practice works while signed out.
- Verify a signed-in user can start, resume and complete one daily set.
- Verify duplicate answers and second daily attempts are rejected.
- Verify streak increments across consecutive IST days and resets after a missed day.
- Verify a user is absent from rankings until opting in, and disappears after opting out.
- Load-test the leaderboard and daily endpoints with realistic concurrent traffic.
