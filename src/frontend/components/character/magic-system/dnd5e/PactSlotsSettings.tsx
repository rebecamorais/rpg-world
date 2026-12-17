'use client';

import { useEffect, useId, useRef } from 'react';

import { useTranslations } from 'next-intl';

import { SheetChangedNotice } from '@frontend/components/character/sheet/SheetChangedNotice';
import { Button } from '@frontend/components/ui/button';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { useCharacterActions } from '@frontend/context/CharacterContext';
import { focusIsLost } from '@frontend/hooks/useFocusAfterRemove';

import { setPactMax } from '@shared/systems/dnd5e/pact-slots';

import { usePactSeparation, usePactSlots } from './usePactSlots';

/**
 * The pact slots in the magic settings: their maximum, the class's unless the player sets another
 * (in the sheet's draft, like the ordinary ones), and moving them to their own row or back.
 */
export function PactSlotsSettings() {
  const t = useTranslations('magicSystem');
  const hintId = useId();
  const { update } = useCharacterActions();
  const { pact, content } = usePactSlots();
  const { blocked, conflict, busy, separate, rejoin } = usePactSeparation();

  // The button is off while it saves: the focus comes back to it, or to Reload after a conflict
  const actions = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (busy || !moved.current || !focusIsLost()) return;
    const target = actions.current?.querySelector<HTMLElement>('button:not(:disabled)');
    if (!target) return;
    moved.current = false;
    target.focus();
  }, [busy, conflict]);

  if (!pact) return null;

  return (
    <div className="border-border mb-4 flex flex-col gap-2 border-b pr-2 pb-4">
      {pact.separate ? (
        <>
          <NumberStepper
            label={t('pactCapacity', { level: pact.spellLevel })}
            value={pact.max}
            onChange={(max) => update(setPactMax(content, max))}
          />
          {pact.manualMax && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start pointer-coarse:h-11"
              onClick={() => update(setPactMax(content, undefined))}
            >
              {t('pactFollow', { count: pact.classMax })}
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm">{t('pactTogetherText')}</p>
      )}
      <div ref={actions} className="flex flex-col gap-2">
        {conflict && <SheetChangedNotice id={hintId} onReload={() => (moved.current = true)} />}
        <Button
          variant="outline"
          size="sm"
          disabled={blocked || conflict}
          loading={busy}
          aria-describedby={blocked || conflict ? hintId : undefined}
          className="self-start pointer-coarse:h-11"
          onClick={() => {
            moved.current = true;
            void (pact.separate ? rejoin() : separate());
          }}
        >
          {t(pact.separate ? 'pactRejoin' : 'pactSeparate')}
        </Button>
      </div>
      {blocked && (
        <p id={hintId} className="text-caption text-muted-foreground">
          {t('pactBlocked')}
        </p>
      )}
    </div>
  );
}
