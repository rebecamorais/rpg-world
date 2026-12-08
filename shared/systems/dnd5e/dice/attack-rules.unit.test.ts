import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { ClassData } from '../content/class.schema';
import type { Edition } from '../content/editions';
import type { AttributeKey } from '../types';
import { attackAbility, critThreshold } from './attack-rules';

const SOURCE: Record<Edition, string> = { '2014': 'srd-5.1', '2024': 'srd-5.2' };
const featuresOf = (edition: Edition, id: string) => {
  const classes = JSON.parse(
    readFileSync(path.join(process.cwd(), `content/dnd5e/${SOURCE[edition]}/classes.json`), 'utf8'),
  ) as ClassData[];
  const found = classes.find((c) => c.id === id)!;
  return [...found.features, ...found.subclasses[0].features];
};

describe('critThreshold: faixa de crítico do Campeão', () => {
  for (const edition of ['2014', '2024'] as const) {
    const champion = featuresOf(edition, 'fighter');

    it(`${edition}: Campeão nível 2 tem 20, nível 3 tem 19 (Crítico Aprimorado)`, () => {
      expect(critThreshold({ level: 2, features: champion })).toBe(20);
      expect(critThreshold({ level: 3, features: champion })).toBe(19);
      expect(critThreshold({ level: 14, features: champion })).toBe(19);
    });

    it(`${edition}: Campeão nível 15 tem 18 (Crítico Superior, vale a menor)`, () => {
      expect(critThreshold({ level: 15, features: champion })).toBe(18);
      expect(critThreshold({ level: 20, features: champion })).toBe(18);
    });

    it(`${edition}: sem Campeão, 20`, () => {
      expect(critThreshold({ level: 20, features: featuresOf(edition, 'rogue') })).toBe(20);
      expect(critThreshold({ level: 20, features: [] })).toBe(20);
    });
  }

  it('Crítico Superior sozinho também vale 18', () => {
    expect(critThreshold({ level: 15, features: [{ id: 'superior-critical', level: 15 }] })).toBe(
      18,
    );
  });
});

const scores = (STR: number, DEX: number) =>
  ({ STR, DEX, CON: 10, INT: 10, WIS: 10, CHA: 10 }) as Record<AttributeKey, number>;

describe('attackAbility: atributo do ataque', () => {
  it('acuidade usa o maior entre FOR e DES por padrão', () => {
    expect(
      attackAbility({ properties: ['F', 'L'], form: 'melee', attributes: scores(16, 12) }),
    ).toBe('STR');
    expect(
      attackAbility({ properties: ['F', 'L'], form: 'melee', attributes: scores(12, 16) }),
    ).toBe('DEX');
    expect(
      attackAbility({
        properties: ['F'],
        form: 'melee',
        choice: 'auto',
        attributes: scores(12, 16),
      }),
    ).toBe('DEX');
  });

  it('empate na acuidade: FOR e DES dão o mesmo valor; fica FOR', () => {
    expect(attackAbility({ properties: ['F'], form: 'melee', attributes: scores(14, 15) })).toBe(
      'STR',
    );
  });

  it('acuidade respeita a escolha de FOR ou DES', () => {
    const attributes = scores(8, 18);
    expect(attackAbility({ properties: ['F'], form: 'melee', choice: 'STR', attributes })).toBe(
      'STR',
    );
    expect(
      attackAbility({ properties: ['F'], form: 'melee', choice: 'DEX', attributes: scores(18, 8) }),
    ).toBe('DEX');
  });

  it('acuidade arremessada (adaga) também usa o maior ou o escolhido', () => {
    expect(
      attackAbility({ properties: ['F', 'L', 'T'], form: 'thrown', attributes: scores(10, 16) }),
    ).toBe('DEX');
  });

  it('arma à distância usa DES, mesmo com FOR maior e com escolha', () => {
    expect(
      attackAbility({ properties: ['A', 'LD', '2H'], form: 'ranged', attributes: scores(18, 10) }),
    ).toBe('DEX');
    expect(
      attackAbility({
        properties: ['A', 'H', '2H'],
        form: 'ranged',
        choice: 'STR',
        attributes: scores(18, 10),
      }),
    ).toBe('DEX');
  });

  it('arremesso sem acuidade usa FOR, também arremessado', () => {
    for (const form of ['melee', 'thrown'] as const) {
      expect(attackAbility({ properties: ['T'], form, attributes: scores(10, 18) })).toBe('STR');
    }
  });

  it('corpo a corpo sem acuidade usa FOR, e a escolha não muda nada', () => {
    expect(
      attackAbility({
        properties: ['H', '2H'],
        form: 'melee',
        choice: 'DEX',
        attributes: scores(8, 18),
      }),
    ).toBe('STR');
  });
});
