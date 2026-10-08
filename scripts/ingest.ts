/**
 * Content ingestion: source/  →  data/
 *
 *   source/book.yaml               book outline (chapters + session ranges)
 *   source/session-NN/session.yaml one file per imported session
 *
 * produces
 *
 *   data/book.json  data/sessions.json  data/words.json  data/roots.json  data/exercises.json
 *
 * The script is strict: it fails on anything that would break the book's
 * sequence (e.g. an exercise referring to a word from a later session).
 *
 * Usage:  npm run ingest            (also runs automatically before dev/build)
 *         npm run ingest -- --check (validate only, write nothing)
 *         npm run ingest -- --check --partial [--sessions 4-6] (validate with gaps / one range)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { assertContiguous, buildContent, type RawBook, type RawSession } from './build-content.ts';

const root = resolve(import.meta.dirname, '..');
const sourceDir = join(root, 'source');
const dataDir = join(root, 'data');
const checkOnly = process.argv.includes('--check');
// --partial: validate sessions even when earlier ones are missing (used while importing).
const partial = process.argv.includes('--partial');
// --sessions 4-6: with --partial, validate only Sessions 1–3 plus this range (lets chapters be checked independently).
const rangeArg = process.argv.includes('--sessions') ? process.argv[process.argv.indexOf('--sessions') + 1] : null;
const [rangeFrom, rangeTo] = rangeArg ? rangeArg.split('-').map(Number) : [0, Infinity];
// --through 18: ingest (and write) only Sessions 1–18, e.g. while later chapters are still being imported.
const through = process.argv.includes('--through') ? Number(process.argv[process.argv.indexOf('--through') + 1]) : Infinity;
const inRange = (n: number) => n <= through && (!rangeArg || n <= 3 || (n >= rangeFrom && n <= (rangeTo ?? rangeFrom)));

const rawBook = parse(readFileSync(join(sourceDir, 'book.yaml'), 'utf8')) as RawBook;

const sessionDirs = readdirSync(sourceDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^session-\d+$/.test(d.name))
  .map((d) => d.name)
  .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]))
  .filter((d) => inRange(Number(d.split('-')[1])));

const rawSessions: RawSession[] = sessionDirs.map((dir) => {
  const file = join(sourceDir, dir, 'session.yaml');
  if (!existsSync(file)) throw new Error(`${dir}: missing session.yaml`);
  const raw = parse(readFileSync(file, 'utf8')) as RawSession;
  if (raw.number !== Number(dir.split('-')[1])) {
    throw new Error(`${dir}: "number: ${raw.number}" does not match folder name`);
  }
  return raw;
});

try {
  const { bundle, warnings } = buildContent(rawBook, rawSessions);
  if (!partial) assertContiguous(bundle);
  if (partial && !checkOnly) throw new Error('--partial is only allowed with --check');
  warnings.forEach((w) => console.warn(`  ⚠ ${w}`));

  if (!checkOnly) {
    mkdirSync(dataDir, { recursive: true });
    const write = (name: string, value: unknown) =>
      writeFileSync(join(dataDir, name), JSON.stringify(value, null, 2) + '\n');
    write('book.json', bundle.book);
    write('sessions.json', bundle.sessions);
    write('words.json', bundle.words);
    write('roots.json', bundle.roots);
    write('exercises.json', bundle.exercises);
  }

  console.log(
    `✓ ${checkOnly ? 'Validated' : 'Ingested'} ${bundle.sessions.length} of ${bundle.book.outline.length} sessions · ` +
      `${bundle.words.length} words · ${bundle.roots.length} roots · ${bundle.exercises.length} exercises`,
  );
} catch (err) {
  console.error(`✗ Ingest failed: ${(err as Error).message}`);
  process.exit(1);
}
