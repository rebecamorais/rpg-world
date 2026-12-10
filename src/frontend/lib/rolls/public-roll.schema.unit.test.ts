import { describe, expect, it } from 'vitest';

import { readPublicRoll } from './public-roll.schema';

const event = {
  rollId: 'r1',
  actorId: 'u1',
  characterId: 'c1',
  what: 'skill:stealth',
  type: 'check',
  mode: 'advantage',
  parts: [
    {
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [4, 15],
      subtotal: 15,
      principal: { kept: 1, natural: 15 },
    },
    { kind: 'tag', sign: 1, tag: 'DEX', label: 'attributes.DEX', value: 3 },
  ],
  markers: { natural20: false, natural1: false, critical: false },
  total: 18,
  displayTotal: 18,
};

describe('readPublicRoll', () => {
  it('aceita o evento público como ele é', () => {
    expect(readPublicRoll(event)).toEqual(event);
  });

  it('um campo a mais (warnings, target) é descartado, nunca mostrado', () => {
    const read = readPublicRoll({
      ...event,
      warnings: [{ code: 'condition-not-applied' }],
      target: 'self',
    });
    expect(read).not.toHaveProperty('warnings');
    expect(read).not.toHaveProperty('target');
  });

  it('total revelado: só o que é dele, mesmo se vier mais', () => {
    const revealed = { rollId: 'r1', revealed: true, displayTotal: 18 };
    expect(readPublicRoll({ ...event, ...revealed })).toEqual(revealed);
    expect(readPublicRoll({ ...revealed, displayTotal: '18' })).toBeNull();
    expect(readPublicRoll({ ...revealed, revealed: 'yes' })).toBeNull();
  });

  it.each([
    ['sem rollId', { ...event, rollId: undefined }],
    ['total que não é número', { ...event, total: '18' }],
    ['parte desconhecida', { ...event, parts: [{ kind: 'html', value: '<b>' }] }],
    ['nulo', null],
  ])('%s: ignorado', (_name, payload) => {
    expect(readPublicRoll(payload)).toBeNull();
  });
});
