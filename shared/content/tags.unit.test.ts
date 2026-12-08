import { describe, expect, it } from 'vitest';

import en from '../../messages/en.json';
import pt from '../../messages/pt.json';
import {
  STAT_BLOCK_LABELS,
  type StatBlockLabels,
  conditionIdsOf,
  parseTags,
  stripTags,
  tagsOf,
} from './tags';

describe('stripTags', () => {
  it('mostra o texto de exibição ou o corpo', () => {
    expect(stripTags('{@chance 50} of the time, {@b bold} and {@spell fireball|XPHB}')).toBe(
      '50% of the time, bold and fireball',
    );
  });

  it.each([
    ['A {@filter Tiny|bestiary|size=T} beast', 'A Tiny beast'],
    ['either a {@filter Beast|bestiary|type=beast} or not', 'either a Beast or not'],
    ['the rules on {@book mounted combat|XPHB|1|Mounted Combat}.', 'the rules on mounted combat.'],
    ['make a {@dc 15} Intelligence saving throw', 'make a DC 15 Intelligence saving throw'],
    ['uma salvaguarda de Inteligência {@dc 15|CD 15}', 'uma salvaguarda de Inteligência CD 15'],
    ['behind {@quickref Cover||3||total cover}', 'behind total cover'],
    ['in {@quickref difficult terrain||3}', 'in difficult terrain'],
  ])('marcação %s', (text, expected) => {
    expect(stripTags(text)).toBe(expected);
  });
});

describe('parseTags', () => {
  it('separa texto e tag com exibição', () => {
    expect(parseTags('O alvo fica {@condition frightened||amedrontado}.')).toEqual([
      { kind: 'text', text: 'O alvo fica ' },
      {
        kind: 'tag',
        tag: 'condition',
        target: 'frightened',
        display: 'amedrontado',
        text: 'amedrontado',
      },
      { kind: 'text', text: '.' },
    ]);
  });

  it('alvo em minúsculas, sem exibição mostra o corpo', () => {
    expect(parseTags('{@condition Frightened|XPHB}')[0]).toMatchObject({
      target: 'frightened',
      display: null,
      text: 'Frightened',
    });
  });

  it('o que está aninhado vira texto puro', () => {
    expect(parseTags('{@b {@dice 1d6}}')).toEqual([
      { kind: 'tag', tag: 'b', target: '1d6', display: null, text: '1d6' },
    ]);
  });

  it('tag sem fechar é texto', () => {
    const text = 'sem fechar {@condition frightened';
    expect(parseTags(text)).toEqual([{ kind: 'text', text }]);
  });

  it('texto vazio', () => {
    expect(parseTags('')).toEqual([]);
  });
});

describe('tagsOf', () => {
  it('lista as tags de dentro para fora', () => {
    expect(tagsOf('{@b {@condition prone|XPHB}} e {@damage 8d6}')).toEqual([
      { tag: 'condition', target: 'prone', rest: 'XPHB' },
      { tag: 'damage', target: '8d6', rest: '' },
      { tag: 'b', target: 'prone', rest: '' },
    ]);
  });
});

describe('conditionIdsOf', () => {
  it('ids sem repetir, em ordem alfabética', () => {
    expect(
      conditionIdsOf('{@condition prone}', undefined, '{@condition blinded} {@condition prone}'),
    ).toEqual(['blinded', 'prone']);
  });
});

describe('tags de bloco de estatística', () => {
  it.each([
    // SRD 5.1 (Bandit, Ettercap)
    [
      '{@atk mw} {@hit 3} to hit, reach 5 ft., one target. {@h}4 ({@damage 1d6 + 1}) slashing damage.',
      'Melee Weapon Attack: +3 to hit, reach 5 ft., one target. Hit: 4 (1d6 + 1) slashing damage.',
    ],
    ['{@atk mw,rw} {@hit -1} to hit', 'Melee or Ranged Weapon Attack: -1 to hit'],
    ['Web {@recharge 5}', 'Web (Recharge 5–6)'],
    ['Breath {@recharge}', 'Breath (Recharge 6)'],
    // SRD 5.2.1 (Aboleth, Basilisk, Homunculus)
    [
      '{@atkr m} {@hit 9}, reach 15 ft. {@h}12 ({@damage 2d6 + 5}) Bludgeoning damage.',
      'Melee Attack Roll: +9, reach 15 ft. Hit: 12 (2d6 + 5) Bludgeoning damage.',
    ],
    [
      '{@actSave con} {@dc 12}, each creature. {@actSaveFail 1} Restrained. {@actSaveFail 2} Petrified.',
      'Constitution Saving Throw: DC 12, each creature. First Failure: Restrained. Second Failure: Petrified.',
    ],
    [
      '{@actSaveFail} Poisoned. {@actSaveFailBy 5} Unconscious. {@actSaveSuccess} Half. {@actSaveSuccessOrFail} Ends.',
      'Failure: Poisoned. Failure by 5 or More: Unconscious. Success: Half. Failure or Success: Ends.',
    ],
    ['{@actTrigger} A spell. {@actResponse} The lich', 'Trigger: A spell. Response: The lich'],
    ['{@m}Nothing. {@hom}Half.', 'Miss: Nothing. Hit or Miss: Half.'],
    // A roll shows its second part, the SRD's words
    [
      "{@h}{@damage 1d8 + summonSpellLevel|1d8 plus the spell's level} Radiant damage.",
      "Hit: 1d8 plus the spell's level Radiant damage.",
    ],
    ['{@dice 1d34|Playing Card}', 'Playing Card'],
    ['{@damage 2d6}', '2d6'],
  ])('%s', (text, expected) => {
    expect(stripTags(text)).toBe(expected);
  });

  it('uma tag desconhecida no lugar do código continua mostrando o corpo', () => {
    expect(stripTags('{@atk zz} and {@actSave luck}')).toBe('zz and luck');
  });

  it('as palavras vêm na língua da tela', () => {
    const label: StatBlockLabels = (key, values = {}) =>
      pt.statBlock[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');
    expect(stripTags('{@actSave con} {@dc 12|CD 12}. {@actSaveFail} Fica.', label)).toBe(
      'Salvaguarda de Constituição: CD 12. Falha: Fica.',
    );
    expect(parseTags('{@atkr m} {@hit 4}', label).map((n) => n.text)).toEqual([
      'Jogada de Ataque Corpo a Corpo:',
      ' ',
      '+4',
    ]);
  });

  it('o messages/en.json tem as mesmas palavras que o padrão, e o pt tem todas', () => {
    expect(en.statBlock).toEqual(STAT_BLOCK_LABELS);
    expect(Object.keys(pt.statBlock).sort()).toEqual(Object.keys(STAT_BLOCK_LABELS).sort());
  });
});
