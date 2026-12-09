'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { cn } from '@frontend/lib/utils';

import { RollSum } from './RollSum';
import { RollWarnings } from './RollWarnings';

/** A roll as the panel shows it: an official answer, or one made in this browser. */
export type ShownRoll = Pick<
  HistoryEntry,
  | 'what'
  | 'type'
  | 'mode'
  | 'parts'
  | 'markers'
  | 'total'
  | 'displayTotal'
  | 'warnings'
  | 'published'
  | 'local'
  | 'critRange'
>;

/** What the last roll came to: a result, or why there is none. */
export type PanelOutcome =
  | { kind: 'roll'; roll: ShownRoll }
  /** No answer: network down or a server failure. The person may roll locally. */
  | { kind: 'failed' }
  /** No answer in time: the server may have rolled and sent it to the party. */
  | { kind: 'unknown' }
  /** A 4xx: a refusal, not a failure; nothing local is offered. */
  | { kind: 'refused'; code: string; retryAfter?: number };

/** The text to paste where the roll didn't arrive: "Stealth: 17 (1d20 15 + 2)". */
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

/**
 * The result of a roll (plan of #366, decision 12): the total in large type, the sum, the
 * natural 20 or 1 and the critical said in words (never color alone), the "not applied" warnings,
 * and what happened on the way: not at the table, local, failed, refused.
 */
export function RollResultPanel({
  title,
  outcome,
  onRollLocally,
  renderTitle = (text) => <h2 className="text-title">{text}</h2>,
  children,
}: {
  /** What was rolled, as the screen names it. */
  title: string;
  /** The heading: a dialog's own title where the panel is a dialog. */
  renderTitle?: (title: string) => React.ReactNode;
  outcome: PanelOutcome;
  /** Rolls in this browser; only after the person asks, only after a failure. */
  onRollLocally?: () => void;
  /** What can be done with an official result (apply the initiative to the combat). */
  children?: React.ReactNode;
}) {
  const t = useTranslations('rolls.result');
  const { getMessage } = useErrorMessage();
  const [copied, setCopied] = useState(false);

  if (outcome.kind !== 'roll') {
    return (
      <div className="flex flex-col gap-3" data-testid="roll-result">
        {renderTitle(title)}
        {outcome.kind === 'refused' ? (
          <p role="alert" className="text-danger-flare text-sm">
            {getMessage(outcome.code)}
            {outcome.retryAfter !== undefined &&
              ` ${t('retryAfter', { seconds: outcome.retryAfter })}`}
          </p>
        ) : (
          <>
            <p role="alert" className="text-warning-flare text-sm">
              {t(outcome.kind)}
            </p>
            {onRollLocally && (
              <Button
                type="button"
                variant="outline"
                className="self-start"
                onClick={onRollLocally}
              >
                <AppIcon name="Dices" aria-hidden="true" />
                {t('rollLocally')}
              </Button>
            )}
          </>
        )}
      </div>
    );
  }

  const { roll } = outcome;
  const markers = roll.markers;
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
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pr-8">
        {renderTitle(title)}
        {roll.mode !== 'normal' && (
          <span className="text-caption text-muted-foreground">{t(`modes.${roll.mode}`)}</span>
        )}
      </div>
      <p className="flex items-baseline gap-3">
        <span className="sr-only">{t('total')}</span>
        <span
          className="text-foreground motion-safe:animate-in motion-safe:zoom-in-95 font-mono text-5xl font-bold tabular-nums"
          data-testid="roll-total"
        >
          {roll.displayTotal}
        </span>
        {markers?.critical ? (
          <span className="text-success-flare text-sm font-semibold">{t('critical')}</span>
        ) : markers?.natural20 ? (
          <span className="text-success-flare text-sm font-semibold">{t('natural20')}</span>
        ) : markers?.natural1 ? (
          <span className="text-danger-flare text-sm font-semibold">{t('natural1')}</span>
        ) : null}
      </p>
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
      <details className="group">
        <summary className="focus-ring text-character-flare cursor-pointer rounded-sm text-sm">
          {t('showSum')}
        </summary>
        <div className="pt-2">
          <RollSum parts={roll.parts} />
        </div>
      </details>
      <RollWarnings warnings={roll.warnings ?? []} />
      {roll.local && (
        <p className={cn('text-caption text-warning-flare flex items-center gap-1.5')}>
          <AppIcon name="TriangleAlert" size={14} aria-hidden="true" />
          {t('local')}
        </p>
      )}
      {roll.published === false && (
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
