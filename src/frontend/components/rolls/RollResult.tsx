'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { cn } from '@frontend/lib/utils';

import { FlatDie } from './FlatDie';
import { RollSum } from './RollSum';
import { RollWarnings } from './RollWarnings';

/** A roll as the screen shows it: an official answer, or one made in this browser. */
export type ShownRoll = Pick<
  HistoryEntry,
  | 'mode'
  | 'parts'
  | 'markers'
  | 'displayTotal'
  | 'warnings'
  | 'published'
  | 'local'
  | 'partyId'
  | 'critRange'
  | 'hidden'
  | 'revealed'
>;

/** The text to paste where the roll didn't arrive: "Stealth: 17 = 1d20 (15) + 2". */
function plainText(title: string, roll: ShownRoll) {
  const parts = roll.parts
    .map((part, index) => {
      const sign = part.sign < 0 ? '- ' : index === 0 ? '' : '+ ';
      if (part.kind === 'dice')
        return `${sign}${part.count}d${part.faces} (${part.rolls.join(', ')})`;
      return `${sign}${part.value}`;
    })
    .join(' ');
  return `${title}: ${roll.displayTotal} = ${parts}`;
}

/** The dice as they fell, drawn: the sum beside them says the same in text. */
function Dice({ roll }: { roll: ShownRoll }) {
  const dice = roll.parts.flatMap((part) =>
    part.kind === 'dice'
      ? part.rolls.map((value, i) => ({
          faces: part.faces,
          value,
          dropped: part.principal !== undefined && part.principal.kept !== i,
          counts: part.principal?.kept === i,
        }))
      : [],
  );
  if (dice.length === 0 || dice.length > 8) return null;
  const small = dice.length > 2;
  const choice = dice.some((die) => die.dropped);
  return (
    <span className={cn('flex shrink-0 flex-wrap gap-1', small && 'max-w-32')} aria-hidden="true">
      {dice.map(({ counts, ...die }, i) => (
        <FlatDie
          key={i}
          {...die}
          size={small ? 'sm' : 'md'}
          kept={counts && choice}
          tone={
            counts && roll.markers?.natural20
              ? 'good'
              : counts && roll.markers?.natural1
                ? 'bad'
                : undefined
          }
        />
      ))}
    </span>
  );
}

/**
 * The result of a roll: what was rolled, the dice, the sum and the total, a natural 20 or 1 and
 * the critical said in words (never color alone), the "not applied" warnings, and what went wrong
 * on the way to the table. What can be done next comes as `children`.
 */
export function RollResult({
  title,
  roll,
  children,
}: {
  /** What was rolled, as the screen names it. */
  title: string;
  roll: ShownRoll;
  children?: React.ReactNode;
}) {
  const t = useTranslations('rolls.result');
  const [copied, setCopied] = useState(false);
  const { markers } = roll;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plainText(title, roll));
      setCopied(true);
    } catch {
      // Without the clipboard the text is still on screen to select
    }
  };

  return (
    <div className="flex flex-col gap-3" data-testid="roll-result">
      <div className="flex min-h-16 items-center gap-3">
        <Dice roll={roll} />
        <div className="min-w-0 flex-1">
          <h2 className="text-heading font-sans wrap-anywhere">
            {title}
            {roll.mode !== 'normal' && (
              <span className="text-muted-foreground text-sm font-normal">
                {' '}
                {t(`modes.${roll.mode}`)}
              </span>
            )}
          </h2>
          <RollSum parts={roll.parts} />
          {markers?.critical ? (
            <p className="text-success-flare text-sm font-semibold">{t('critical')}</p>
          ) : markers?.natural20 ? (
            <p className="text-success-flare text-sm font-semibold">{t('natural20')}</p>
          ) : markers?.natural1 ? (
            <p className="text-danger-flare text-sm font-semibold">{t('natural1')}</p>
          ) : null}
          {roll.critRange && (
            <p className="text-caption text-muted-foreground">
              {t('critRange', {
                from: roll.critRange.from,
                rule: t.has(`rules.${roll.critRange.rule}` as never)
                  ? t(`rules.${roll.critRange.rule}` as never)
                  : roll.critRange.rule,
              })}
            </p>
          )}
        </div>
        <p className="text-foreground font-mono text-5xl font-bold tabular-nums">
          <span className="sr-only">{t('total')} </span>
          <span data-testid="roll-total">{roll.displayTotal}</span>
        </p>
      </div>
      <RollWarnings warnings={roll.warnings ?? []} />
      {roll.local && (
        <p className="text-caption text-warning-flare flex items-center gap-1.5">
          <AppIcon name="TriangleAlert" size={14} aria-hidden="true" />
          {t('local')}
        </p>
      )}
      {roll.hidden && !roll.revealed && (
        <p className="text-caption text-muted-foreground flex items-center gap-1.5">
          <AppIcon name="EyeOff" size={14} aria-hidden="true" />
          {t('hidden')}
        </p>
      )}
      {roll.published === false && roll.partyId && !roll.hidden && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-caption text-warning-flare">{t('notPublished')}</p>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            <AppIcon name={copied ? 'Check' : 'Copy'} aria-hidden="true" />
            {copied ? t('copied') : t('copy')}
          </Button>
        </div>
      )}
      {children}
    </div>
  );
}
