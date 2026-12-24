import { describe, expect, it } from 'vitest';

import { Lore } from './Lore';

describe('Lore.fromJSON', () => {
  it('mantém um campo apagado, para o save apagar', () => {
    const lore = Lore.fromJSON({ personalityTraits: '', alliesAndEnemies: '' });

    expect(lore.personalityTraits).toBe('');
    expect(lore.alliesAndEnemies).toBe('');
  });

  it('lê os nomes das colunas do banco', () => {
    const lore = Lore.fromJSON({ personality_traits: 'Curious', allies_and_enemies: 'Gollum' });

    expect(lore.personalityTraits).toBe('Curious');
    expect(lore.alliesAndEnemies).toBe('Gollum');
  });
});
