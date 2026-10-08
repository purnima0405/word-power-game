import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { assertContiguous, buildContent, type RawBook, type RawSession } from '../../scripts/build-content';

const root = resolve(__dirname, '../..');
const book = parse(readFileSync(resolve(root, 'source/book.yaml'), 'utf8')) as RawBook;
const load = (n: number) =>
  parse(readFileSync(resolve(root, `source/session-${String(n).padStart(2, '0')}/session.yaml`), 'utf8')) as RawSession;

describe('content ingestion', () => {
  it('builds the real source with the full 47-session outline', () => {
    const { bundle } = buildContent(book, [load(1), load(2)]);
    expect(bundle.book.outline).toHaveLength(47);
    expect(bundle.book.outline.filter((o) => o.imported).map((o) => o.number)).toEqual([1, 2]);
    expect(bundle.sessions[0].wordIds).toEqual([
      'egoist', 'egotist', 'altruist', 'introvert', 'extrovert',
      'ambivert', 'misanthrope', 'misogynist', 'misogamist', 'ascetic',
    ]);
    expect(bundle.words.filter((w) => w.sessionId === 's02')).toHaveLength(13);
  });

  it('links earlier-session words into a later root family', () => {
    const { bundle } = buildContent(book, [load(1), load(2)]);
    const ego = bundle.roots.find((r) => r.id === 'ego')!;
    expect(ego.wordIds).toContain('egoist');
    expect(ego.sessionId).toBe('s02');
  });

  it('rejects teaching a word from a later session', () => {
    const s1 = load(1);
    s1.roots = [{ value: 'centrum', meaning: 'center', words: ['egocentric'] }] as never;
    expect(() => buildContent(book, [s1, load(2)])).toThrow(/egocentric.*taught later \(Session 2\)/);
  });

  it('keeps a book answer that names a later word as plain, unlinked text', () => {
    const s1 = load(1);
    s1.exercises![0] = { id: 'work', type: 'match', title: 'x', pairs: [['egocentric', 'self-centered']] } as never;
    const { bundle, warnings } = buildContent(book, [s1, load(2)]);
    const ex = bundle.exercises.find((e) => e.id === 's01-work')!;
    expect(ex.type === 'match' && ex.pairs[0].wordId).toBeUndefined();
    expect(warnings.some((w) => /egocentric.*Session 2.*kept as text/.test(w))).toBe(true);
  });

  it('rejects gaps in the session sequence', () => {
    const s3 = { ...load(1), number: 3, words: [], roots: [], flow: [], exercises: [] };
    const { bundle } = buildContent(book, [load(1), s3]);
    expect(() => assertContiguous(bundle)).toThrow(/Session 2 is missing/);
  });

  it('a review may not introduce words', () => {
    const review = { number: 18, chapter: 8, kind: 'review', covers: [1, 17], title: 'T', words: load(1).words, flow: [] } as RawSession;
    expect(() => buildContent(book, [review])).toThrow(/must not introduce new words/);
  });

  it('rejects a word that is never introduced in the flow', () => {
    const s1 = load(1);
    s1.flow = s1.flow.filter((f) => !('ideas' in f));
    expect(() => buildContent(book, [s1])).toThrow(/never introduced/);
  });
});
