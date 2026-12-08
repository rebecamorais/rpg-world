import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { getModifier, getProficiencyBonus } from '../calculations';
import type { AttributeKey } from '../types';
import { ROLL_TAGS, resolveTag } from './tags';

// Every ability has a different modifier, so a tag that reads the wrong one shows up
const SHEET = {
  level: 9,
  attributes: { STR: 8, DEX: 16, CON: 13, INT: 18, WIS: 11, CHA: 20 } as Record<
    AttributeKey,
    number
  >,
};

describe('tags de D&D', () => {
  it('são as da v1, em maiúsculas', () => {
    expect(ROLL_TAGS).toEqual(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'PROF', 'LEVEL']);
  });

  it('resolve cada atributo pelo modificador da ficha', () => {
    const resolve = resolveTag(SHEET);
    expect(resolve('STR')).toEqual({ value: -1, label: 'attributes.STR' });
    expect(resolve('DEX')).toEqual({ value: 3, label: 'attributes.DEX' });
    expect(resolve('CON')).toEqual({ value: 1, label: 'attributes.CON' });
    expect(resolve('INT')).toEqual({ value: 4, label: 'attributes.INT' });
    expect(resolve('WIS')).toEqual({ value: 0, label: 'attributes.WIS' });
    expect(resolve('CHA')).toEqual({ value: 5, label: 'attributes.CHA' });
  });

  it('PROF é o bônus de proficiência do nível, e LEVEL o nível', () => {
    const resolve = resolveTag(SHEET);
    expect(resolve('PROF')).toEqual({ value: 4, label: 'characterHeader.proficiencyBonus' });
    expect(resolve('LEVEL')).toEqual({ value: 9, label: 'characterHeader.level' });
  });

  it('uma tag fora da lista lança, para o motor recusar (nunca vale 0)', () => {
    expect(() => resolveTag(SHEET)('FOO')).toThrow('not a D&D roll tag: FOO');
  });

  it('cada rótulo é uma chave das mensagens de todos os idiomas servidos', () => {
    for (const locale of ['en', 'pt']) {
      const messages = JSON.parse(
        readFileSync(path.join(process.cwd(), `messages/${locale}.json`), 'utf8'),
      ) as Record<string, unknown>;
      for (const tag of ROLL_TAGS) {
        const { label } = resolveTag(SHEET)(tag);
        const value = label
          .split('.')
          .reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], messages);
        expect(typeof value, `${locale}: ${label}`).toBe('string');
      }
    }
  });
});

/*
 * Ratchet on saved tags (decision 8; design, section 2, F7): formulas saved on sheets hold these
 * tags. A tag can't disappear or change meaning, and a new tag must be added to the list.
 */
describe('catraca das tags salvas', () => {
  const saved = JSON.parse(
    readFileSync(path.join(import.meta.dirname, 'saved-roll-tags.json'), 'utf8'),
  ) as { tag: string; meaning: string }[];

  const expected = (meaning: string): number => {
    const ability = /^ability-modifier:(STR|DEX|CON|INT|WIS|CHA)$/.exec(meaning);
    if (ability) return getModifier(SHEET.attributes[ability[1] as AttributeKey]);
    if (meaning === 'proficiency-bonus') return getProficiencyBonus(SHEET.level);
    if (meaning === 'character-level') return SHEET.level;
    throw new Error(`sentido desconhecido: ${meaning}`);
  };

  it('nenhuma tag salva sumiu', () => {
    const missing = saved.filter(({ tag }) => !(ROLL_TAGS as readonly string[]).includes(tag));
    expect(missing, 'tags salvas que sumiram').toEqual([]);
  });

  it('nenhuma tag salva mudou de sentido', () => {
    for (const { tag, meaning } of saved) {
      expect(resolveTag(SHEET)(tag).value, `${tag} = ${meaning}`).toBe(expected(meaning));
    }
  });

  it('toda tag aceita está na lista', () => {
    const unlisted = ROLL_TAGS.filter((tag) => !saved.some((entry) => entry.tag === tag));
    expect(unlisted, 'tags novas fora de saved-roll-tags.json').toEqual([]);
  });

  it('a lista não repete tag', () => {
    expect(new Set(saved.map(({ tag }) => tag)).size).toBe(saved.length);
  });
});
