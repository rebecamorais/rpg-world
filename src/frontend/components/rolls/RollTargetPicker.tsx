'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frontend/components/ui/select';
import type { RollTargetView } from '@frontend/hooks/useRollTargets';
import type { RollTargetChoice } from '@frontend/lib/rolls/roll-target';

/**
 * Where the next roll goes: only for me, or one of the parties the server lists (plan of #366,
 * decision 7). The choice in force is always in sight; the last party chosen is only a suggestion
 * ("last time"), never picked by itself.
 */
export function RollTargetPicker({
  targets,
  value,
  onChange,
  suggestion,
}: {
  targets: readonly RollTargetView[];
  value: RollTargetChoice;
  onChange: (value: RollTargetChoice) => void;
  /** The party chosen last time, while still listed. */
  suggestion: string | null;
}) {
  const t = useTranslations('rolls.target');
  const labelId = useId();

  if (targets.length === 0) {
    return (
      <p className="flex min-h-8 items-center gap-1.5 text-sm" data-testid="roll-target">
        <AppIcon name="User" size={14} aria-hidden="true" />
        {t('toSelf')}
      </p>
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span id={labelId} className="text-muted-foreground shrink-0 text-sm">
        {t('legend')}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          aria-labelledby={labelId}
          className="h-11 w-auto min-w-0 gap-2 font-semibold"
          data-testid="roll-target"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="self">{t('self')}</SelectItem>
          {targets.map((party) => {
            const notes = [
              party.combat && t('combat'),
              party.partyId === suggestion && party.partyId !== value && t('lastUsed'),
            ].filter(Boolean);
            return (
              <SelectItem key={party.partyId} value={party.partyId}>
                {party.name}
                {notes.length > 0 && ` (${notes.join(', ')})`}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}

/** What the person must know about the table they roll to, without asking. */
export function RollTargetNotices({
  toParty,
  live,
  removedFrom,
}: {
  toParty: boolean;
  /** Whether the marked party's channel is connected. */
  live: boolean;
  /** The name of a party the person was just taken out of. */
  removedFrom: string | null;
}) {
  const t = useTranslations('rolls.target');
  return (
    <>
      {toParty && !live && (
        <p role="status" className="text-caption text-warning-flare">
          {t('offline')}
        </p>
      )}
      {removedFrom && (
        <p role="status" className="text-caption text-warning-flare">
          {t('removed', { name: removedFrom })}
        </p>
      )}
    </>
  );
}
