# Word Power — Word Power Made Easy as an interactive game

The book stays the curriculum: same sessions, same order, same words, same exercises.
The app only changes the experience: **discover → interact → practice → recall → challenge → unlock**.

```bash
npm install
npm run dev      # ingests source/ → data/, then starts Vite
npm test         # Vitest
npm run build    # ingest + type-check + production build
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, React Router (hash routing), Vitest + Testing Library.
A browser regression that plays the whole book lives in `tests/browser/` (see `BASELINE.md`).
Progress lives in `localStorage` (`wpme.progress.v1`). There is no backend.

## How content works

```
source/                      ← you edit this (the book, transcribed)
  book.yaml                  all 17 chapters / 47 sessions (the outline)
  session-01/session.yaml    one file per imported session
  session-02/session.yaml
        │  npm run ingest  (scripts/ingest.ts → scripts/build-content.ts)
        ▼
data/                        ← generated, never hand-edit
  book.json  sessions.json  words.json  roots.json  exercises.json
        │
        ▼
src/                         ← UI and game engine; contains no vocabulary
```

Ingestion fails, instead of guessing, when:
- a session refers to a word or root from a **later** session,
- sessions are imported with a gap (Session 4 without Session 3),
- a word is never introduced in the session's `flow`,
- a word has no definition or no recall keywords.

### Authoring a session file

Every session lives in `source/session-NN/session.yaml`. `source/session-03/session.yaml` is the reference example.

```yaml
number: 4                 # must match the folder
chapter: 4                # must match book.yaml
title: Doctors            # short title
subtitle: "…"             # optional
intro: >-                 # optional, the book's own framing sentence(s)
teaser:                   # only on the first session of a chapter ("TEASER PREVIEW")
  prompt: What is the title of the medical specialist who…
  items: ["…", "…"]

words:                    # the session's "Can you pronounce the words?" lists, in order
  - word: internist       # as printed; verbs as "to alter"
    id: alternate-verb    # only when two words share a spelling or the id is taken
    pronunciation: in-TURN'-ist
    partOfSpeech: noun
    definition: …         # the book's wording: matching clue, recall clue, or explanation
    explanation: >-       # verbatim excerpt from the book (OCR fixed), may omit sentences
    idea: { title: …, text: … }   # first session of a chapter: the book's IDEAS entry
    roots: [ego, -ist]    # roots this word is built on (by value or id)
    parts: [ego, centric] # optional; only where the book itself breaks the word down
    examples: [ "…" ]     # verbatim sentences from the book that use the word
    keywords:             # app-authored, for checking typed answers (see below)
      - [hat*, dislik*]
      - [women, woman]

roots:
  - value: verto          # "bi-" = prefix, "-ist" = suffix
    meaning: to turn
    origin: Latin
    note: …               # the book's sentence introducing it
    words: [introvert]    # earlier sessions' words that belong to this family
    distractors: [against, before]   # optional wrong answers for the root quiz

flow:                     # the book's order, top to bottom
  - ideas: [a, b, c]                              # IDEAS: idea first, then the word
  - topic: "1. depends how you turn"              # a numbered ORIGINS heading
    roots: [verto, ambi-]
    words: [ambidextrous, …]
  - words: [x, y]                                 # words with no root
  - pronounce: [a, b, c]
    heading: Can you pronounce the words? (I)
  - exercise: work-1

exercises:                # every exercise in the session, transcribed
  - { id: work-1, type: match, title: "Can you work with the words? (I)",
      pairs: [[word, "clue"], …] }
  - { id: understand, type: yesno, title: "Do you understand the words?",
      items: [[word, "question?", yes], …] }
  - { id: tf, type: yesno, labels: [True, False], title: …, items: [[word, "statement", true], …] }
  - { id: so, type: yesno, labels: [Same, Opposite], title: …, items: [[word, "x — y", same], …] }
  - { id: recall, type: recall, title: "Can you recall the words?",
      items: [[word, "clue"], [[misogynous, misogynistic], "clue"]] }   # list = every answer the key accepts
  - { id: review-words, type: choice, title: "Chapter review · A. …",
      items: [{ question: "…", options: [a, b, c], answer: b }] }
  - { id: review-roots, type: roots, title: "Chapter review · B. …",
      items: [[root, meaning, example-word], …] }
  - { id: teasers, type: teaser, title: "Teaser questions…", items: [[term, "answer from Chapter 18"]] }
