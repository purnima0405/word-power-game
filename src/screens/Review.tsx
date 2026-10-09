import { useState } from 'react';
import { content, headword } from '../content';
import { Drill } from '../components/Drill';
import { Arrow, Button, ButtonLink, Eyebrow, cx } from '../components/ui';
import { ratio } from '../config/mastery';
import { contextQuestion, buildQuestion, meaningQuestion, reverseQuestion, type Question } from '../engine/questions';
import { createRng, newSeed, shuffle, type Rng } from '../engine/rng';
import { SKILL_LABELS, sessionsWeakIn, skillProfile, weakSkills, type Skill } from '../engine/skills';
import { unlockedWordIds, useProgress, weakWordIds, type Progress } from '../state/progress';

const MAX_WORDS = 10;

/**
 * Supplementary practice. It never moves the learner forward or back in the book.
 * What it practises is driven by the weakest *skill* first, then by missed words.
 */
export function Review() {
  const progress = useProgress();
  const plan = reviewPlan(progress);
  const [questions, setQuestions] = useState<Question[] | null>(null);

  if (questions) {
    return (
      <Drill
        title="Review"
        context={plan.focus ? `Focus: ${SKILL_LABELS[plan.focus].name}` : 'Words you struggled with'}
        questions={questions}
        review
        onRestart={() => setQuestions(null)}
      />
    );
  }

  const nothing = !plan.wordIds.length;
  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-0">
      <section className="lg:col-span-7 lg:pr-14">
        <Eyebrow>
          <span className="mr-1.5 text-ink-soft">†</span>Review
        </Eyebrow>
        <h1 className="mt-4 font-display text-[44px] leading-[1.02] sm:text-[60px]">
          {nothing
            ? 'Nothing to review.'
            : plan.weak.length
              ? `${plan.weak.length} word${plan.weak.length === 1 ? '' : 's'} need${plan.weak.length === 1 ? 's' : ''} another look.`
              : `Let’s strengthen your ${SKILL_LABELS[plan.focus!].name.toLowerCase()}.`}
        </h1>

        {plan.focus && (
          <div className="mt-7 border-l-2 border-accent py-1 pl-5">
            <Eyebrow className="text-accent">Focus · {SKILL_LABELS[plan.focus].name}</Eyebrow>
            <p className="mt-2 font-serif text-[18px] italic leading-relaxed text-ink-soft">{focusSentence(plan.focus, plan.profile)}</p>
          </div>
        )}

        <p className="mt-6 max-w-[60ch] font-serif text-[17px] leading-relaxed text-ink-soft">
          {nothing
            ? 'Words you miss during a session land here automatically.'
            : 'Two correct answers in a row clears a word. Review sits beside the book — your place in the journey stays where it is.'}
        </p>

        {!nothing && (
          <>
            <Button className="mt-8 w-full sm:w-auto sm:min-w-56" onClick={() => setQuestions(reviewQuestions(plan.wordIds, plan.focus))}>
              Start review <Arrow />
            </Button>
            <Eyebrow className="mt-10">In this review</Eyebrow>
            <ul className="mt-3 border-t border-ink">
              {plan.wordIds.map((id) => {
                const w = content.word(id);
                return (
                  <li key={id} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
                    <span className="font-serif text-[19px]">{w.word}</span>
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">Session {content.sessionOfWord(id).number}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {nothing && (
          <ButtonLink to="/" variant="secondary" className="mt-9">
            Back to home
          </ButtonLink>
        )}
      </section>

      <aside className="border-t border-ink pt-6 lg:col-span-4 lg:col-start-9 lg:border-l lg:border-t-0 lg:border-line lg:pl-10 lg:pt-0">
        {plan.hasProfile ? (
          <SkillBars profile={plan.profile} focus={plan.focus} />
        ) : (
          <p className="font-serif text-[17px] italic text-muted">Your skills appear here after your first session.</p>
        )}
      </aside>
    </div>
  );
}

function SkillBars({ profile, focus }: { profile: ReturnType<typeof skillProfile>; focus: Skill | null }) {
  return (
    <div>
      <Eyebrow>Your skills so far</Eyebrow>
      <dl className="mt-4">
        {(Object.keys(SKILL_LABELS) as Skill[]).map((k) => {
          const r = ratio(profile[k]);
          if (r === null) return null;
          return (
            <div key={k} className="border-b border-line py-3">
              <div className="flex items-baseline justify-between">
                <dt className={cx('font-serif text-[17px]', k === focus ? 'italic text-accent' : 'text-ink-soft')}>
                  {SKILL_LABELS[k].name}
                  {k === focus && <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.08em]">focus</span>}
                </dt>
                <dd className="font-mono text-[13px] tabular-nums">{Math.round(r * 100)}%</dd>
              </div>
              <div className="mt-2 h-[3px] bg-line/70">
                <div className={cx('h-full', k === focus ? 'bg-accent' : 'bg-ink')} style={{ width: `${r * 100}%` }} />
              </div>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function focusSentence(focus: Skill, profile: ReturnType<typeof skillProfile>) {
  const pct = (k: Skill) => Math.round((ratio(profile[k]) ?? 0) * 100);
  const strongest = (Object.keys(SKILL_LABELS) as Skill[])
    .filter((k) => k !== focus && profile[k].total)
    .sort((a, b) => (ratio(profile[b]) ?? 0) - (ratio(profile[a]) ?? 0))[0];
  const contrast = strongest ? `You're at ${pct(strongest)}% on ${SKILL_LABELS[strongest].describes}, but ` : '';
  return `${contrast}${pct(focus)}% on ${SKILL_LABELS[focus].describes}. This review leans on that.`;
}

/** Which words to review and what to focus on. Exported for tests. */
export function reviewPlan(p: Progress) {
  const profile = skillProfile(p);
  const hasProfile = Object.values(profile).some((t) => t.total > 0);
  const focus = weakSkills(profile)[0] ?? null;
  const weak = weakWordIds(p);
  const ids = [...weak];
  if (focus) {
    // Top up with words from sessions where the focus skill was weak, least-practised first.
    const unlocked = new Set(unlockedWordIds(p));
    const extra = sessionsWeakIn(p, focus)
      .flatMap((s) => s.wordIds)
      .filter((id) => unlocked.has(id) && !ids.includes(id))
      .sort((a, b) => (p.words[a]?.correct ?? 0) - (p.words[b]?.correct ?? 0));
    ids.push(...extra);
  }
  return { focus, profile, hasProfile, weak, wordIds: ids.slice(0, MAX_WORDS) };
}

/** Two questions per word, shaped by the focus skill. */
export function reviewQuestions(wordIds: string[], focus: Skill | null): Question[] {
  const rng = createRng(newSeed());
  return shuffle(wordIds, rng).flatMap((id) => {
    // Distractors come from the word's own session, never from later ones.
    const pool = content.wordsOf(content.sessionOfWord(id));
    return questionsFor(id, focus, pool, rng);
  });
}

function questionsFor(id: string, focus: Skill | null, pool: ReturnType<typeof content.wordsOf>, rng: Rng): Question[] {
  const word = content.word(id);
  const typeMeaning: Question = { id: `review-type:${id}`, kind: 'type-meaning', wordIds: [id], wordId: id };
  const typeWord: Question = {
    id: `review-word:${id}`,
    kind: 'type-word',
    wordIds: [id],
    wordId: id,
    clue: word.definition,
    answers: [headword(word)],
  };
  switch (focus) {
    case 'recall':
      return [typeMeaning, typeWord];
    case 'meaning':
      return [meaningQuestion(word, pool, rng, `review-meaning:${id}`), reverseQuestion(word, pool, rng, `review-reverse:${id}`)];
    case 'practice':
      return [
        contextQuestion(word, pool, rng) ?? buildQuestion(word, pool, rng) ?? reverseQuestion(word, pool, rng, `review-reverse:${id}`),
        meaningQuestion(word, pool, rng, `review-meaning:${id}`),
      ];
    default:
      return [meaningQuestion(word, pool, rng, `review-meaning:${id}`), typeMeaning];
  }
}
