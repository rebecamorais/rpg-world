import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { DiceError } from '@shared/dice/errors';

import { parseFormula, readSavedFormula, saveFormula } from './formula';
import { TAG_ALIASES, toCanonical } from './tag-aliases';
import { ROLL_TAGS } from './tags';

const refusal = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
  throw new Error('no DiceError');
};

describe('toCanonical: aliases localizados', () => {
  it('pt: d20 + prof + des → d20 + PROF + DEX', () => {
    expect(toCanonical('d20 + prof + des', 'pt')).toBe('d20 + PROF + DEX');
  });

  it.each([
    ['FOR + DES + CON + INT + SAB + CAR', 'STR + DEX + CON + INT + WIS + CHA'],
    ['for + Des + sab', 'STR + DEX + WIS'],
    ['nível + nivel + NÍVEL', 'LEVEL + LEVEL + LEVEL'],
    ['Prof', 'PROF'],
  ])('pt: %s → %s', (text, canonical) => {
    expect(toCanonical(text, 'pt')).toBe(canonical);
  });

  it('nível em NFD (i + acento combinado) também vira LEVEL', () => {
    expect(toCanonical('nível', 'pt')).toBe('LEVEL');
  });

  it('as tags canônicas valem em qualquer caixa, em todo idioma', () => {
    expect(toCanonical('dex + Str + wis + prof + level', 'en')).toBe(
      'DEX + STR + WIS + PROF + LEVEL',
    );
    expect(toCanonical('dex + wis', 'pt')).toBe('DEX + WIS');
  });

  it('uma palavra seguida de número não é dado: segue a regra das tags', () => {
    expect(toCanonical('des2 + sab 3', 'pt')).toBe('DEX2 + WIS 3');
  });

  it('um d sem número depois não é dado', () => {
    expect(toCanonical('d + 2', 'en')).toBe('D + 2');
  });

  it('não mexe no d/D dos dados nem nos números e espaços', () => {
    expect(toCanonical('1D20  +2d6 - d4+ 3', 'pt')).toBe('1D20  +2d6 - d4+ 3');
  });

  it('um alias de outro idioma não vale: segue para o motor recusar como tag desconhecida', () => {
    expect(toCanonical('d20 + SAB', 'en')).toBe('d20 + SAB');
    const error = refusal(() => parseFormula('d20 + sab', 'en'));
    expect(error.code).toBe('unknown-tag');
    expect(error.details.tag).toBe('SAB');
  });

  it('um idioma com região usa os aliases do idioma base', () => {
    expect(toCanonical('d20 + des + nível', 'pt-BR')).toBe('d20 + DEX + LEVEL');
  });

  it('nível em NFD vira LEVEL e o texto fica do mesmo tamanho', () => {
    const typed = 'd20 + ni\u0301vel';
    expect(toCanonical(typed, 'pt')).toBe('d20 + LEVEL');
    expect(toCanonical(typed, 'pt').length).toBe(typed.normalize('NFC').length);
  });

  it('um idioma não servido só aceita as tags canônicas', () => {
    expect(toCanonical('des + dex', 'xx')).toBe('DES + DEX');
  });

  it('nenhum alias colide com uma tag canônica de outro sentido', () => {
    for (const [locale, aliases] of Object.entries(TAG_ALIASES)) {
      for (const [alias, tag] of Object.entries(aliases)) {
        const upper = alias.toUpperCase();
        if ((ROLL_TAGS as readonly string[]).includes(upper)) {
          expect(tag, `${locale}: ${alias}`).toBe(upper);
        }
        expect(ROLL_TAGS).toContain(tag);
        expect(alias, 'aliases ficam em minúsculas').toBe(alias.toLowerCase());
      }
    }
  });

  it('tem aliases para os idiomas servidos', () => {
    expect(Object.keys(TAG_ALIASES).sort()).toEqual(['en', 'pt']);
  });
});

describe('parseFormula e fórmula salva', () => {
  it('lê a fórmula localizada com as tags de D&D', () => {
    expect(parseFormula('d20 + prof + des + 2', 'pt').terms).toEqual([
      { sign: 1, kind: 'dice', count: 1, faces: 20 },
      { sign: 1, kind: 'tag', tag: 'PROF' },
      { sign: 1, kind: 'tag', tag: 'DEX' },
      { sign: 1, kind: 'number', value: 2 },
    ]);
  });

  it('uma tag desconhecida é recusada, nunca vale 0', () => {
    expect(refusal(() => parseFormula('d20 + FOO', 'en')).code).toBe('unknown-tag');
  });

  it('salva o texto canônico com v: 1', () => {
    expect(saveFormula('d20+prof+ des', 'pt')).toEqual({ v: 1, formula: '1d20 + PROF + DEX' });
  });

  it('lê de volta o que salvou', () => {
    const saved = saveFormula('2d6 + for - 1', 'pt');
    expect(readSavedFormula(saved)).toEqual(parseFormula('2d6 + STR - 1', 'en'));
  });

  it.each([0, 2, '1', undefined])('recusa uma versão %j desconhecida', (v) => {
    const error = refusal(() => readSavedFormula({ v, formula: '1d20' } as never));
    expect(error.code).toBe('unknown-version');
  });

  it('a fórmula salva é lida só com as tags canônicas, sem aliases', () => {
    expect(refusal(() => readSavedFormula({ v: 1, formula: '1d20 + DES' })).code).toBe(
      'unknown-tag',
    );
  });
});

/*
 * Risk for #365: weapon damage comes as text (`1d6`, `1`, versatile `1d10`). Every one of them,
 * in both sources, must pass through the parser as it is.
 */
describe('o dano das armas do SRD passa pelo parser', () => {
  it.each(['srd-5.1', 'srd-5.2'])('%s', (source) => {
    const items = JSON.parse(
      readFileSync(path.join(process.cwd(), `content/dnd5e/${source}/items.json`), 'utf8'),
    ) as { id: string; damage?: { dice: string }; versatile?: string }[];
    const texts = items.flatMap((item) => [
      ...(item.damage ? [item.damage.dice] : []),
      ...(item.versatile ? [item.versatile] : []),
    ]);
    expect(texts.length).toBeGreaterThan(30);
    for (const text of texts) expect(() => parseFormula(text, 'en'), text).not.toThrow();
  });
});
