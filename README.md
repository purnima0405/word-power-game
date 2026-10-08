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

### Adding the next session

Create `source/session-03/session.yaml` (copy Session 2 as a template):

| Key | What it holds |
|---|---|
| `words` | `word`, `pronunciation`, `partOfSpeech`, `definition`, `explanation`, `examples`, `roots`, optional `parts` (only where the book breaks a word down), `idea` (for sessions that teach through ideas, like Session 1), `keywords` |
| `roots` | `value`, `meaning`, `origin`, `note`, `words` (may include earlier sessions' words), `distractors` (wrong answers for the root quiz) |
| `flow` | **the book's order**: `ideas: [...]`, `root: x` + `words: [...]`, `pronounce: [...]`, `exercise: id` |
| `exercises` | the book's own exercises: `match` (word + clue), `yesno` (word, question, yes/no), `recall` (word, clue) |

`keywords` drive typed-answer checking with no AI. Each inner list is one idea the answer must contain:
`hate` matches hates, hated and hating; `selfish*` is a prefix match; `own welfare` is a phrase.

Then run `npm run ingest`. The session is unlocked when the previous one is complete.

## The session engine (`src/engine/steps.ts`)

For every session it walks the book's `flow` in order:

1. **Intro** — what's coming, estimated time, and the book's teaser preview.
2. **Discovery** — `ideas` sections show the idea first, then reveal the word; `root` sections run a root quiz, then the interactive word family, then each word. Every word is followed by an immediate meaning check.
3. **The book's exercises**, in the book's order (pronunciation, matching, yes/no).
4. **App practice** — word builder (only from `parts`), context questions (only from the book's examples), then typed recall of every word's meaning.
5. **The book's recall test** — type the word, spelled correctly.
6. **Session challenge** — 10 mixed questions from this session only.
7. **Results** — mastery, accuracies, and words to review. The next session unlocks.

Question generation is seeded per play, so a half-finished session resumes exactly where you left it.

## Copyright

`source/` and `data/` contain text transcribed from the book. Keep this repository private and don't deploy it publicly
unless you have the rights to distribute that text. Everything outside those two folders is free of book content.
