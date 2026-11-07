import { Link } from 'react-router-dom';
import { content, distinctWordCount } from '../content';
import { SkillBars } from '../components/SkillBars';
import { Arrow, Eyebrow, ProgressBar, cx } from '../components/ui';
import { lastDays, localDay } from '../engine/calendar';
import { skillProfile, weakSkills } from '../engine/skills';
import { completedSessionNumbers, unlockedWordIds, useProgress, type ActivityEntry } from '../state/progress';
import { useSettings } from '../state/settings';

const HISTORY_SHOWN = 20;

/**
 * My Progress: active learning time against the daily goal, the week, what was finished and when,
 * and the skill profile. Every figure is read from saved progress; a new learner sees zeros.
 */
export function ProgressScreen({ now = new Date() }: { now?: Date }) {
  const progress = useProgress();
  const { dailyGoal } = useSettings();
  const week = lastDays(now, 7).map((day) => ({ day, minutes: minutesOf(progress.activeSeconds?.[day]) }));
  const today = week[week.length - 1].minutes;
  const weekTotal = week.reduce((t, d) => t + d.minutes, 0);
  const finished = completedSessionNumbers(progress).length;
  const words = distinctWordCount(unlockedWordIds(progress));
  const profile = skillProfile(progress);
  const hasProfile = Object.values(profile).some((t) => t.total > 0);
  const history = [...(progress.history ?? [])].reverse().slice(0, HISTORY_SHOWN);
  // The chart's scale: the goal always fits, and the tallest bar leaves room for its label.
  const top = Math.max(dailyGoal, ...week.map((d) => d.minutes));
  const height = (minutes: number) => `${(minutes / top) * 85}%`;

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-0">
      <section className="lg:col-span-7 lg:pr-14">
        <Eyebrow>My progress</Eyebrow>
        <h1 className="mt-4 font-display text-[2.75rem] leading-[1.02] sm:text-[3.75rem]">Your reading.</h1>
        <p className="mt-5 font-serif text-[1.1875rem] italic leading-relaxed text-ink-soft">
          {finished} of {content.totalSessions} sessions finished · {words} {words === 1 ? 'word' : 'words'} met · {weekTotal} {weekTotal === 1 ? 'minute' : 'minutes'} this week
        </p>

        <section aria-labelledby="today-heading" className="mt-10 border-t border-ink pt-6">
          <Eyebrow as="h2" id="today-heading">
            Today
          </Eyebrow>
          <p className="mt-3 font-display text-[2.5rem] leading-none tabular-nums">
            {today} <span className="font-serif text-[1.125rem] text-muted">of {dailyGoal} minutes</span>
          </p>
          <ProgressBar value={Math.min(1, today / dailyGoal)} className="mt-4" label={`${today} of ${dailyGoal} minutes today`} />
          <p className="mt-3 text-[0.875rem] text-muted">
            {today >= dailyGoal ? 'Goal reached for today.' : 'A goal, not a streak: a day off costs nothing.'} Counted only while you are working — time
            away from the page, or paused, isn’t.{' '}
            <Link to="/settings" className="text-accent underline-offset-2 hover:underline">
              Change the goal
            </Link>
          </p>
        </section>

        <section aria-labelledby="week-heading" className="mt-10">
          <Eyebrow as="h2" id="week-heading">
            This week · goal {dailyGoal} min a day
          </Eyebrow>
          <div className="relative mt-4">
            {/* The goal line; each day's minutes are also given as text. */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-accent" style={{ bottom: height(dailyGoal) }} />
            <ol className="grid h-44 grid-cols-7 items-end gap-2 border-b border-ink sm:gap-4">
              {week.map(({ day, minutes }, i) => (
                <li key={day} className="flex h-full flex-col items-center justify-end">
                  <span className="sr-only">
                    {dayName(day, now)}: {minutes} {minutes === 1 ? 'minute' : 'minutes'}
                  </span>
                  <span aria-hidden className="mb-1 font-mono text-[0.6875rem] tabular-nums text-muted">
                    {minutes || ''}
                  </span>
                  <span
                    aria-hidden
                    className={cx('w-full max-w-10', !minutes ? 'bg-line' : i === week.length - 1 ? 'bg-accent' : 'bg-ink')}
                    style={{ height: minutes ? height(minutes) : '2px' }}
                  />
                </li>
              ))}
            </ol>
          </div>
          <div aria-hidden className="mt-2 grid grid-cols-7 gap-2 text-center font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-muted sm:gap-4">
            {week.map(({ day }) => (
              <span key={day}>{dayName(day, now, true)}</span>
            ))}
          </div>
        </section>

        <section aria-labelledby="history-heading" className="mt-12">
          <Eyebrow as="h2" id="history-heading">
            Learning history
          </Eyebrow>
          {history.length ? (
            <ol className="mt-3 border-t border-ink">
              {history.map((h) => (
                <HistoryRow key={`${h.at}:${h.title}`} entry={h} now={now} />
              ))}
            </ol>
          ) : (
            <p className="mt-3 font-serif text-[1.0625rem] italic text-muted">Finished parts, sessions, reviews and Quick Play rounds will be listed here.</p>
          )}
        </section>
      </section>

      <aside className="border-t border-ink pt-6 lg:col-span-4 lg:col-start-9 lg:border-l lg:border-t-0 lg:border-line lg:pl-10 lg:pt-0">
        {hasProfile ? (
          <>
            <SkillBars profile={profile} focus={weakSkills(profile)[0] ?? null} label="Skill profile" />
            <Link to="/review" className="mt-5 inline-flex items-center gap-1.5 font-sans text-[0.875rem] font-semibold text-accent hover:underline">
              Go to Review <Arrow />
            </Link>
          </>
        ) : (
          <p className="font-serif text-[1.0625rem] italic text-muted">Your skill profile appears after your first session.</p>
        )}
      </aside>
    </div>
  );
}

function HistoryRow({ entry, now }: { entry: ActivityEntry; now: Date }) {
  const at = new Date(entry.at);
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 sm:flex-row sm:gap-5">
      <span className="w-28 shrink-0 font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-muted">
        <time dateTime={entry.at}>
          {dayName(localDay(at), now)} · {at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </time>
      </span>
      <span className="min-w-0">
        <span className="block font-serif text-[1.0625rem]">{entry.title}</span>
        <span className="block text-[0.875rem] text-ink-soft">{entry.detail}</span>
      </span>
    </li>
  );
}

const minutesOf = (seconds: number | undefined) => Math.round((seconds ?? 0) / 60);

/** "Today", "Yesterday", else the weekday (and date, beyond a week). */
function dayName(day: string, now: Date, short = false) {
  const [today, yesterday] = [localDay(now), lastDays(now, 2)[0]];
  if (day === today) return 'Today';
  if (day === yesterday) return short ? 'Yest.' : 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekAgo = lastDays(now, 7)[0];
  return date.toLocaleDateString(undefined, day >= weekAgo ? { weekday: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' });
}
