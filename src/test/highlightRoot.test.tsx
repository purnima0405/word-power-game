import { render } from '@testing-library/react';
import { highlightRoot } from '../components/FamilyTree';

const renderHighlight = (word: string, root: string) => {
  const p = render(<p>{highlightRoot(word, root)}</p>).container.querySelector('p')!;
  return { text: p.textContent, highlighted: p.querySelector('b')?.textContent ?? null };
};

describe('highlightRoot', () => {
  it('ignores the hyphen of an affix', () => {
    expect(renderHighlight('egoist', '-ist')).toEqual({ text: 'egoist', highlighted: 'ist' });
  });

  it('uses only the first form when the book lists several', () => {
    expect(renderHighlight('equinox', 'nox, noctis')).toEqual({ text: 'equinox', highlighted: 'nox' });
    expect(renderHighlight('nocturnal', 'nox, noctis')).toEqual({ text: 'nocturnal', highlighted: null });
  });

  it('matches regardless of case but keeps the word as written', () => {
    expect(renderHighlight('Egocentric', 'ego')).toEqual({ text: 'Egocentric', highlighted: 'Ego' });
  });

  it('leaves the word plain when the root is one letter or absent', () => {
    expect(renderHighlight('atheist', 'a-')).toEqual({ text: 'atheist', highlighted: null });
    expect(renderHighlight('altruism', 'ego')).toEqual({ text: 'altruism', highlighted: null });
  });
});
