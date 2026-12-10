'use client';

import { type ReactNode } from 'react';

import { useTranslations } from 'next-intl';

import { cn } from '@frontend/lib/utils';

import type { RollPress, Roller } from './roll-request';

/**
 * A number that rolls: its name and its value in one button. Raised, outlined and in the
 * character's color, so it never reads as one of the plain numbers around it. Its accessible name
 * starts with what is written (speech control), then says what is rolled, how and for whom.
 */
export function RollTile({
  label,
  value,
  valueText = typeof value === 'string' ? value : '',
  press,
  roller,
  usesMode = false,
  highlight = false,
  className,
}: {
  label: string;
  value: ReactNode;
  /** The value in words, when it isn't plain text. */
  valueText?: string;
  press: RollPress;
  roller: Roller;
  /** Whether advantage and disadvantage apply: it rolls exactly one d20. */
  usesMode?: boolean;
  /** Drawn as a critical. */
  highlight?: boolean;
  className?: string;
}) {
  const t = useTranslations('rolls.battle');
  const mode = press.mode ?? (usesMode ? roller.mode : 'normal');
  const busy = roller.pending === press.what;
  const name = [
    `${label} ${valueText},`,
    press.title === label ? t('rollThis') : t('roll', { what: press.title }),
    mode !== 'normal' && t(`withMode.${mode}`),
    roller.hidden ? t('hiddenRoll') : roller.party && t('forParty', { name: roller.party }),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      aria-label={name}
      aria-busy={busy || undefined}
      onClick={() => roller.roll(press)}
      className={cn(
        'focus-ring border-input bg-secondary hover:border-character-flare hover:bg-character-surface active:bg-character-surface flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left shadow-sm transition-colors motion-safe:active:translate-y-px',
        highlight && 'border-success-flare',
        busy && 'border-character-flare bg-character-surface',
        className,
      )}
    >
      <span className="min-w-0 text-sm">{label}</span>{' '}
      <span
        className={cn(
          'font-mono text-base font-bold whitespace-nowrap tabular-nums',
          highlight ? 'text-success-flare' : 'text-character-flare',
        )}
      >
        {value}
      </span>
    </button>
  );
}
