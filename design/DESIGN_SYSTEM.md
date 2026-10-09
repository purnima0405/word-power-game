# Word Power — Design System (Modern Classic)

A dictionary page come to life: sophisticated, literary and editorial, with the progression of a
premium learning game. Identity comes from typography and the conventions of dictionaries and
word origins, not from illustration, badges or points.

**Principles**
1. *The book is the brand.* Words appear as dictionary entries; roots as etymologies in brackets.
2. *One red pen.* The accent (rubric red) marks the single most important thing on a screen: the
   next action, the current place, a correction.
3. *Progress you can feel, not count.* Parts, ribbons, folios and closing moments, never XP, streaks or badges.
4. *Reading comfort first.* Generous measure, serif for meaning, sans for controls.
5. *Quiet until it matters.* Rules instead of shadows; motion only on state change.

---

## 1. Tokens

Implemented in `src/index.css` (`@theme`). Names are kept from the previous system so existing
screens inherit the new look; new tokens are added, none removed.

### Colour

| Token | Light | Night | Use |
|---|---|---|---|
| `paper` | `#F3EDE2` | `#17140F` | page background |
| `paper-2` | `#EBE3D4` | `#201C16` | sunk areas, inactive segments |
| `card` (leaf) | `#FBF8F2` | `#1F1B15` | entries, panels |
| `ink` | `#1D1A16` | `#EDE6D8` | text, primary rules, secondary buttons |
| `ink-soft` | `#4A443B` | `#C9BFAE` | secondary text |
| `muted` | `#6B6255` | `#A39885` | labels, metadata (≥4.5:1 on paper) |
| `line` (rule) | `#D3C8B5` | `#3A332A` | hairlines |
| `line-strong` | `#B9AB93` | `#544A3D` | input borders, unfilled segments |
| `accent` (rubric) | `#9B2C24` | `#E0756A` | the one primary action, "you are here", corrections |
| `accent-strong` | `#7E211B` | `#EB8F86` | pressed/hover |
| `accent-soft` | `#F1DDD6` | `#3A1F1B` | highlight wash |
| `good` | `#2F6B3F` | `#8FC79A` | correct (always with ✓) |
| `good-soft` | `#E3ECDC` | `#1D2A1F` | correct wash |
| `bad` | `#9B2C24` | `#E0756A` | incorrect = the red pen (always with ✕ or strikethrough) |

Contrast (light): ink/paper 14.9, ink-soft/paper 8.3, muted/paper 5.1, rubric/paper 6.5,
paper-on-rubric button 6.5, good/paper 5.5. Night: ink 14.8, muted 6.5, rubric 6.1, good 9.5. Colour is never the only signal.

### Typography

| Role | Family | Use |
|---|---|---|
| `display` | Libre Caslon Display 400 | session titles, headwords |
| `serif` | Libre Caslon Text 400/700/italic | definitions, explanations, prose, options |
| `sans` | IBM Plex Sans 400/500/600 | buttons, navigation, form controls |
| `mono` | IBM Plex Mono 400/500 | respellings, labels, folios, keys, numbers |

| Step | Size / line | Family | Example |
|---|---|---|---|
| display-xl | 96 / 0.95 (64 mobile) | display | "Session 3" on Home |
| display-l | 72 / 1 (52 mobile) | display | headword in a question |
| display-m | 48 / 1.05 (40 mobile) | display | screen titles |
| display-s | 32 / 1.15 | display | section titles, results |
| reading-l | 20 / 1.6 | serif | definitions, idea passages |
| reading | 17 / 1.6 | serif | options, explanations |
| ui | 15 / 1.4 | sans 500–600 | buttons, nav |
| ui-s | 13 / 1.45 | sans | helper text |
| label | 11 / 1.2, +0.08em, caps | mono 500 | running heads, eyebrows |

Measure: reading text 60–72ch. Respellings always mono; parts of speech always italic serif.

### Spacing, shape, elevation, motion
- 4px base scale: 4, 8, 12, 16, 24, 32, 48, 64, 96. Mobile gutter 16px (20px ≥ 390px).
- Radius: 2px for buttons, inputs and options; 3px for panels. No pill shapes except tiny tags.
- No drop shadows. Hierarchy comes from rules: hairline (1px `line`), heavy (1px `ink`), double
  (3px double `ink`) for major breaks.
- Motion: 160ms ease-out for state; 380ms "rise" for new content; a 600ms ink-draw on progress
  segments. All motion collapses under `prefers-reduced-motion`.
- Icons: 1.25–1.5px line icons, 20px grid, plus typographic marks: § (sessions) ¶ (map)
  † (review) ✓ ✕ → ↵.

---

## 2. Components

| Component | Spec |
|---|---|
| **Primary button** | Rubric fill, paper text, 2px radius, 52px tall (60px for the Home hero), sans 600 15–17px, "→" glyph. **One per screen.** |
| **Secondary button** | Ink fill, paper text. Used for in-session *Next / Continue*. |
| **Outline button** | 1px ink border, transparent. *Stop · progress saved*, *Review*. |
| **Quiet link** | Rubric sans 600 with →. Marginalia actions. |
| **Running head** | Top of every session screen: ✕ · "SESSION 3 OF 47" (label) · title (italic serif) — part name right-aligned — 1px ink rule. |
| **Part progress** | One segment per Part; done = ink, current = rubric fill to the exact step, ahead = `line-strong`. 3px tall. |
| **Folio strip** | 47 small cells = the whole book. Done ink, current rubric, reviews outlined. |
| **Entry** | Headword (display) · respelling (mono) · part of speech (italic) · definition (reading-l) · [etymology] (serif, root names in rubric bold). |
| **Option list** | Ruled rows, not boxes: key (mono 1–4) + serif text, 56px min height. States: hover wash, correct (good + ✓), wrong (rubric + strikethrough), dim. |
| **Margin note** | Feedback: 2px left rule (good or rubric), italic serif note, then the entry in brief. |
| **Ribbon** | Rubric bookmark glyph marking "you are here" (Home, checkpoints). |
| **Marginalia** | Home secondary actions: mark + label (mono caps), one serif line, quiet link. Separated by hairlines. |
| **Tab bar (mobile)** | Paper with 1px ink top rule; labels in sans 11px; active = ink + 2px rubric underline. |

