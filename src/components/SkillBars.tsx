import { ratio, type Tally } from '../config/mastery';
import { SKILL_LABELS, SKILLS, type Skill } from '../engine/skills';
import { Eyebrow, cx } from './ui';

/** One bar per skill that has answers; the focus skill is marked in words as well as colour. */
export function SkillBars({
  profile,
  focus,
  label = 'Your skills so far',
}: {
  profile: Record<Skill, Tally>;
  focus: Skill | null;
  label?: string;
}) {
  return (
    <div>
      <Eyebrow>{label}</Eyebrow>
      <dl className="mt-4">
        {SKILLS.map((k) => {
          const r = ratio(profile[k]);
          if (r === null) return null;
          return (
            <div key={k} className="border-b border-line py-3">
              <div className="flex items-baseline justify-between">
                <dt className={cx('font-serif text-[1.0625rem]', k === focus ? 'italic text-accent' : 'text-ink-soft')}>
                  {SKILL_LABELS[k].name}
                  {k === focus && <span className="ml-2 font-mono text-[0.625rem] uppercase tracking-[0.08em]">focus</span>}
                </dt>
                <dd className="font-mono text-[0.8125rem] tabular-nums">{Math.round(r * 100)}%</dd>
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
