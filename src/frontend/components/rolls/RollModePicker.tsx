'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import type { D20Mode } from './roll-request';

const MODES: readonly D20Mode[] = ['disadvantage', 'normal', 'advantage'];

/**
 * How the next d20 is rolled, chosen before rolling. It is spent by the first roll with one d20
 * that gives a result, and then goes back to normal. Radios: the arrows move it on a keyboard.
 */
export function RollModePicker({
  value,
  onChange,
}: {
  value: D20Mode;
  onChange: (mode: D20Mode) => void;
}) {
  const t = useTranslations('rolls.battle');
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t('modeLegend')}</legend>
      <div className="border-border bg-card grid grid-cols-3 rounded-lg border p-1">
        {MODES.map((mode) => (
          <label
            key={mode}
            className="text-muted-foreground has-checked:bg-character-surface has-checked:text-foreground has-checked:ring-character-flare has-focus-visible:outline-ring relative flex min-h-11 cursor-pointer items-center justify-center rounded-md px-1 text-sm has-checked:font-semibold has-checked:ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 max-[22rem]:text-xs"
          >
            <input
              type="radio"
              className="absolute inset-0 cursor-pointer appearance-none rounded-md outline-none"
              name={name}
              value={mode}
              checked={value === mode}
              onChange={() => onChange(mode)}
            />
            {t(`modes.${mode}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
