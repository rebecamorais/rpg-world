import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it } from 'vitest';

import type { Roller } from '@frontend/components/rolls/roll-request';
import type { Spell } from '@frontend/types/spells';

import type { Spellcasting } from '@shared/systems/dnd5e/dice/spell-roll';

import { SpellCards } from './SpellCards';

const t = messages.rolls.battle;
const bolt = { id: 'dnd5e:srd-5.1:spell:fire-bolt', name: 'Fire Bolt', level: 0 } as Spell;

describe('SpellCards', () => {
  it('só a CD definida à mão: mostra a CD e diz por que não há ataque para rolar', () => {
    const casting: Spellcasting = {
      ability: null,
      abilityFromClass: false,
      attack: null,
      dc: { total: 15, fixed: true, automatic: null },
      prepares: false,
    };
    renderWithProviders(
      <SpellCards
        casting={casting}
        spells={[bolt]}
        ready
        system={null}
        slots={{}}
        roller={{} as Roller}
      />,
    );
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText(t.noSpellAttack)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
