'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { cn } from '@frontend/lib/utils';

export type D20Mode = 'normal' | 'advantage' | 'disadvantage';

const MODES: readonly D20Mode[] = ['normal', 'advantage', 'disadvantage'];

/**
 * How the next d20 roll is made (plan of #366, decision 11): normal, advantage or disadvantage,
 * for the next check, save, initiative, attack or free roll with a d20; the Battle sets it back to
 * normal after the roll that used it. Without a d20 to roll (`disabledReason`), it says why.
 */
export function RollModePicker({
  value,
  onChange,
  disabledReason,
}: {
  value: D20Mode;
  onChange: (mode: D20Mode) => void;
  disabledReason?: string | null;
}) {
  const t = useTranslations('rolls.battle');
  const name = useId();
  const reasonId = useId();
  const disabled = !!disabledReason;

  return (
    <fieldset
      className="flex flex-col gap-1"
      disabled={disabled}
      aria-describedby={disabled ? reasonId : undefined}
    >
      <legend className="text-label text-muted-foreground mb-1">{t('modeLegend')}</legend>
      <div className="flex flex-wrap gap-2">
        {MODES.map((mode) => {
          const checked = value === mode;
          return (
            <label
              key={mode}
              className={cn(
                'border-border has-focus-visible:ring-ring flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm has-focus-visible:ring-2',
                checked && 'border-character bg-character-surface',
                disabled && 'cursor-not-allowed opacity-60',
              )}
            >
              <input
                type="radio"
                name={name}
                value={mode}
                checked={checked}
                onChange={() => onChange(mode)}
                className="accent-character-flare size-4"
              />
              {t(`modes.${mode}`)}
            </label>
          );
        })}
      </div>
      {disabled && (
        <p id={reasonId} className="text-caption text-muted-foreground">
          {disabledReason}
        </p>
      )}
    </fieldset>
  );
}
