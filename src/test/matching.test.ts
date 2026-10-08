import { content } from '../content';
import { checkMeaning, checkSpelling, keywordMatches } from '../engine/matching';

const kw = (id: string) => content.word(id).keywords;

describe('meaning recall', () => {
  it.each([
    ['egoist', 'a selfish person'],
    ['egoist', 'only cares about their own interests'],
    ['misanthrope', 'someone who hates humanity'],
    ['misanthrope', 'a person who dislikes people'],
    ['misogynist', 'hater of women'],
    ['misogamist', 'hates the idea of getting married'],
    ['introvert', 'shy, turns inward'],
    ['ambivert', 'a mix of both'],
    ['altercation', 'a heated argument'],
    ['alter-ego', 'your other self'],
  ])('%s accepts "%s"', (id, answer) => {
    expect(checkMeaning(answer, kw(id)).accepted).toBe(true);
  });

  it.each([
    ['misogamist', 'someone who is selfish'],
    ['misanthrope', 'hates marriage'],
    ['misogynist', 'loves women'],
    ['egoist', ''],
  ])('%s rejects "%s"', (id, answer) => {
    expect(checkMeaning(answer, kw(id)).accepted).toBe(false);
  });

  it('stems whole words but does not match inside other words', () => {
    expect(keywordMatches('he hated it', 'hate')).toBe(true);
    expect(keywordMatches('whatever', 'hate')).toBe(false);
    expect(keywordMatches('selfishness', 'selfish*')).toBe(true);
  });
});

describe('spelling recall', () => {
  it('accepts exact answers, ignoring case and a leading "to"', () => {
    expect(checkSpelling('Ascetic', 'ascetic')).toBe('correct');
    expect(checkSpelling('to alter', 'alter')).toBe('correct');
    expect(checkSpelling('alter ego', 'alter ego')).toBe('correct');
  });
  it('flags near misses as close, not correct', () => {
    expect(checkSpelling('assetic', 'ascetic')).toBe('close');
    expect(checkSpelling('misoginist', 'misogynist')).toBe('close');
  });
  it('rejects different words', () => {
    expect(checkSpelling('egoist', 'egotist')).toBe('close');
    expect(checkSpelling('altruist', 'ascetic')).toBe('wrong');
  });
});
