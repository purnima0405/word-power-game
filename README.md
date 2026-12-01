# Word Power

An interactive vocabulary course based on Norman Lewis's *Word Power Made Easy*.

The book teaches around a thousand words through their Greek and Latin roots, one session at a
time. Word Power keeps the book's sessions and order but makes it interactive: answers are checked
as you go, missed words come back for review, and progress is saved between visits.

**Live:** [wpme.vercel.app](https://wpme.vercel.app)

![Home screen](docs/screenshots/home-desktop.png)

## Features

**The course.** All 47 sessions of the book (Chapters 3–17), unlocked in order. A session walks
through the ideas, the words and their roots, then the book's own exercises, a recall test and a
short challenge. Long sessions are split into parts, and you can leave at any point and pick up on
the same question.

**Roots.** Every root you have reached, with its meaning, origin and word family. Search by
spelling or meaning, filter by Greek, Latin or French, and study one family at a time. There is
also a Root of the Day.

**Word Map.** A chart of the roots and words you have learned so far, session by session.

**Review.** Words you get wrong anywhere end up in a review queue until you answer them right
twice in a row. Review leans on whichever skill is weakest: meaning, practice or recall.

**Quick Play.** Short rounds using words from finished sessions:

- Root Rush: 8 roots in 60 seconds (the timer can be paused or turned off)
- Definition Duel: pick the word for a definition
- Build a Word: fill in the missing part of a word
- Mixed Drill: a bit of everything

**Progress.** A daily goal in minutes, the last seven days of activity, a history of finished
sessions and rounds, and a skill profile.

**Settings.** Light and dark themes, larger text, reduced motion, keyboard shortcuts, read-aloud
pronunciation, and a download of your progress.

Nothing from a later session shows up early, anywhere in the app.

| Session | Root page | Progress (mobile) |
|---|---|---|
| ![Session](docs/screenshots/session-desktop.png) | ![Root page](docs/screenshots/root-desktop.png) | ![Progress](docs/screenshots/progress-mobile.png) |

## Tech stack

- React 19, TypeScript, Vite
- Tailwind CSS 4
- React Router
- Vitest and Testing Library
- Deployed on Vercel as a static site; no backend

## How it works

The book is transcribed into YAML files (one per session) in `source/`. A build script validates
them and converts them to JSON in `data/`. Validation fails if a session uses a word or root that
the book hasn't introduced yet.

The app has three layers:

- **Content** (`src/content`): reads the JSON. The rest of the app has no vocabulary of its own.
- **Engine** (`src/engine`): plain TypeScript that plans sessions, generates questions and scores
  answers. Question generation is seeded, so a session in progress can be rebuilt exactly after
  a reload.
- **UI and state** (`src/screens`, `src/components`, `src/state`): React screens, with progress
  and settings stored in `localStorage`.

More detail in [docs/](docs/): [architecture](docs/architecture.md),
[learning engine](docs/learning-engine.md), [roots](docs/roots.md),
[progress and time](docs/progress-and-time.md), [content pipeline](docs/content-pipeline.md),
[testing](docs/testing.md).

## Running locally

Requires Node.js 22.12+.

```bash
npm install
npm run dev       # start the dev server
npm test          # run the tests
npm run build     # production build in dist/
```

`npm run ingest` rebuilds `data/` after editing anything in `source/`.

## Project structure

```text
src/
  components/   shared UI
  content/      content loading and types
  engine/       sessions, questions, scoring, roots, Quick Play
  screens/      one component per page
  state/        progress, settings, activity time
  test/         tests
source/         the book, one YAML file per session
scripts/        validation and YAML → JSON build
data/           generated content
design/         design system and early prototypes
docs/           technical notes
tests/browser/  end-to-end browser script
```

## Testing

435 tests across 21 files, mostly rendering real screens with saved progress and checking what a
learner would see. They cover all 47 sessions, the rule that nothing appears before it's taught,
saved progress, and every Quick Play mode. An end-to-end script in `tests/browser/` plays every
session through in a headless browser.

## Not done yet

- Importing a downloaded progress file
- Syncing progress between devices (it lives in the browser)
- Spaced-repetition scheduling in Review
- The book's "Brief Intermission" grammar quizzes

## Credits

Content is from *Word Power Made Easy* by Norman Lewis. The book's text belongs to its copyright
holders.
