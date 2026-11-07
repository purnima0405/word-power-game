# Saved progress, active time and history

## Saved progress (`src/state/progress.ts`)

```ts
interface Progress {
  version: 1;
  sessions: Record<string, SessionProgress>; // completed, bestMastery, lastResult, completedAt, plays
  words: Record<string, WordProgress>;       // seen, correct, wrong, streak, weak
  runs: Record<string, RunState>;            // in-flight session: seed, stepIndex, answers
  // added later, all optional:
  history?: ActivityEntry[];                 // newest last, at most 200
  activeSeconds?: Record<string, number>;    // per local day, last 60 days
  bests?: Partial<Record<QuickPlayMode, number>>;
}
```

**Rules.**

- **Progress only grows.** Replaying a session keeps the best mastery, and nothing ever re-locks.
- **New fields are optional and the version stays `1`.** Progress saved before history, time and
  bests existed loads unchanged, and the new fields appear only when first used. A test loads
  an old document and checks it round-trips untouched. Raising `version` would need a migration
  and a test; nothing so far has needed one.
- **Damage is contained.** If the whole document can't be read (bad JSON, another version), the
  original is copied to `wpme.progress.v1.unreadable-<time>` before anything is saved over it. If
  even the copy fails, the app stops saving rather than overwrite it. If only one of the newer,
  display-only fields is malformed, that field alone is dropped and the rest of the progress is
  kept.
- **Writes go through named functions**: `markSeen`, `recordWordResult`, `startRun`, `updateRun`,
  `completeSession`, `recordActivity`, `addActiveTime`, `recordBest`. There are no ad-hoc writes
  from screens.

*Why not keep history, time and bests in their own keys, like settings?* They describe the
learner's work, and they belong in the one file a learner would download or back up. Settings
and the welcome flag describe the device, so they stay apart.

## Active learning time (`src/state/activeTime.ts`)

**Problem.** The daily goal is in minutes. Wall-clock time from opening a session to closing it
would count a session left open over lunch, so the goal would be met by not learning.

**How it works.** `useActiveTime(paused)` runs while a session or a `Drill` (Review, Quick Play,
root study) is on screen. It listens for interactions: pointer, key, wheel, scroll, input.

- The gap between two interactions is credited **only if it is 90 seconds or less**. A longer gap
  counts as time away and is credited nothing.
- Nothing is counted while the page is **hidden**, or while the activity is **paused** (Root
  Rush's pause button).
- Opening the screen counts as an interaction, so reading the first page counts once the learner
  acts on it.
- Time is saved in 15-second chunks, and on leaving, hiding or closing the page. That way a click
  doesn't rewrite all of saved progress.
- Seconds are credited to the **local** day (`2026-11-07`), and only the last 60 days are kept.

**Trade-offs.** The figure errs low: a learner who reads one long explanation for two minutes
without touching anything loses that stretch. That was preferred to the alternative of counting
time that wasn't spent learning. Estimating time from the plan (`stepSeconds`) was also
considered and rejected: it says how long a step *should* take, not how long the learner spent.

Browsing the Roots index or the Word Map isn't counted. Only the screens where the learner
answers questions are.

## The daily goal

A setting (10, 15, 20 or 30 minutes; default 15) in `wpme.settings.v1`. My Progress shows
today's minutes against it and draws it as a dashed line on the week. There are no streaks,
penalties or notifications. The copy says so: "a day off costs nothing."

## Learning history

`recordActivity` adds an entry when something is **finished**:

| Kind | When | Example |
|---|---|---|
| `part` | a Part of a session ends (not the last) | Session 3 · Part 2 of 5 finished: *Love, hate and marriage · 7 of 9 right first time* |
| `session` | a session is completed | Session 3 completed: *Origins and Related Words · 74% · Learning* |
| `review` | a Review round ends | Review: *Focus: Recall · 10 words · 14 of 20 right* |
| `play` | a Quick Play round ends | Quick Play · Root Rush: *6 of 8 · time ran out* |

The newest 200 entries are kept. Root study isn't listed: its answers are recorded on the words,
and its time counts toward the day, but it was kept out of the history to keep the list about the
journey and its practice rounds.

## My Progress (`/progress`)

Read-only. It shows sessions finished, distinct words met, minutes this week, today against the
goal, the last seven days as bars (each day's minutes are also in text, for screen readers), the
last 20 history entries, and the skill profile (the same `SkillBars` as Review). A new learner
sees zeros and empty states, never sample numbers.

## Not built

- **Reset progress** from the app. The prototype had it; it is the one feature that can destroy
  learning data, and it isn't needed for learning. Download in Settings gives a copy.
- **Import** of a downloaded file.
- **Overall mastery** as a single number. No formula was agreed, and averaging session scores of
  very different sizes would be misleading.
