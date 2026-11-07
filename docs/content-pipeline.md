# Content pipeline

**Problem.** The app has to teach exactly what the book teaches, in the book's order, without the UI
code knowing anything about vocabulary. Book text is typed in by hand, so mistakes have to be caught
before they reach a learner — above all, a word or root leaking in before the session that
introduces it.

**Approach.** The book is transcribed into YAML, one file per session. A build step (`scripts/`)
validates it and writes plain JSON into `data/`. The app imports that JSON through one read-only
class, `Content` (`src/content/index.ts`). Nothing in `src/` contains vocabulary.

**Why YAML → JSON at build time, rather than parsing YAML in the browser or using a database?**
Validation runs once, at build time, and fails loudly; the browser gets static JSON it can trust.
There is no server to run, and the transform (`scripts/build-content.ts`) is a pure function with
unit tests (`src/test/content.test.ts`). The trade-off is that content changes need a rebuild —
fine for a book that doesn't change.

## The pipeline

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

## Authoring a session file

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


## Content status (what is imported)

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