---

## 3. Layout rules

| Breakpoint | Home | Session |
|---|---|---|
| < 640 (phone) | single column; Continue block first, marginalia as a 2×2 ruled grid; bottom tab bar | single column; running head sticky; options full width; Next pinned in reach |
| 640–1023 | single column, larger type | single column, max 680px measure |
| ≥ 1024 (desktop) | 12-col grid, max 1200: **Continue 7 cols · marginalia 4 cols** (1 col gutter); top nav in the running head | **dictionary page**: question 7 cols · margin 4 cols (root family, part contents, keys; revealed after answering) |

Content never exceeds 1200px; reading text never exceeds 72ch.

---

## 4. Screens

### Home — Continue is the strongest element
- Chapter label → ribbon + "Session N" (display-xl) → session title (italic) → Part progress with
  "Part 2 of 5 · ~14 min left" → **Continue Session N** (the only rubric button) → "You stopped at
  *polygamy* · Word 18 of 42".
- Margin (desktop) / grid below (mobile): Your place in the book (folio strip, "2 of 47"),
  † Review (words + skill focus), § Quick Play, ¶ Word Map.
- States: **first visit** (Session 1, "Begin" instead of Continue, short note on how sessions work);
  **between sessions** (next session, "Begin Session N"); **content not imported** (calm note);
  **book finished** (closing colophon with the three comprehensive-test results).

### Learning session — reading comfort and clear feedback
- Running head + Part progress. Big headword, respelling, part of speech. Ruled option rows.
- Keys 1–4 answer, ↵ continues, Esc leaves (desktop hints shown in the margin).
- Feedback as a margin note under the options: ✓ *Right.* / ✕ *Not quite.* + the entry in brief.
  The correct option turns green with ✓; a wrong pick is struck through in red.
- Desktop margin: this Part's roots and the current word's family, revealed after answering.

### Word map — relationships, not lists
An **etymological chart**, grouped by the session that teaches each root. Each root is set like a
headword (display type, meaning in rubric italic); its words hang from a single ink rule down the
side, every word branching off it as an equal (a genealogy rail — chosen over a multi-row tree,
which wrongly suggests generations). The root's letters are set in rubric inside each word.

- A word built on **two real roots** (e.g. *egocentric* = ego + centrum, *alter ego*) carries a
  small rubric ● and appears in both families. Prefixes and suffixes (bi-, -ist) don't count.
- Words from an earlier session are grey with a session tag (S1).
- Members still ahead appear only as "+ N more ahead" on a dashed branch — never named.
- A session's roots appear only once the learner has met that session's own words; until then,
  earlier words are listed under their own session.
- Selecting a root or word opens its entry: in the margin on desktop, inline (scrolled into view)
  on phones. Everything is a real button, so the chart is keyboard and screen-reader accessible.

---

## 5. Milestones and natural breakpoints (display only)

**Parts.** Each session's existing step list is divided into Parts for display. Boundaries are
taken from the book: each numbered ORIGINS heading (topic), the start of "Using the words"
(pronunciation and book exercises), the app's practice and recall block, and the challenge.
Parts shorter than ~12 screens merge with a neighbour; parts longer than ~90 split at a word
boundary. Each part gets a name (the book heading where there is one) and a time estimate.

**Guarantees:** no change to session order, step indices or the saved `stepIndex`. Parts are
computed from the plan that already exists (`src/engine/parts.ts`, tested on all 47 sessions). A
*checkpoint* is shown **between** two existing steps (as a screen state, not a step), so resuming
after a checkpoint lands exactly where it would today. Implemented in `SessionPlayer.tsx`.

**Milestone moments (no badges):**
- *End of a Part:* "A good place to set the book down." Ribbon, what you covered, next Part and
  its estimate; **Read on** / **Stop · progress saved**.
- *End of a session:* "Finis." Mastery bar + plain label, words worth another look, words added
  to the map.
- *End of a chapter:* a short colophon line naming the chapter's roots.
- *Comprehensive reviews:* the book's own verdict, quoted.

---

## 6. States

| State | Treatment |
|---|---|
| Loading | No spinners for local data. Fonts use `display=swap` with matched fallbacks (Georgia / system sans) so the layout does not jump. |
| Empty | One serif sentence and one action, e.g. Review: "Nothing to review. Words you miss land here." Map: "Begin Session 1 and your first words will appear here." |
| Success | Margin note ✓ in green, entry in brief; the session closes with "Finis." |
| Error | Wrong answer: red-pen note, never a red screen. App errors (storage unavailable): a ruled notice at the top: "Progress can't be saved in this browser window." |
| Locked / unavailable | Lock glyph + serif sentence explaining why ("Complete Session 3 to unlock it."). |

---

## 7. Accessibility
- All text pairs ≥ 4.5:1; large display type ≥ 3:1. Correct/incorrect always carry ✓/✕ and text.
- Focus: 2px rubric outline, 2px offset, on every interactive element.
- Option rows are buttons with full-row hit areas ≥ 56px; keyboard 1–4 / ↵ / Esc.
- Respect `prefers-reduced-motion` and `prefers-color-scheme` (night reading).
- Headwords carry `lang="en"` and the speaker button reads the word aloud.
- The word map has a list alternative (root → words) for screen readers.
