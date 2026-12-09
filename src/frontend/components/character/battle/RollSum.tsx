'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@frontend/lib/utils';

import type { RollResult } from '@shared/dice/roll';

type Part = RollResult['parts'][number];

const signOf = (sign: 1 | -1, first: boolean) => (sign < 0 ? '− ' : first ? '' : '+ ');

/**
 * Each part of a roll, translated (plan of #366, decision 12): the dice with every face rolled and,
 * on a doubled d20, which one counts; a raised d20 as `7→10 (Reliable Talent)`; the tags by their
 * names; the plain numbers as "from the formula".
 */
export function RollSum({ parts }: { parts: readonly Part[] }) {
  const t = useTranslations('rolls.result');
  const tRoot = useTranslations();
  const labelOf = (label: string, tag: string) =>
    tRoot.has(label as never) ? tRoot(label as never) : tag;

  return (
    <ul className="flex flex-col gap-1 text-sm" data-testid="roll-sum">
      {parts.map((part, index) => {
        const sign = signOf(part.sign, index === 0);
        if (part.kind === 'number') {
          return (
            <li key={index} className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('fromFormula')}</span>
              <span className="font-mono tabular-nums">
                {sign}
                {part.value}
              </span>
            </li>
          );
        }
        if (part.kind === 'tag') {
          return (
            <li key={index} className="flex justify-between gap-3">
              <span className="text-muted-foreground">{labelOf(part.label, part.tag)}</span>
              <span className="font-mono tabular-nums">
                {sign}
                {part.value}
              </span>
            </li>
          );
        }
        const principal = part.principal;
        const minimum = principal?.minimum;
        const doubled = !!principal && part.rolls.length > 1;
        const showSubtotal = !principal && part.rolls.length > 1;
        return (
          <li key={index} className="flex justify-between gap-3">
            <span className="text-muted-foreground font-mono">
              {part.count}d{part.faces}
            </span>
            <span className="flex flex-wrap justify-end gap-1.5 font-mono tabular-nums">
              {sign}
              {part.rolls.map((face, i) => {
                const kept = doubled && principal.kept === i;
                const dropped = doubled && principal.kept !== i;
                return (
                  <span
                    key={i}
                    className={cn(
                      kept && 'font-bold',
                      dropped && 'text-muted-foreground line-through',
                    )}
                  >
                    {minimum && (!principal || principal.kept === i)
                      ? `${minimum.from}→${minimum.to}`
                      : face}
                    {kept && <span className="sr-only"> ({t('kept')})</span>}
                  </span>
                );
              })}
              {minimum && (
                <span className="text-muted-foreground font-sans">
                  (
                  {t.has(`rules.${minimum.reason}` as never)
                    ? t(`rules.${minimum.reason}` as never)
                    : minimum.reason}
                  )
                </span>
              )}
              {showSubtotal && <span className="text-muted-foreground">= {part.subtotal}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
