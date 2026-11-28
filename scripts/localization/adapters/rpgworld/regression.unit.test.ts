import { describe, expect, it } from 'vitest';

import { validate } from '../../validation/validate';
import { type SegmentKind, rpgworldProfile } from './profile';
import { maskTags, restoreTags } from './tags';

/*
 * Every failure observed in PoCs 1, 2 and 3 is a case here, in the order of the table
 * "Testes de regressão" in docs/discovery/localization-infrastructure/research/poc-results.md.
 * The last row of that table (JSON writer: order kept, human translation never overwritten) belongs
 * to the exporter of phase 3 and is not tested here.
 */
const errors = (kind: SegmentKind, source: string, target: string, finishReason?: string) =>
  validate({ source, target, finishReason }, rpgworldProfile(kind))
    .issues.filter((i) => i.severity === 'error')
    .map((i) => i.check);

describe('regression cases from poc-results.md', () => {
  it('tag identifier translated ({@condition Encantado|XPHB}, PoC 1)', () => {
    expect(
      errors(
        'rules',
        'The target is {@condition Charmed|XPHB}.',
        'O alvo fica {@condition Encantado|XPHB}.',
      ),
    ).toContain('tags');
    expect(
      errors(
        'rules',
        'Inside a {@variantrule Sphere [Area of Effect]|XPHB|Sphere}.',
        'Dentro de uma {@variantrule Sphere [Área de Efeito]|XPHB|Esfera}.',
      ),
    ).toContain('tags');
  });

  it('tag invented ({@saving throw}, PoC 3)', () => {
    expect(
      errors('rules', 'Make a Wisdom saving throw.', 'Faça uma {@saving throw} de Sabedoria.'),
    ).toContain('tags');
  });

  describe('markers (stage A2)', () => {
    const source = 'A {@condition restrained} creature can speak with {@spell plants}.';
    const { slots } = maskTags(source);

    it('repeated marker, same text: repaired, then valid (speak-with-plants)', () => {
      const result = restoreTags(
        'Uma criatura <t0>contida</t0> pode falar com <t1>plantas</t1>; fica <t0>contida</t0>.',
        slots,
        source,
      );
      expect(result.ok).toBe(true);
      expect(result.ok && result.text).toBe(
        'Uma criatura {@condition restrained||contida} pode falar com {@spell plants||plantas}; fica contida.',
      );
    });

    it('marker of a number the source does not have: wrapper dropped, text kept (arcane-lock)', () => {
      const result = restoreTags(
        'Uma criatura <t0>contida</t0> pode falar com <t1>plantas</t1> e <t2>bater</t2>.',
        slots,
        source,
      );
      expect(result.ok && result.text).toBe(
        'Uma criatura {@condition restrained||contida} pode falar com {@spell plants||plantas} e bater.',
      );
    });

    it('lost marker: barred (major-image)', () => {
      expect(
        restoreTags('Uma criatura surda pode falar com <t1>plantas</t1>.', slots, source).ok,
      ).toBe(false);
    });

    it('opaque marker lost or left open: barred, never repaired (wall-of-ice, demiplane)', () => {
      const withDice = 'It takes {@damage 10d6} cold damage and {@dice 1d4} more.';
      const masked = maskTags(withDice);
      expect(masked.masked).toBe('It takes <t0/> cold damage and <t1/> more.');
      expect(restoreTags('Sofre dano gélido e <t1/> a mais.', masked.slots, withDice).ok).toBe(
        false,
      );
      expect(restoreTags('Sofre <t0 dano gélido e <t1/> a mais.', masked.slots, withDice).ok).toBe(
        false,
      );
      expect(restoreTags('Sofre <t0/> dano gélido e <t1/><t1/>.', masked.slots, withDice).ok).toBe(
        false,
      );
    });
  });

  it('{coin} translated to {moeda}', () => {
    expect(errors('ui', 'It costs {count} {coin}.', 'Custa {count} {moeda}.')).toEqual([
      'icu-structure',
    ]);
  });

  it('one {hour} → one {hora} is correct and must not be barred', () => {
    expect(
      errors(
        'ui',
        'Lasts {count, plural, one {# hour} other {# hours}}',
        'Dura {count, plural, one {# hora} other {# horas}}',
      ),
    ).toEqual([]);
  });

  it('d20 became 1d20', () => {
    expect(
      errors('rules', 'Roll a d20 and add your bonus.', 'Role um 1d20 e some seu bônus.'),
    ).toContain('dice');
  });

  it('a dropped 1 is not explained away by the article "uma"', () => {
    expect(
      errors('rules', 'Add 1 to the roll of a creature.', 'Adicione ao resultado de uma criatura.'),
    ).toContain('numbers');
  });

  it('model refusal ("Não tenho a capacidade…")', () => {
    const result = errors(
      'rules',
      'When you cast this spell, choose up to 3 creatures within 60 feet. Each takes 2d8 damage.',
      'Não tenho a capacidade de traduzir esse texto.',
    );
    // the numbers that vanished (3, 60 feet, 2d8) bar it too
    expect(result).toEqual(expect.arrayContaining(['refusal', 'units', 'dice']));
  });

  it('retry message translated instead of the text (speak-with-plants, maze)', () => {
    const result = errors(
      'rules',
      'You imbue plants within 30 feet of you with limited sentience and animation, giving them the ability to communicate with you and follow your simple commands. You can question plants about events in the spell’s area within the past day.',
      'Essa resposta é inválida (marcadores). Os marcadores permitidos são <t0> e <t1>.',
    );
    expect(result).toEqual(expect.arrayContaining(['length', 'instruction-echo']));
  });

  it('unit converted twice or not converted', () => {
    const source = 'Each creature within 30 feet of you must make a Constitution saving throw.';
    expect(
      errors(
        'rules',
        source,
        'Cada criatura a até 9 metros de você deve fazer uma salvaguarda de Constituição.',
      ),
    ).toEqual([]);
    expect(
      errors(
        'rules',
        source,
        'Cada criatura a até 2,7 metros de você deve fazer uma salvaguarda de Constituição.',
      ),
    ).toContain('units');
    expect(
      errors(
        'rules',
        source,
        'Cada criatura a até 30 pés de você deve fazer uma salvaguarda de Constituição.',
      ),
    ).toContain('units');
  });
});
