import { content } from '../content';
import { partAt, partsOf } from '../engine/parts';
import { planSession } from '../engine/steps';

describe('parts (display-only stopping points)', () => {
  it.each(content.sessions.map((s) => [s.number]))('Session %i: parts tile the plan exactly, in order', (n) => {
    const plan = planSession(content.sessionByNumber(n)!, 3);
    const parts = partsOf(plan);
    expect(parts[0].start).toBe(0);
    expect(parts[parts.length - 1].end).toBe(plan.steps.length);
    parts.forEach((p, i) => {
      expect(p.end).toBeGreaterThan(p.start);
      if (i) expect(p.start).toBe(parts[i - 1].end);
      expect(p.number).toBe(i + 1);
    });
    // Every step index belongs to exactly one part.
    for (let i = 0; i < plan.steps.length; i++) expect(parts.filter((p) => i >= p.start && i < p.end)).toHaveLength(1);
  });

  it('does not change the plan (same steps, same order)', () => {
    const session = content.sessionByNumber(3)!;
    const a = planSession(session, 9).steps.map((s) => s.key);
    partsOf(planSession(session, 9));
    expect(planSession(session, 9).steps.map((s) => s.key)).toEqual(a);
  });

  it('uses the book’s headings as part names', () => {
    const titles = partsOf(planSession(content.sessionByNumber(3)!, 1)).map((p) => p.title);
    expect(titles.some((t) => t.startsWith('love, hate, and marriage'))).toBe(true);
  });

  it('keeps every part to a comfortable sitting (about 20 minutes or less)', () => {
    for (const s of content.sessions) {
      for (const p of partsOf(planSession(s, 1))) expect(p.seconds).toBeLessThanOrEqual(24 * 60);
    }
  });

  it('gives the challenge its own part', () => {
    const parts = partsOf(planSession(content.sessionByNumber(3)!, 1));
    expect(parts[parts.length - 1].title).toBe('The challenge');
  });

  it('names a comprehensive test’s parts after the book’s test sections', () => {
    const titles = partsOf(planSession(content.sessionByNumber(18)!, 1)).map((p) => p.title);
    expect(titles.some((t) => t.startsWith('Same or opposite'))).toBe(true);
  });

  it('finds the part for any step', () => {
    const plan = planSession(content.sessionByNumber(1)!, 1);
    const parts = partsOf(plan);
    expect(partAt(parts, 0)!.number).toBe(1);
    expect(partAt(parts, plan.steps.length - 1)!.number).toBe(parts.length);
  });
});
