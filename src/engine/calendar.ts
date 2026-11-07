/**
 * Days as the learner lives them: local calendar dates, not UTC. Root of the Day and the daily
 * minutes both roll over at the learner's midnight.
 */

/** The learner's own calendar day, e.g. "2026-11-02". */
export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The last `count` local days ending today, oldest first. */
export function lastDays(today: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - i));
    return localDay(d);
  });
}
