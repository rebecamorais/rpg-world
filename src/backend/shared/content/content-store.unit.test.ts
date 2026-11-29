import { describe, expect, it } from 'vitest';

import { ContentStore } from './content-store';
import type { ContentSource } from './load-source';

type Source = ContentSource<{ id: string }, { name: string }, { name?: string }, 'a' | 'b'>;

const sources: Source[] = [
  {
    source: 's1',
    edition: 'a',
    data: [{ id: 'x' }, { id: 'y' }],
    texts: { x: { name: 'X' }, y: { name: 'Y' } },
    translations: { pt: { x: { name: 'Xis' } } },
  },
  {
    source: 's2',
    edition: 'b',
    data: [{ id: 'x' }],
    texts: { x: { name: 'X2' } },
    translations: { pt: {} },
  },
];

const store = new ContentStore(sources, (source, id) => `${source}:${id}`);

describe('ContentStore', () => {
  it('keys entries with keyOf, in source then data order', () => {
    expect(store.entries.map((entry) => entry.key)).toEqual(['s1:x', 's1:y', 's2:x']);
    expect(store.entries[2]).toMatchObject({ source: 's2', edition: 'b', text: { name: 'X2' } });
  });

  it('resolves an unknown locale to English', () => {
    for (const locale of ['es', 'pt_BR', '__proto__', 'constructor', '', undefined]) {
      expect(store.resolveLocale(locale)).toBe('en');
    }
    expect(store.resolveLocale('pt')).toBe('pt');
    expect(store.resolveLocale('en')).toBe('en');
  });

  it('returns no translation for English or a missing id', () => {
    const [x, y] = store.entries;
    expect(store.translation(x, 'en')).toBeUndefined();
    expect(store.translation(x, 'pt')).toEqual({ name: 'Xis' });
    expect(store.translation(y, 'pt')).toBeUndefined();
    expect(store.translation(x, '__proto__')).toBeUndefined();
  });

  it('returns undefined for an unknown key', () => {
    expect(store.get('s1:x')?.data.id).toBe('x');
    expect(store.get('nope')).toBeUndefined();
    expect(store.get('')).toBeUndefined();
  });
});
