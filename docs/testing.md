# Testing

```bash
npm test          # Vitest, jsdom: 435 tests in 21 files
npx tsc -p .      # strict TypeScript, no unused locals or parameters
npm run build     # ingest + type-check + production build
```

## What is tested, and how

The aim is to test **behaviour a learner would notice, or a rule the book imposes**, not
implementation details. Most tests render real screens through the real router
(`MemoryRouter` + `AppRoutes`) with seeded progress, and assert on what is on screen: roles,
names, text.

| Area | Files | Kind |
|---|---|---|
| Book data | `book.test.ts` (51), `content.test.ts` (7) | Invariants over all 47 sessions: order, nothing referenced before it is introduced, every word has a definition and recall keywords; the YAML→JSON transform. |
| Session engine | `engine.test.ts` (14), `parts.test.ts` (53), `matching.test.ts` (18), `mastery.test.ts` (7) | Unit tests of pure functions. `parts.test.ts` checks that all 47 sessions split cleanly and that parts never move a step. |
| Saved progress | `progress.test.ts` (9), `tracking.test.tsx` (19) | Unreadable progress is backed up, never overwritten; old documents load unchanged; history and day caps; bests only go up; active time across idle gaps, pauses, hidden pages and midnight. |
| Sessions | `completion.test.tsx` (7), `screens.test.tsx` (29), `app.test.tsx` (7) | Finishing a session leaves no stray run; a finished part shows the checkpoint and is logged; results, Review, Home. |
| Roots | `roots.test.tsx` (54), `rootIndex.test.tsx` (24), `rootEntry.test.tsx` (15), `rootStudy.test.tsx` (9), `highlightRoot.test.tsx` (4) | No future content anywhere; filters; Root of the Day across a date change and a reset; study leaves the place in the book alone. |
| Quick Play | `quickPlay.test.tsx` (11) | When each mode opens; round lengths; nothing beyond finished sessions; Duel's family distractors; Build a Word's two sources; history, bests, untimed play. |
| Preferences and access | `settings.test.ts` (21), `appearance.test.ts` (38), `preferences.test.tsx` (13), `keyboard.test.tsx` (25) | Settings parsing, saving and fallback; the pre-paint script in `index.html` agrees with the app for every stored value; keyboard answers never fire while typing. |

### Regression tests

Some tests exist because of a specific bug, and say so:

- `roots.test.tsx`: a word's entry on the Word Map used to name roots from the session not yet
  begun. The test counts the cases (138, across 29 points in the journey) under the old rule, and
  checks none survive.
- `completion.test.tsx`: finishing a session used to leave a fresh, empty run behind.
- `quickPlay.test.tsx`: "Back to Quick Play" pointed at the page already open and did nothing. Found
  in the browser check below; the fix remounts Review and Quick Play on each navigation.

### Mutation checks

For the rules that matter most, the test suite was checked by breaking the code on purpose and
confirming a test fails, then restoring it. Each of these was caught:

| Broken on purpose | Caught by |
|---|---|
| idle gaps credited as active time | `tracking.test.tsx` |
| interactions counted while paused or hidden | `tracking.test.tsx` |
| a Quick Play best allowed to go down | `tracking.test.tsx` |
| history, or the 60 days of time, left uncapped | `tracking.test.tsx` |
| Definition Duel ignoring word families | `quickPlay.test.tsx` |
| suffixes allowed into Root Rush | `quickPlay.test.tsx` |
| an untimed Root Rush setting a best | `quickPlay.test.tsx` |
| Root of the Day ignoring the remembered pick | `rootIndex.test.tsx` |
| Old French left out of French | `rootIndex.test.tsx` |
| Welcome shown to a learner with progress | `tracking.test.tsx` |

Two of these first survived (the pause and untimed cases); the tests were strengthened until they
failed.

## Browser checks

jsdom doesn't do layout, so layout and real interaction are checked in headless Chromium with
`playwright-core`. It is installed on the fly (`npm i --no-save playwright-core`), not as an app
dependency.

- **`tests/browser/journey.mjs`** plays sessions end to end like a careless learner (always the
  first option, filler for typed answers). It proves every screen of every session can be got
  through. Baselines are in `tests/browser/BASELINE.md`.
- **Route sweep** (a throwaway script run for the final integration, not kept in the repo): every route, at 390×844
  and 1440×900, in light, dark, reduced motion and large text. For each page it checks for no
  horizontal overflow, a heading present, no unexpected redirect, and no console errors, and that
  saved progress is unchanged after browsing. It then plays each Quick Play mode, a Review and a
  root study to the end, and checks history, bests and that no session or run changed. A
  shorter pass checks the header and page width at 640, 1024, 1200 and 1260 px, which is how a
  sideways scroll between 1024 and 1260 px (wide pages dropping their margins) was found and fixed.

## Not covered

- No visual-regression snapshots: screenshots are reviewed by eye.
- No automated colour-contrast checks in either theme.
- No cross-browser runs beyond Chromium.
- No coverage percentage is measured.
