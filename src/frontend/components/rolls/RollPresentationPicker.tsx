'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { PRESENTATIONS } from '@frontend/lib/rolls/roll-presentation';

import type { RollSession } from './RollSession';

/** How this person's rolls appear, everywhere they roll. */
export function RollPresentationPicker({ look, stage }: Pick<RollSession, 'look' | 'stage'>) {
  const t = useTranslations('rolls.look');
  const name = useId();
  return (
    <fieldset disabled={look.reduced} className="flex flex-col gap-1">
      <legend className="text-label text-muted-foreground mb-1">{t('legend')}</legend>
      {PRESENTATIONS.map((value) => (
        <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="radio"
            name={name}
            value={value}
            checked={look.presentation === value}
            onChange={() => look.choose(value)}
            className="accent-character-flare size-4"
          />
          <span>
            {t(`${value}.name`)}{' '}
            <span className="text-muted-foreground">{t(`${value}.description`)}</span>
          </span>
        </label>
      ))}
      {look.chosen === 'immersive' && !look.reduced && stage.status === 'unavailable' && (
        <p role="status" className="text-caption text-warning-flare">
          {t('unavailable')}
        </p>
      )}
      {look.reduced && <p className="text-caption text-muted-foreground">{t('reduced')}</p>}
    </fieldset>
  );
}
