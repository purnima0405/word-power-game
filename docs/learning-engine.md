# The learning engine

Everything in `src/engine/` is a plain function over content and, where needed, a seeded random
number generator (`rng.ts`). Screens call it; it never calls back into React or storage.

## Sessions: the book's order, plus practice (`steps.ts`)

**Problem.** The book teaches in a fixed order: a teaser, then ideas or root headings and the words
under them, then its own exercises. An app needs that order to stay intact, while adding practice
the book can't do on paper (immediate checks, typed recall, a final challenge).

**How it works.** `planSession(session, seed)` walks the session's `flow` (the book's order, from
the YAML) and produces a flat list of steps:

1. **Intro**: what's coming, estimated time, the book's teaser preview.
2. **Discovery**: `ideas` sections show the idea, then reveal the word. `topic` sections show the
   book's heading, quiz each root, open the word family when it has three or more members, then
   each word. Every word is followed by an immediate meaning check.
3. **The book's exercises**, in the book's order: pronunciation, matching, yes/no, recall.
4. **App practice**: word builder (only for the 37 words the book splits into parts), context
   questions (only from the book's own example sentences), typed recall of meanings.
5. **The book's recall test**: type the word, spelled correctly.
6. **Session challenge**: ten mixed questions from this session only.

Comprehensive Tests (Sessions 18, 38, 47) introduce nothing new: they run the book's test, then
generated questions over the sessions they cover.

**Why a flat list of steps with a seed?** The saved run is just `{ seed, stepIndex, answers }`.
Re-planning with the same seed gives the same questions, so a learner who closes the tab resumes
on the same question. The alternative, storing the generated questions, would make saved
progress depend on the question format and grow with every session.

## Parts: stopping points that move nothing (`parts.ts`)

Long sessions (some run to 75 minutes) are cut into Parts of roughly 4–20 minutes at the book's
own boundaries: numbered ORIGINS headings, the start of the exercises, the recall block, the
challenge. A checkpoint between parts ("A good place to set the book down") shows how that part
went, using `partFigures`.

Parts are **display only**. They are computed from the plan and never stored, and they never add,
remove or reorder steps, so the saved `stepIndex` means the same thing however the split falls.
Finishing a part adds an entry to the learning history.

## Questions (`questions.ts`)

Seven kinds: `choice`, `yesno`, `match`, `build`, `type-meaning`, `type-word`, `reveal`. One
component, `QuestionView`, renders all of them and handles keys (1–4, Y/N, T/F, Enter).

Every generator takes the **pool** of words it may use, and the caller decides which sessions
that pool may contain. That is how no question ever names a word or root from a session the
learner hasn't reached: distractors come from the pool, root meanings from reached roots plus each
root's own authored distractors.

Typed answers are checked without AI. Each word has `keywords` in the YAML (`[hat*, dislik*]`);
`matching.ts` stems and compares them, and allows near-miss spellings in the word-recall test with
one retry.

## Scoring and mastery (`scoring.ts`, `skills.ts`, `config/mastery.ts`)

A finished session gets a mastery percentage, a weighted mean of four skills:

| Skill | Weight | From |
|---|---|---|
| Meaning | 0.20 | recognition checks during discovery |
| Practice | 0.15 | builder, context, the book's exercises |
| Recall | 0.25 | typed answers |
| Challenge | 0.40 | the final ten questions |

Levels: **Strong** ≥ 80, **Learning** ≥ 65, otherwise **Needs review**. All of these numbers live
in `config/mastery.ts` and nowhere else.

The challenge weighs most because mastery should mean "I can show this on my own", not "I
recognised the right option".

## Review (`screens/Review.tsx`)

**Scheduling is deliberately simple and unchanged.** A word missed anywhere is marked *weak*.
Only Review answers can clear it: two right in a row. Review also looks at **skills**: if one
skill across finished sessions is below 65% (with at least four answers), Review leans on that
skill. Recall practice means typed answers, meaning practice means recognition, and so on. It
uses missed words first, then words from the sessions where that skill was weak.

Every word in the queue shows why it is there ("Session 3 · missed twice · one more right answer
clears it"), and the reasons are read only from stored counts.

*Alternative considered:* spaced repetition with due dates (Leitner boxes or SM-2). It would need
new per-word fields (`dueAt`, interval), a migration, and a way to explain due dates that the book
doesn't have. It was left out on purpose; the "two in a row" rule is easy to explain and to test,
and nothing else in the app depends on it, so a scheduler could replace it later.

## Quick Play (`quickPlay.ts`)

Short rounds outside the book's order, drawn only from **finished** sessions:

| Mode | Round | Built from | Opens after |
|---|---|---|---|
| Root Rush | 8 roots in 60 s | `rootQuestion`, suffixes left out | Session 3 |
| Definition Duel | 6 words | `reverseQuestion`, wrong answers from words sharing a root where three exist | Session 1 |
| Build a Word | 5 words | the book's part breakdowns (`buildQuestion`), then `rootBuildQuestion`: the word's roots in order, one blank | Session 3 |
| Mixed Drill | 10 questions | `buildChallenge`, the same mix as a session challenge | Session 1 |

Decisions:

- **A mode opens only when a full round can be built**, and rounds are always the same length, so
  a personal best compares like with like. A closed mode says how much it needs and how much the
  learner has.
- **Build a Word has two sources** because the book splits only 37 words into parts. That's too few
  for a game, especially early in the book. The root-based version uses data every word already has
  (`word.roots`), shows real root spellings (*polys + ___ + -ous*), and never blanks a suffix.
- **Root Rush's clock is adjustable** (WCAG 2.2.1): it can be paused (the question is hidden while
  paused), it pauses itself when the page is hidden, and the round can be played untimed. An
  untimed round doesn't set a best.
- **Answers count**, as they do anywhere: a word missed in Quick Play is marked for Review. Root
  questions carry no word, so Root Rush changes no word records. Quick Play never changes sessions or
  runs.
- Bests (`progress.bests`) only ever go up.

## Root study (`roots.ts`)

See [roots.md](roots.md). It reuses the same generators and the same `Drill` runner.
