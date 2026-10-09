# Browser regression baseline

Recorded 2026-10-09 against `main` at `a0b4d39` (before any redesign).

`tests/browser/journey.mjs` played every session in order in a headless Chromium at phone size
(390×844), answering like a careless learner (always the first option, typing filler for recall,
brute-forcing matching boards). Each session had to be unlocked by completing the previous one.

| Result | |
|---|---|
| Sessions completed in order | **47 / 47** |
| Comprehensive Tests (Sessions 18, 38, 47) | all completed, results screens rendered |
| Progress after a full page reload | 47 / 47 sessions still recorded complete |
| Page errors / console errors | none (after the True/False label fix, `d458d71`) |
| Forced clicks (headless "element not stable" fallbacks) | 8 — a headless timing quirk; replays pass without them |

The run was done in segments (1–5, 6–15, 16, 17–28, 29–47) because long sessions take a while; a
segment resumed with `--precomplete N`, which seeds Sessions 1..N as complete exactly as the app
records them.

Per-session screen counts seen by the bot (useful to spot regressions): the IDEAS sessions show
66–99 screens; the longest sessions are 29, 31 and 41 (~360–375 screens).

## Re-running

```bash
npm i --no-save playwright-core          # once; not an app dependency
npm run dev -- --port 5199               # in another terminal
node tests/browser/journey.mjs /tmp/journey 1-47 --shots
```

For a quicker check of one area: `node tests/browser/journey.mjs /tmp/j 1-3`.
Set `APP_URL` to point at another dev server (e.g. the design worktree on port 5200).
A failing session writes `error-s<N>-<step>.png` / `stuck-s<N>.png` into the output folder.

## Redesign run (design/exploration)

Recorded 2026-10-10 against `design/exploration` at `94dcaae` (Modern Classic redesign, every screen).

| Result | |
|---|---|
| Sessions completed in order (one unbroken run, 1→47) | **47 / 47** |
| Comprehensive Reviews (18, 38, 47) | all completed |
| End-of-part checkpoints passed | 229 (display only; one per part boundary) |
| Progress after a full page reload | 47 / 47 sessions still recorded complete |
| Page errors / console errors | none |
| Forced clicks | 0 |

The bot now finds controls by accessible role and name (matching lists "Words"/"Meanings",
groups "Your answer"/"Word parts", the checkpoint's "Read on"), with the original selectors kept
as fallbacks, so it runs against both `main` and the redesign.
