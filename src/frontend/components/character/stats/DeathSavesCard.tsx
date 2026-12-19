'use client';

import { useId, useState } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { SectionCard } from '@frontend/components/ui/section-card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@frontend/components/ui/tooltip';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { setDeathSaves } from '@frontend/lib/character-sheet-updates';
import { cn } from '@frontend/lib/utils';

const MARKS = [0, 1, 2];

// saveNow already showed the error and put the server's marks back on screen
const ignore = () => {};

/**
 * Death saves. At 0 HP (`down`) it is the whole card. With hit points it is one line that opens on a
 * tap, or already open while there are marks: nothing is marked or cleared by itself. `raised`: it
 * is above the rest of the page, so a heal leaves it open, at the same height, until it is hidden.
 * Each mark is play, saved at once (closing the app mid-fight keeps it); clearing them has an
 * Undo.
 */
export function DeathSavesCard({
  down = false,
  raised = false,
}: {
  down?: boolean;
  raised?: boolean;
}) {
  const t = useTranslations('savingThrows');
  const { deathSaves } = useLoadedCharacter();
  const { saveNow } = useCharacterActions();
  const successes = deathSaves?.successes ?? 0;
  const failures = deathSaves?.failures ?? 0;
  const bodyId = useId();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  const marked = successes > 0 || failures > 0;
  // What the person chose, else open while there is a mark. Marking or clearing keeps it open: the
  // card never closes under the finger
  const [chosen, setChosen] = useState<boolean | null>(null);
  // A new fall starts over: what was hidden before it doesn't close the card at the next heal
  if (down && chosen !== null) setChosen(null);
  const open = down || (chosen ?? (marked || raised));

  // Clicking the last marked circle unmarks it; any other sets the count up to it
  const next = (current: number, i: number) => (current === i + 1 ? i : i + 1);

  const mark = (patch: ReturnType<typeof setDeathSaves>) => {
    setChosen(true);
    saveNow(patch).catch(ignore);
  };

  const reset = async () => {
    setChosen(true);
    const before = setDeathSaves(successes, failures);
    try {
      await saveNow(setDeathSaves(0, 0));
    } catch {
      return;
    }
    toast.success(t('deathSavesReset'), {
      action: { label: t('undo'), onClick: () => saveNow(before).catch(ignore) },
    });
  };

  // Nothing to read, and whoever only reads the sheet has nothing to mark
  if (readOnly && !open) return null;

  return (
    <SectionCard className={cn(down && 'border-danger')}>
      <SectionCard.Header className={cn(!open && 'border-b-0')}>
        <SectionCard.Title icon="death-skull" iconVariant="game" hint={t('deathSavesHint')}>
          {t('deathSaves')}
        </SectionCard.Title>
        <SectionCard.Actions className="gap-3">
          {open && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t('resetDeathSaves')}
                  onClick={reset}
                  disabled={!marked}
                  className="text-muted-foreground hover:text-foreground focus-ring touch-target rounded-sm disabled:opacity-40"
                >
                  <AppIcon name="RotateCcw" size={14} aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{t('resetDeathSaves')}</TooltipContent>
            </Tooltip>
          )}
          {!down && !readOnly && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={open}
              aria-controls={bodyId}
              aria-label={t(open ? 'hideDeathSaves' : 'showDeathSaves')}
              onClick={() => setChosen(!open)}
              // No taller than the header without it: a heal shows it, and nothing may move
              className="-my-1"
            >
              {t(open ? 'hide' : 'show')}
            </Button>
          )}
        </SectionCard.Actions>
      </SectionCard.Header>

      <SectionCard.Body id={bodyId} hidden={!open} className="grid grid-cols-2 gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-caption text-success-flare mb-2">{t('successes')}</legend>
          <div className="flex gap-3 pointer-coarse:gap-5">
            {MARKS.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={t('deathSaveSuccess', { count: i + 1 })}
                aria-pressed={successes > i}
                onClick={() => mark(setDeathSaves(next(successes, i), failures))}
                className={cn(
                  'focus-ring touch-target h-5 w-5 rounded-full border-2 transition-colors',
                  successes > i
                    ? 'border-success-flare bg-success shadow-[0_0_12px_var(--success-muted)]'
                    : 'border-success-flare hover:bg-success-surface',
                )}
              />
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-caption text-danger-flare mb-2">{t('failures')}</legend>
          <div className="flex gap-3 pointer-coarse:gap-5">
            {MARKS.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={t('deathSaveFailure', { count: i + 1 })}
                aria-pressed={failures > i}
                onClick={() => mark(setDeathSaves(successes, next(failures, i)))}
                className={cn(
                  'focus-ring touch-target h-5 w-5 rounded-full border-2 transition-colors',
                  failures > i
                    ? 'border-danger-flare bg-danger shadow-[0_0_12px_var(--danger-muted)]'
                    : 'border-danger-flare hover:bg-danger-surface',
                )}
              />
            ))}
          </div>
        </fieldset>
      </SectionCard.Body>
    </SectionCard>
  );
}