```

`word` references accept an id or the printed word. An exercise item may name a form the book
never lists for pronunciation; it is kept as plain text. A reference to a word from a **later**
session is always an error.

`keywords` drive typed-answer checking with no AI. Each inner list is one idea the answer must contain:
`hate` matches hates, hated and hating; `selfish*` is a prefix match; `own welfare` is a phrase.

Comprehensive tests (Sessions 18, 38, 47) use `kind: review` and `covers: [from, to]`, contain no
`words`, and may use `generate:` flow items (`meaning`, `root`, `family`, `odd-one-out`,
`complete-family`, `build`, `context`, `recall`, `challenge`, each with a `count`).

Validate while you work: `npm run ingest -- --check --partial --sessions 4-6`.
`npm run ingest -- --through 18` writes data for Sessions 1–18 only (useful while later chapters are in progress).
Then run `npm run ingest`. The session is unlocked when the previous one is complete.

## Design

The interface follows **Modern Classic** — a dictionary page come to life: paper, ink and one red
pen; Libre Caslon for meaning, IBM Plex for controls and labels; a night-reading theme for dark
mode. The full system (tokens, type scale, components, layout rules, states, accessibility) is in
[`design/DESIGN_SYSTEM.md`](design/DESIGN_SYSTEM.md); the three directions explored before it are in
`design/concepts/` (open `design/concepts/index.html`).

Long sessions are divided into **Parts** of about 4–20 minutes, named from the book's own headings,
with a checkpoint between parts ("A good place to set the book down"). Parts are display only — the
session's order and the saved position never change.

## Content status

All 47 sessions of the book are imported, in order (17 chapters; Chapters 1–2 are the book's
introduction and have no sessions). Sessions 18, 38 and 47 are the book's Comprehensive Tests,
played as **Comprehensive Reviews**. The ten "Brief Intermissions" (grammar and usage quizzes) sit
outside the numbered sessions and are not part of the journey.

Where the scanned answer keys are damaged, the correct answer was reconstructed from meaning;
every such place carries a YAML comment in `source/`. Search for `UNSUPPORTED` / `UNREADABLE`
to see the few book items that could not be represented.

The book occasionally lists a word again in a later session; the later entry is linked to the
first (`revisitOf`) and counted once. A book exercise that asks for a word the book only lists
later keeps the answer as plain text, so it never unlocks that word early.

## Mastery (`src/config/mastery.ts`)

All scoring rules live in one file:

```ts
export const MASTERY_WEIGHTS = { meaning: 0.2, practice: 0.15, recall: 0.25, challenge: 0.4 };
export const MASTERY_LEVELS = [ { id: 'mastered', min: 80, label: 'Strong' },
                                { id: 'learning', min: 65, label: 'Learning' },
                                { id: 'review',   min: 0,  label: 'Needs review' } ];
export const WEAK_SKILL_BELOW = 0.65;
```

Change a number there and every screen follows. Comprehensive reviews report *overall retention*
(share of questions answered correctly), per-category scores, and the book's own verdict from its
scoring scale (out of 120).

## Review

Review looks at **skills** as well as words. Each completed session records how the learner did on
meaning checks, practice, recall and the challenge. If one skill is below `WEAK_SKILL_BELOW`
(e.g. recall at 45% while meaning is at 95%), Review focuses on that skill: recall practice means
typed answers, meaning practice means recognition questions, and so on — using missed words first,
then words from the sessions where that skill was weak. Two correct Review answers in a row clear a
weak word. Review never changes the learner's place in the book.

## The session engine (`src/engine/steps.ts`)

For every session it walks the book's `flow` in order:

1. **Intro** — what's coming, estimated time, and the book's teaser preview.
2. **Discovery** — `ideas` sections show the idea first, then reveal the word; `topic` sections show the book's heading, quiz each root, open the interactive word family (when it has 3+ members), then each word. Every word is followed by an immediate meaning check.
3. **The book's exercises**, in the book's order (pronunciation, matching, yes/no).
4. **App practice** — word builder (only from `parts`), context questions (only from the book's examples), then typed recall of every word's meaning.
5. **The book's recall test** — type the word, spelled correctly.
6. **Session challenge** — 10 mixed questions from this session only.
7. **Results** — mastery, accuracies, and words to review. The next session unlocks.

Question generation is seeded per play, so a half-finished session resumes exactly where you left it.

## Copyright

`source/` and `data/` contain text transcribed from the book. Keep this repository private and don't deploy it publicly
unless you have the rights to distribute that text. Everything outside those two folders is free of book content.
