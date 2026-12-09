'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';
import type { RollTargetView } from '@frontend/hooks/useRollTargets';
import type { RollTargetChoice } from '@frontend/lib/rolls/roll-target';
import { cn } from '@frontend/lib/utils';

/**
 * Where the next roll goes: only for me, or one of the parties the server lists (plan of #366,
 * decision 7). Shown only when there is a party to choose; the choice in force is always said,
 * and the last party chosen is only a suggestion ("last time"), never marked by itself.
 */
export function RollTargetPicker({
  targets,
  value,
  onChange,
  suggestion,
  live,
  removedFrom,
}: {
  targets: readonly RollTargetView[];
  value: RollTargetChoice;
  onChange: (value: RollTargetChoice) => void;
  /** The party chosen last time, while still listed. */
  suggestion: string | null;
  /** Whether the marked party's channel is connected. */
  live: boolean;
  /** The name of a party the person was just taken out of. */
  removedFrom: string | null;
}) {
  const t = useTranslations('rolls.target');
  const name = useId();
  const nameOf = (partyId: string | null) => targets.find((p) => p.partyId === partyId)?.name;
  const marked = value === 'self' ? null : nameOf(value);

  return (
    <div className="flex flex-col gap-2">
      {targets.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-label text-muted-foreground mb-1">{t('legend')}</legend>
          <div className="flex flex-wrap gap-2">
            {[{ partyId: 'self', name: t('self'), combat: false }, ...targets].map((option) => {
              const checked = value === option.partyId;
              return (
                <label
                  key={option.partyId}
                  className={cn(
                    'border-border has-focus-visible:ring-ring flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm has-focus-visible:ring-2',
                    checked && 'border-character bg-character-surface',
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    value={option.partyId}
                    checked={checked}
                    onChange={() => onChange(option.partyId)}
                    className="accent-character-flare size-4"
                  />
                  <span>{option.name}</span>
                  {option.combat && (
                    <span className="text-caption text-muted-foreground">{t('combat')}</span>
                  )}
                </label>
              );
            })}
          </div>
          {suggestion && suggestion !== value && (
            <p className="text-caption text-muted-foreground">
              {t('lastTime', { name: nameOf(suggestion) ?? '' })}
            </p>
          )}
        </fieldset>
      )}
      <p className="text-caption flex items-center gap-1.5" data-testid="roll-target">
        <AppIcon name={marked ? 'Users' : 'User'} size={14} aria-hidden="true" />
        {marked ? t('toParty', { name: marked }) : t('toSelf')}
      </p>
      {marked && !live && (
        <p role="status" className="text-caption text-warning-flare">
          {t('offline')}
        </p>
      )}
      {removedFrom && (
        <p role="status" className="text-caption text-warning-flare">
          {t('removed', { name: removedFrom })}
        </p>
      )}
    </div>
  );
}
