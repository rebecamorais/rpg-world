import { describe, expect, it } from 'vitest';

import {
  pickTarget,
  readTargetPreference,
  suggestedTarget,
  targetPreferenceKey,
  writeTargetPreference,
} from './roll-target';

const party = (partyId: string, over: { combat?: boolean; inCombat?: boolean } = {}) => ({
  partyId,
  name: `Mesa ${partyId}`,
  combat: false,
  inCombat: false,
  ...over,
});

// The precedence of the target (rolls design, section 7, F17), one line per case
describe('pickTarget', () => {
  const targets = [party('a', { combat: true, inCombat: true }), party('b')];

  it('a escolha feita agora vence tudo, até "só para mim"', () => {
    expect(pickTarget({ chosenNow: 'b', navPartyId: 'a', targets })).toBe('b');
    expect(pickTarget({ chosenNow: 'self', navPartyId: 'a', targets })).toBe('self');
  });

  it('a navegação vence a inicial, se a mesa está na lista', () => {
    expect(pickTarget({ navPartyId: 'b', targets })).toBe('b');
  });

  it('navegação de uma mesa fora da lista é ignorada', () => {
    expect(pickTarget({ navPartyId: 'z', targets: [party('b')] })).toBe('self');
  });

  it('uma mesa com o personagem no combate vem marcada', () => {
    expect(pickTarget({ targets })).toBe('a');
  });

  it('combate sem o personagem (NPC de um mestre) não vem marcado', () => {
    expect(pickTarget({ targets: [party('a', { combat: true }), party('b')] })).toBe('self');
  });

  it('duas mesas com o personagem em combate: só para mim', () => {
    const two = [
      party('a', { combat: true, inCombat: true }),
      party('b', { combat: true, inCombat: true }),
    ];
    expect(pickTarget({ targets: two })).toBe('self');
  });

  it('nenhuma mesa: só para mim', () => {
    expect(pickTarget({ targets: [] })).toBe('self');
  });

  it('a escolha agora de uma mesa que saiu da lista cai para o próximo nível', () => {
    expect(pickTarget({ chosenNow: 'gone', navPartyId: 'b', targets })).toBe('b');
    expect(pickTarget({ chosenNow: 'gone', targets })).toBe('a');
  });

  it('a preferência salva nunca entra: com ela de X e nada mais, só para mim', () => {
    // pickTarget has no input for it, on purpose; the suggestion is shown, never picked
    expect(pickTarget({ targets: [party('x')] })).toBe('self');
    expect(suggestedTarget('x', [party('x')])).toBe('x');
    expect(suggestedTarget('x', [party('y')])).toBeNull();
  });
});

describe('preferência do destino', () => {
  it('guarda só o partyId por conta e personagem', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    } as Storage;
    writeTargetPreference(() => storage, 'u1', 'c1', 'p1');
    expect(values.get(targetPreferenceKey('u1', 'c1'))).toBe('p1');
    expect(targetPreferenceKey('u1', 'c1')).toBe('rpgworld:roll-target:u1:c1');
    expect(readTargetPreference(() => storage, 'u1', 'c1')).toBe('p1');
    expect(readTargetPreference(() => storage, 'u1', 'c2')).toBeNull();
  });

  it('sem localStorage: nada, sem lançar', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    expect(() => writeTargetPreference(blocked, 'u1', 'c1', 'p1')).not.toThrow();
    expect(readTargetPreference(blocked, 'u1', 'c1')).toBeNull();
  });
});
