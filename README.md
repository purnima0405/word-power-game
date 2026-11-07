# Word Power Made Easy

A vocabulary-learning web application based on Norman Lewis's *Word Power Made Easy*. It turns
the book's sequential, root-based course into an interactive one: the same sessions in the same
order, with answers marked as you go and progress saved between visits.

![Home: the current session, your place in the book, and notes for review, the word map, Quick Play and today's minutes](docs/screenshots/home-desktop.png)

## What it does

The application organizes the book into its 47 sessions and tracks word-level progress as the
learner moves through them.

- **Work through the book in order.** Each session unlocks when the previous one is finished, and
  nothing from a later session appears early.
- **Learn words with their meanings and usage**: definitions, pronunciations, the book's
  explanations and its own example sentences.
- **Learn through roots and word families.** *gamos* (marriage) leads to monogamy, bigamy and
  polygamy; *misein* (to hate) to misogamy, misanthropy and misogyny.
- **Practise** with the book's exercises, typed recall and short drills.
- **Review** the words you missed, shaped by your weakest skill.
- **Track progress**: sessions finished, words met, active time against a daily goal, and a
  history of what you have done.

## Features

### Learning

A session follows the book's own flow:

1. The book's teaser preview and an estimate of the time it will take.
2. The ideas or root headings, then the words, each followed by a quick meaning check.
3. The book's exercises in their original order: pronunciation, matching, yes/no, true/false.
4. Practice: word building, completing the book's example sentences, typed meanings.
5. The book's recall test, where you type the word.
6. A ten-question challenge drawn from that session only.

Long sessions are divided into Parts at the book's headings, with a checkpoint between parts.
Your place is saved after every step, so closing the page and coming back resumes on the same
question. At the end, results show a mastery level (Strong, Learning or Needs review) built from
four skills (meaning, practice, recall and challenge), the words to revisit, and what to do
next. Sessions 18, 38 and 47 are the book's Comprehensive Tests and also report the book's own
verdict from its scoring scale.

### Roots

Reached from the book's contents (Learn → *The roots you have reached*):

- **Roots index**: every root you have reached, in the order the book teaches them.
- **Search** by spelling or meaning ("hand" finds *dexter*, *sinister* and *cheir*).
- **Origin filters**: All, Greek, Latin, French (including Old French) and Suffixes. Origins are
  shown as the book gives them; a root with no stated origin appears under All only.
- **Root of the Day**: one reached root with its family so far. It is chosen by your local date
  and stays the same for the whole day.
- **Root detail**: the book's note on the root, its word family as a tree (open any word for its
  entry), "Combines with" (other reached roots that share its words), and your record for the
  family.
- **Root study**: a short run over one family: the root's meaning, how the family fits
  together, its words, and one typed answer.
- **Word Map link**: each root opens on the Word Map, and the map links back to the root.

Only roots and words you have reached are ever shown.

### Quick Play

Short rounds drawn only from sessions you have finished:

| Mode | Round | Opens after |
|---|---|---|
| **Root Rush** | 8 roots in 60 seconds: name what each means | Session 3 |
| **Definition Duel** | 6 definitions: find the word; wrong options come from the same word families where possible | Session 1 |
| **Build a Word** | 5 words, built from the book's word parts or from the roots a word is made of | Session 3 |
| **Mixed Drill** | 10 mixed questions: meanings, roots, families, context and recall | Session 1 |

A mode opens once a full round can be built, and a closed mode shows how far away it is. Each
mode keeps a personal best. Root Rush's clock can be paused, pauses itself when you leave the
page, and can be turned off; an untimed round doesn't set a best.

### Review

A word you miss anywhere (in a session, Quick Play or a root study) is marked for review. Only
Review answers clear it: two right in a row. Review also looks at your skills across finished
sessions; if one is weak (below 65%), the round leans on it. Recall practice means typed
answers, meaning practice means recognition questions. Each word in the queue shows why it is
there, for example "Session 3 · missed twice". You can also practise one skill only. Review never
changes your place in the book.

There are no spaced-repetition intervals or due dates.

### My Progress

- **Daily goal**: 10, 15, 20 or 30 minutes of learning a day, shown as today's minutes and as a
  line on the week. It is a goal, not a streak.
- **Active learning time**: time spent answering in sessions, Review, Quick Play and root study.
  Gaps of more than 90 seconds between interactions, a hidden page and a paused round don't count.
- **Weekly activity**: minutes for each of the last seven days.
- **History**: finished parts, sessions, reviews and Quick Play rounds, newest first.
- **Skill profile**: your meaning, practice, recall and challenge scores across finished sessions.

### Word Map

An etymological chart of everything you have reached: each session's root families, with their
words hanging from them, and the words that don't belong to a family yet. You can switch between
chart and list, filter by session, and open any root or word to see its meaning, the other roots
it combines with, and a link to the root's page.

| Session step | Root detail | My Progress (phone) |
|---|---|---|
| ![A session step: a word family beside the part's roots](docs/screenshots/session-desktop.png) | ![The root gamos: its family tree and the roots it combines with](docs/screenshots/root-desktop.png) | ![My Progress at phone width: today's minutes and the week](docs/screenshots/progress-mobile.png) |

### Settings & Accessibility

- **Theme**: light, dark or match device.
- **Motion**: reduce, allow or follow the device setting.
- **Text size**: standard or large; large scales every page, including exercises.
- **Keyboard hints**: show or hide; the shortcuts work either way (1–4 to answer, Y/N, T/F,
  Enter to continue, Esc to leave a session).
