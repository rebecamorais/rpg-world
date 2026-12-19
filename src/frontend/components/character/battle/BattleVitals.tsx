'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { SheetArmorClassValue } from '@frontend/components/character/stats/dnd5e/ArmorClassValue';
import { RollTile } from '@frontend/components/rolls/RollTile';
import type { Roller } from '@frontend/components/rolls/roll-request';
import { HealthBar } from '@frontend/components/ui/health-bar';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/**
 * The numbers asked for in a fight, read only, with the same values the Status shows (no new
 * calculation): hit points, armor class and speed as plain text, initiative as the one that rolls.
 */
export function BattleVitals({ roller }: { roller: Roller }) {
  const t = useTranslations('combatStats');
  const tRolls = useTranslations('rolls');
  const character = useLoadedCharacter();
  const format = useFormatter();
  const temp = character.hpTemp ?? 0;
  const initiative = tRolls('what.initiative');

  const plain = [
    {
      name: t('hitPointsShort'),
      value: (
        <>
          {character.hpCurrent}/{character.hpMax}
          {temp > 0 && <span className="text-warning-flare"> +{temp}</span>}
        </>
      ),
    },
    { name: t('armorClass'), value: <SheetArmorClassValue /> },
    {
      name: t('speed'),
      value: `${format.number(character.speed ?? 9)} ${t('speedUnit')}`,
    },
  ];

  return (
    <section aria-label={tRolls('battle.vitals')} className="flex flex-col gap-3">
      <HealthBar current={character.hpCurrent} max={character.hpMax || 1} temp={temp} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <dl className="flex flex-1 flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
          {plain.map(({ name, value }) => (
            <div key={name} className="flex items-baseline gap-1.5">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="font-mono font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <RollTile
          label={initiative}
          value={signed(character.initiative ?? 0)}
          press={{ what: 'initiative', title: initiative }}
          roller={roller}
          usesMode
          className="w-auto"
        />
      </div>
    </section>
  );
}
