'use client';

import { Fragment } from 'react';

import { useTranslations } from 'next-intl';

import { cn } from '@frontend/lib/utils';

import type { RollResult } from '@shared/dice/roll';

type Part = RollResult['parts'][number];
type DicePart = Extract<Part, { kind: 'dice' }>;

/** Past this many dice, only what they add up to. */
const MOST_FACES = 12;

/** The faces: on a doubled d20 which one counts, and a raised one as `7→10 (Reliable Talent)`. */
function Faces({ part }: { part: DicePart }) {
  const t = useTranslations('rolls.result');
  const { principal } = part;
  if (!principal) {
    if (part.rolls.length > MOST_FACES) return `${part.count}d${part.faces} (${part.subtotal})`;
    const text = part.rolls.join(' + ');
    return part.sign < 0 && part.rolls.length > 1 ? `(${text})` : text;
  }
  const { minimum } = principal;
  return (
    <>
      {part.rolls.map((face, i) => {
        const counts = principal.kept === i;
        return (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span
              className={cn(
                counts ? part.rolls.length > 1 && 'text-foreground font-semibold' : 'line-through',
              )}
            >
              {counts && minimum ? `${minimum.from}→${minimum.to}` : face}
              {part.rolls.length > 1 && (
                <span className="sr-only"> ({counts ? t('kept') : t('dropped')})</span>
              )}
            </span>
          </Fragment>
        );
      })}
      {minimum &&
        ` (${
          t.has(`rules.${minimum.reason}` as never)
            ? t(`rules.${minimum.reason}` as never)
            : minimum.reason
        })`}
    </>
  );
}

/** Where the total came from, always in sight: "~2~ 11 + 4 Intelligence + 3 Proficiency". */
export function RollSum({ parts }: { parts: readonly Part[] }) {
  const tRoot = useTranslations();
  return (
    <p className="text-muted-foreground text-sm tabular-nums" data-testid="roll-sum">
      {parts.map((part, index) => {
        // A negative tag is taken away, instead of "+ -1"
        const negative = part.kind === 'tag' ? part.sign * part.value < 0 : part.sign < 0;
        const sign = negative ? '− ' : index === 0 ? '' : '+ ';
        return (
          <span key={index}>
            {index > 0 && ' '}
            {sign}
            {part.kind === 'dice' && <Faces part={part} />}
            {part.kind === 'number' && part.value}
            {part.kind === 'tag' &&
              `${Math.abs(part.value)} ${tRoot.has(part.label as never) ? tRoot(part.label as never) : part.tag}`}
          </span>
        );
      })}
    </p>
  );
}