- **Pronunciation**: show or hide the button that reads a word aloud with the device's voice.
- **Daily goal**.
- **Download progress** as a JSON file.

Preferences apply immediately and are saved on the device. The layout works from phone to
desktop widths, with a tab bar on small screens. Controls can be reached and used by keyboard,
right and wrong answers are marked with symbols and words as well as colour, and the timed mode
can be paused or turned off.

### Welcome

On a first visit, a Welcome page explains what the application is and how it works, then leads
into the book. It doesn't appear again once you have started, and is available any time from
*About Word Power* in Settings.

## How the application works

```text
React UI and routes            screens, shared components, navigation
        ↓
Learning & question engine     session plans, parts, question generators, scoring, Quick Play
        ↓
Progress state                 saved progress and preferences, in the browser
        ↓
Book content                   47 sessions as JSON, built from the transcribed book
```

- **UI** (`src/screens`, `src/components`): React 19 components, one screen per route, with
  React Router (hash routing) and Tailwind CSS 4. A single `QuestionView` renders every
  question type, and a shared `Drill` runner runs Review, Quick Play and root study.
- **Engine** (`src/engine`): plain TypeScript functions with no React and no storage. They turn
  a session into an ordered list of steps, generate questions, score answers and build Quick Play
  rounds. Generation is seeded, so a saved session can be rebuilt exactly from a seed and a step
  number.
- **State** (`src/state`): small stores over `localStorage`, read with React's
  `useSyncExternalStore`. Progress and preferences are stored under separate keys.
- **Content** (`src/content`, `data/`): the book is transcribed as YAML in `source/`, validated
  and converted to JSON by `scripts/` at build time, and read through a single read-only
  `Content` class. The UI and engine contain no vocabulary of their own.

The separation matters for two rules. Questions are generated only from the words a learner
has reached, so nothing from a later session can appear. And only a session can move a
learner's place in the book: Review, Quick Play and root study update word records alone.

There is no backend; the application is a static Vite build.

More detail: [docs/architecture.md](docs/architecture.md),
[docs/learning-engine.md](docs/learning-engine.md), [docs/roots.md](docs/roots.md).

## Content

The production build reports **47 sessions · 999 words · 338 roots · 295 exercises**. Sessions
1–47 cover the book's Chapters 3–17 (Chapters 1 and 2 are its introduction), including the three
Comprehensive Tests. Words carry the book's definitions, pronunciations, explanations, example
sentences and roots; roots carry their meaning, origin and the book's note.

The book's order is checked at build time: a session that refers to a word or root from a later
one fails validation. How content is written and validated:
[docs/content-pipeline.md](docs/content-pipeline.md).

## Progress & data

Progress is saved in the browser and kept between visits. It includes:

- sessions finished, with the best and latest results, and the place in a session under way;
- each word's record: seen, right and wrong answers, and whether it is marked for review;
- the activity history;
- active learning time per day (the last 60 days);
- Quick Play personal bests.

Preferences are saved separately. If saved progress can't be read, the original is kept aside
rather than overwritten. Progress stays on the device it was made on; Settings can download a copy.
See [docs/progress-and-time.md](docs/progress-and-time.md).

## Project structure

```text
src/
  components/   shared UI: question views, the Drill runner, layout, family tree, word entry
  config/       mastery weights and levels
  content/      the Content class and content types
  engine/       sessions, parts, questions, scoring, skills, roots, Quick Play
  screens/      one component per route
  state/        progress, settings, active time, Root of the Day, welcome
  test/         Vitest test suites
source/         the book, transcribed as one YAML file per session
scripts/        content validation and the YAML → JSON build
data/           generated JSON content
tests/browser/  end-to-end browser journey script and recorded results
design/         design system, explored directions and the reference prototype
docs/           architecture and design notes
```

## Running locally

Requires Node.js 22.12 or later.

```bash
npm install
npm run dev        # build the content, then start the Vite dev server
npm test           # run the test suite once
npm run test:watch # run the tests in watch mode
npm run build      # build the content, type-check and produce dist/
npm run preview    # serve the production build
npm run ingest     # validate source/ and regenerate data/
```

## Testing

- **435 automated tests** in 21 files (Vitest, Testing Library, jsdom), all passing. Most render
  real screens through the router with seeded progress. They cover invariants over all 47
  sessions, nothing from a later session appearing early, saved progress never being lost,
  active-time rules, Root of the Day across date changes, and every Quick Play mode.
- **TypeScript**: strict type-check (`tsc -p .`) passes.
- **Production build**: passes.
- **Browser checks** in headless Chromium:
  - every route at 390 px and 1440 px, in light, dark, reduced-motion and large-text settings, with no
    horizontal overflow and no console errors;
  - every Quick Play mode, a review and a root study played to the end;
  - an end-to-end bot that plays sessions through to results, including all three Comprehensive
    Tests.

Details: [docs/testing.md](docs/testing.md).

## Known limitations

- No separate word-detail pages; a word's entry opens in place.
- No per-session overview page or replay of a single part.
- No setting for part length.
- No in-app progress reset.
- No import of a downloaded progress file.
- No single overall mastery score; mastery is reported per session and per skill.
- No spaced-repetition intervals or due dates in Review.
- Progress is per browser and device, with no sync; two open tabs can overwrite each other's saves.
- Active time is not counted while browsing the Roots index or the Word Map.
- The book's ten "Brief Intermissions" (grammar quizzes outside the sessions) are not included.

## Copyright

`source/` and `data/` contain text transcribed from the book, so this repository is private.
Don't deploy it publicly unless you have the rights to distribute that text.
