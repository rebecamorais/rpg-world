import { renderHookWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { useRollLabel } from './useRollLabel';

vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({ byKey: new Map(), list: [], isLoading: false }),
}));

const FIREBALL = 'dnd5e:srd-5.1:spell:fireball';
const label = (source: Parameters<ReturnType<typeof useRollLabel>>[0], own?: string) =>
  renderHookWithProviders(() => useRollLabel()).result.current(source, undefined, (key) =>
    key === FIREBALL && own ? own : null,
  );

describe('nome da rolagem de magia (M5)', () => {
  it('dano e cura com o nível do espaço; o truque, sem nível', () => {
    expect(label({ what: `spell:${FIREBALL}:damage:0:5` }, 'Fireball')).toBe(
      'Damage: Fireball, level 5',
    );
    expect(
      label({ what: 'spell:dnd5e:srd-5.1:spell:cure-wounds:healing:0:1', label: 'Cure Wounds' }),
    ).toBe('Healing: Cure Wounds, level 1');
    expect(
      label({ what: 'spell:dnd5e:srd-5.1:spell:fire-bolt:damage:0:0', label: 'Fire Bolt' }),
    ).toBe('Damage: Fire Bolt');
  });

  it('sem nome nenhum, só o tipo; o ataque continua igual', () => {
    expect(label({ what: `spell:${FIREBALL}:damage:0:3` })).toBe('Damage');
    expect(label({ what: `spell:${FIREBALL}:healing:0:3` })).toBe('Healing');
    expect(label({ what: `spell:${FIREBALL}:attack` }, 'Fireball')).toBe('Spell attack: Fireball');
  });

  it('a cura do NPC do mestre diz só "cura"', () => {
    expect(label({ what: 'action:undisclosed:healing' })).toBe('Healing');
    expect(label({ what: 'action:undisclosed:damage:0' })).toBe('Damage');
  });
});
