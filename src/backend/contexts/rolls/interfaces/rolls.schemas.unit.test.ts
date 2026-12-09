import { describe, expect, it } from 'vitest';

import { rollBodySchema } from './rolls.schemas';

const PARTY = '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
const CHARACTER = '8b3e4c6a-1d5f-4e7a-9b2c-3d4e5f607182';

describe('rollBodySchema', () => {
  it('aceita o contrato do desenho e lê o destino', () => {
    expect(
      rollBodySchema.parse({
        characterId: CHARACTER,
        target: `party:${PARTY}`,
        what: 'skill:stealth',
        mode: 'advantage',
        hidden: true,
      }),
    ).toEqual({
      characterId: CHARACTER,
      target: { kind: 'party', partyId: PARTY },
      what: 'skill:stealth',
      mode: 'advantage',
      hidden: true,
    });
  });

  it('sem personagem e sem hidden: hidden é false', () => {
    expect(rollBodySchema.parse({ target: 'self', what: 'free:1d20', mode: 'normal' })).toEqual({
      target: { kind: 'self' },
      what: 'free:1d20',
      mode: 'normal',
      hidden: false,
    });
  });

  it.each([
    ['destino desconhecido', { target: 'party', what: 'initiative', mode: 'normal' }],
    ['mesa que não é uuid', { target: 'party:abc', what: 'initiative', mode: 'normal' }],
    ['modo desconhecido', { target: 'self', what: 'initiative', mode: 'twice' }],
    ['sem modo (escolhido antes de rolar)', { target: 'self', what: 'initiative' }],
    ['what vazio', { target: 'self', what: '', mode: 'normal' }],
    ['what longo demais', { target: 'self', what: `free:${'1+'.repeat(80)}1`, mode: 'normal' }],
    [
      'personagem que não é uuid',
      { characterId: 'x', target: 'self', what: 'initiative', mode: 'normal' },
    ],
    ['campo a mais', { target: 'self', what: 'initiative', mode: 'normal', total: 20 }],
  ])('recusa %s', (_case, body) => {
    expect(rollBodySchema.safeParse(body).success).toBe(false);
  });
});
