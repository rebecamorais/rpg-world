'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { HealthBar } from '@frontend/components/ui/health-bar';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';

import { RollButton } from './RollButton';
import type { Roller } from './roll-request';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/**
 * The numbers asked for in a fight, read only, with the same values the Status shows (no new
 * calculation): hit points, armor class, initiative (with its die) and speed.
 */
export function BattleVitals({ roller }: { roller: Roller }) {
  const t = useTranslations('combatStats');
  const tRolls = useTranslations('rolls');
  const character = useLoadedCharacter();
  const format = useFormatter();
  const temp = character.hpTemp ?? 0;
  const initiative = tRolls('what.initiative');

  return (
    <section
      aria-label={tRolls('battle.vitals')}
      className="border-border bg-card flex flex-col gap-3 rounded-xl border p-3"
    >
      <div className="flex flex-col gap-2">
        <p className="flex items-baseline justify-between gap-2">
          <span className="text-label text-danger-flare">{t('hitPointsShort')}</span>
          <span className="text-foreground font-mono text-xl font-bold tabular-nums">
            {character.hpCurrent}
            <span className="text-muted-foreground text-sm"> / {character.hpMax}</span>
            {temp > 0 && <span className="text-warning-flare text-sm"> +{temp}</span>}
          </span>
        </p>
        <HealthBar current={character.hpCurrent} max={character.hpMax || 1} temp={temp} />
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <div className="bg-muted/40 flex flex-col items-center justify-center rounded-md py-1">
          <dt className="text-muted-foreground text-xs">{t('armorClass')}</dt>
          <dd className="font-mono text-base font-bold tabular-nums">{character.ac ?? 0}</dd>
        </div>
        {/* The die sits in the value: a <dl> takes only dt and dd in each group */}
        <div className="bg-muted/40 flex flex-col items-center justify-center rounded-md py-1">
          <dt className="text-muted-foreground text-xs">{t('initiative')}</dt>
          <dd className="flex items-center gap-2 font-mono text-base font-bold tabular-nums">
            {signed(character.initiative ?? 0)}
            <RollButton
              what={initiative}
              mode={roller.mode}
              party={roller.party}
              busy={roller.pending === 'initiative'}
              disabled={roller.pending !== null && roller.pending !== 'initiative'}
              onRoll={(anchor) => roller.roll({ what: 'initiative', title: initiative, anchor })}
            />
          </dd>
        </div>
        <div className="bg-muted/40 flex flex-col items-center justify-center rounded-md py-1">
          <dt className="text-muted-foreground text-xs">{t('speed')}</dt>
          <dd className="font-mono text-base font-bold tabular-nums">
            {format.number(character.speed ?? 9)} {t('speedUnit')}
          </dd>
        </div>
      </dl>
    </section>
  );
}
