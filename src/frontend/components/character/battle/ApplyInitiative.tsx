'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { useEncounter } from '@frontend/hooks/useEncounter';

const MIN = -10;
const MAX = 99;

/**
 * "Apply to the combat" on an official initiative roll sent to a party whose combat has this
 * character (plan of #366, decision 15). The player writes it on their own row; the GM on the NPC's
 * row, choosing by name when the sheet has several participants, never all at once. The number is
 * the server's total; the write uses the permission each one already has.
 */
export function ApplyInitiative({
  partyId,
  characterId,
  total,
}: {
  partyId: string;
  characterId: string;
  total: number;
}) {
  const t = useTranslations('rolls.apply');
  const { encounter, setMyInitiative, updateParticipant } = useEncounter(partyId);
  const [applied, setApplied] = useState<string | null>(null);

  if (!encounter) return null;
  const rows =
    encounter.role === 'player'
      ? encounter.turns
          .filter((turn) => turn.isMine && turn.characterId === characterId)
          .map((turn) => ({ id: turn.participantId, name: turn.name ?? '' }))
      : encounter.rows
          .filter((row) => row.characterId === characterId)
          .map((row) => ({ id: row.participantId, name: row.name }));
  if (rows.length === 0) return null;

  const outOfRange = total < MIN || total > MAX;
  const apply = (participantId: string) => {
    const done = { onSuccess: () => setApplied(participantId) };
    if (encounter.role === 'player') {
      setMyInitiative.mutate({ participantId, initiative: total }, done);
    } else {
      updateParticipant.mutate({ participantId, initiative: total }, done);
    }
  };
  const busy = setMyInitiative.isPending || updateParticipant.isPending;

  return (
    <div className="flex flex-col gap-2" data-testid="apply-initiative">
      {rows.length === 1 ? (
        <Button
          type="button"
          variant="character"
          className="self-start"
          disabled={outOfRange || busy}
          aria-describedby={outOfRange ? 'apply-initiative-range' : undefined}
          onClick={() => apply(rows[0].id)}
        >
          <AppIcon name={applied ? 'Check' : 'Swords'} aria-hidden="true" />
          {applied ? t('applied', { value: total }) : t('button')}
        </Button>
      ) : (
        <fieldset className="flex flex-col gap-1" disabled={outOfRange || busy}>
          <legend className="text-label text-muted-foreground mb-1">{t('choose')}</legend>
          <div className="flex flex-wrap gap-2">
            {rows.map((row) => (
              <Button
                key={row.id}
                type="button"
                variant="outline"
                size="sm"
                aria-describedby={outOfRange ? 'apply-initiative-range' : undefined}
                onClick={() => apply(row.id)}
              >
                {applied === row.id && <AppIcon name="Check" aria-hidden="true" />}
                {row.name}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      {outOfRange && (
        <p id="apply-initiative-range" className="text-caption text-muted-foreground">
          {t('outOfRange')}
        </p>
      )}
    </div>
  );
}
