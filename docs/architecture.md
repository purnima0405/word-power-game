# Architecture

A single-page React app with no backend. The book's content is static JSON built from YAML, the
learning logic is plain TypeScript functions, and everything the learner does is saved in the
browser's `localStorage`.

## Layers

```text
 source/session-NN/session.yaml      the book, transcribed by hand
        │  npm run ingest  (scripts/ingest.ts → scripts/build-content.ts: validate, then write)
        ▼
 data/*.json                         book, sessions, words, roots, exercises
        │  imported at build time
        ▼
 src/content      Content            read-only lookups: word(id), rootsOf(session), familyOf(root, upto) …
        │
        ▼
 src/engine       pure functions     planSession → steps · partsOf → display-only Parts
                                     question generators · scoreSession · skills · roots · quickPlay
        │                            (no React, no storage; seeded random numbers)
        ▼
 src/state        stores             progress · settings · Root of the Day · welcome flag
                                     useActiveTime (active learning time)
        │                            each a small module over localStorage + useSyncExternalStore
        ▼
 src/components   shared UI          QuestionView (every question kind) · Drill (a run of questions)
                                     FamilyTree · WordDetail · SkillBars · Layout · book furniture
        │
        ▼
 src/screens      one per route      Home · Learn · Roots · SessionPlayer · SessionResults · Review
                                     QuickPlay · VocabMap · Progress · Settings · Welcome
        │
 src/App.tsx      routes (HashRouter)
```

The engine never imports React, and never reads or writes storage. Where it summarises saved
progress (`skillProfile` in `engine/skills.ts`) it takes the `Progress` object as an argument and
imports only its type.

## What happens when a learner answers

1. A screen renders a `Question` (built by the engine) with `QuestionView`.
2. `QuestionView` marks the answer and returns an `AnswerRecord`: correct or not, and which words
   were missed.
3. Inside a session, `SessionPlayer` stores the record in the in-flight run (`updateRun`) and
   updates the word's record (`recordWordResult`). After the last step, `scoreSession` turns all
   the run's answers into a mastery score and `completeSession` saves it and unlocks the next
   session.
4. Outside a session — Review, Quick Play, root study — the `Drill` runner does step 2's word
   update only. It never touches sessions or runs, which is how "practice never moves your place
   in the book" is enforced in one place.

## Saved state

| Key | Module | Holds | Why separate |
|---|---|---|---|
| `wpme.progress.v1` | `state/progress.ts` | sessions finished and best mastery, word records, in-flight runs; optional history, active seconds per day, Quick Play bests | the learner's work |
| `wpme.settings.v1` | `state/settings.ts` | theme, motion, keyboard hints, pronunciation button, text size, daily goal | a broken preference must never risk learning data |
| `wpme.rootOfTheDay.v1` | `state/rootOfTheDay.ts` | which root was shown on which local day | a display detail of this device, not progress |
| `wpme.welcomed.v1` | `state/welcome.ts` | that this browser has seen the Welcome page | same |

Progress and settings load defensively. If a stored document can't be read, it is copied to a
`….unreadable-<time>` key before anything new is saved, so a bug can't silently wipe a learner's
only copy. See [progress-and-time.md](progress-and-time.md).

Stores are module-level variables with a subscribe function, read in components through
`useSyncExternalStore`. There is no Redux or context provider. The app has two real stores, both
small, and every write goes through a named function (`completeSession`, `recordWordResult`,
`updateSettings` …), which is where the rules live and where tests call them.

## Routes

| Route | Screen | Notes |
|---|---|---|
| `/` | Home | Continue the book; marginal notes for review, map, Quick Play, today's minutes. A brand-new learner is sent to `/welcome` once. |
| `/welcome` | Welcome | What this is and how it works; also linked from Settings ("About Word Power"). |
| `/learn` | Learn | The book's table of contents: 47 sessions in 17 chapters. |
| `/learn/roots`, `/learn/roots/:id`, `/learn/roots/:id/study` | Roots | Index, a root's entry, a short study of its family. See [roots.md](roots.md). |
| `/session/:n` | SessionPlayer | Full screen, no navigation bar. Esc leaves; the place is saved after every step. |
| `/session/:n/results` | SessionResults | Mastery, skills, words to revisit, what next. |
| `/review` | Review | Practice shaped by the weakest skill and missed words. |
| `/play` | QuickPlay | Root Rush, Definition Duel, Build a Word, Mixed Drill. |
| `/map` | VocabMap | Root families of everything reached, as a chart or a list. |
| `/progress` | Progress | Today against the daily goal, the week, history, skill profile. |
| `/settings` | Settings | Preferences, download progress, keyboard shortcuts, About. |
| anything else | — | Redirects to `/`. |

`HashRouter` is used so the built app works from any static file host without server rewrites.

## Decisions and alternatives

- **No backend.** The app is for one person reading one book. Local storage keeps it free to host
  and private by default. The cost: progress lives on one device, and two open tabs can overwrite
  each other's saves. The download in Settings is the manual way out.
- **The engine is pure and seeded.** `planSession(session, seed)` always yields the same steps for
  the same seed, and the run saves only the seed and a step index. A half-finished session
  resumes exactly where it stopped without storing the questions. The alternative, saving the
  generated questions, would tie saved progress to the question format.
- **One runner for all practice.** Review, Quick Play and root study all use `Drill`. Timers,
  pausing, the finish callback and active-time tracking were added to it once, rather than three
  runners growing apart.
- **Parts are display only.** A long session is split into Parts for natural stopping points, but
  the split never changes the steps, so saved positions mean the same thing whatever the split.
- **No new abstractions for their own sake.** There is no generic "feature module", plugin
  registry or state library. Screens are allowed to be long when they are one screen's markup —
  `SessionPlayer.tsx` is the largest, and it is one screen with its parts as local components.

## Related documents

- [learning-engine.md](learning-engine.md): sessions, parts, questions, scoring, Review, Quick Play.
- [roots.md](roots.md): root availability, the Roots section, Root of the Day.
- [progress-and-time.md](progress-and-time.md): saved progress, active time, history.
- [content-pipeline.md](content-pipeline.md): transcribing and validating the book.
- [testing.md](testing.md): how all this is tested.
- [`design/DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md): the visual system.
