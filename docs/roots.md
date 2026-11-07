# Roots

The book's method is roots: learn *gamos* (marriage) and monogamy, bigamy and polygamy follow.
The app has three places where roots appear outside a session: the Word Map, the Roots section
under Learn, and Quick Play. All three must agree on one question: **which roots may this learner
see?**

## One rule, in one function: `availableRoots()`

`src/state/progress.ts` → `availableRoots(progress)` returns the reached roots in book order, each
with the family words the learner may see:

- A root is reached when its teaching session is finished, **or** when one of that session's own
  words has been met (so a session in progress counts).
- A root's visible family is `root.wordIds ∩ unlockedWordIds(progress)`. A family word from a
  later session is never named.
- Roots are told apart by id, never by spelling: the book has different roots spelled the same.

**Why one function?** Before it existed, the Map and a word's entry each worked out
availability their own way. They disagreed: a word's entry could name a root from the session
not yet begun. A regression test counts the cases where the old rule leaked: **138, across 29
points in the journey** (`roots.test.tsx`). Every screen now calls the same function: the Map,
the Roots index, a root's entry, root study, Home's "root families" count and Quick Play's root
list. Changing the rule means changing one function and its tests.

## The Roots section (`/learn/roots`)

Reached from Contents ("The roots you have reached"). It is deliberately not a top-level
navigation item; the learner's way into the book stays the Contents.

- **Index**: every reached root, in the order the book teaches them, with search (spelling or
  meaning: "hand" finds *dexter*, *sinister*, *cheir* …) and origin filters. Search and filter
  live in the URL, so coming back from a root keeps them.
- **Entry** (`/learn/roots/:id`): what the book says, the family so far as a tree, "Combines with"
  (other reached roots that share one of these words), and the learner's record for the family
  (words met, words marked for review). A root not yet reached redirects to the index without
  naming it.
- **Study** (`/learn/roots/:id/study`): a short run in the shared `Drill`. One root-meaning
  question, two "how the family hangs together" questions (which word is built on it, odd one
  out, complete the family), one question per word for up to five words, and one typed recall.

### Origin filters

All · Greek · Latin · French · Suffixes.

- An origin is used **as the book gives it**, never inferred. Old French counts as French.
- *Suffix* means the spelling starts with `-` (the book's own mark).
- A suffix with an origin appears under both (*-mancy* under Greek and Suffixes).
- Italian, Anglo-Saxon and roots with no origin appear under All only.

### Root of the Day

One reached root (not a prefix or suffix) with a word the learner has met.

- The pick is by the **local calendar date** (a hash of `2026-11-07`, say), not UTC.
- It is **remembered for the day** (`wpme.rootOfTheDay.v1`). Reaching more roots later that day
  changes the pool, but not the pick.
- If the remembered root is **no longer eligible**, as after a progress reset, a fresh pick is made
  from what is reached now.

*Alternative considered:* "the root most in need of review". It was rejected because it changes
as the learner answers, which defeats the point of a root *of the day*.

## Decisions

- **No root-level mastery is saved.** A study run ends on a level (Strong / Learning / Needs
  review) for that run only. What persists is what every other practice records: answers about
  words, so a missed word is marked for Review. A saved "root mastery" would be a second
  scoring model to keep consistent with session mastery. The book doesn't have one, and nothing
  would use it.
- **Root-meaning answers record nothing.** They carry no word, so they change no word records.
- **Reuse over new machinery.** Study and Root Rush are recipes over the existing generators
  (`rootQuestion`, `familyQuestion`, `oddOneOutQuestion`, `completeFamilyQuestion`,
  `meaningQuestion`, `reverseQuestion`) and the existing runner.

## Known limitations

- Root of the Day is stored per browser, like settings, so another device may show a different
  root that day.
- Root highlighting inside words (`highlightRoot`) matches the root's spelling, so variant
  spellings aren't highlighted (*altruist* is built on *alter*, written "altru").
- Some notes are the book's sentence as written and read oddly out of context ("An earlier title
  for this physician…").
