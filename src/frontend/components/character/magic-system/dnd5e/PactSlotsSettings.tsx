'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { useCharacterActions } from '@frontend/context/CharacterContext';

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
  const { blocked, separate, rejoin } = usePactSeparation();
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
      <Button
        variant="outline"
        size="sm"
        disabled={blocked}
        aria-describedby={blocked ? hintId : undefined}
        className="self-start pointer-coarse:h-11"
        onClick={() => void (pact.separate ? rejoin() : separate())}
      >
        {t(pact.separate ? 'pactRejoin' : 'pactSeparate')}
      </Button>
      {blocked && (
        <p id={hintId} className="text-caption text-muted-foreground">
          {t('pactBlocked')}
        </p>
      )}
    </div>
  );
}
