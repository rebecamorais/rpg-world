'use client';

import { useEffect, useId, useRef } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { focusIsLost } from '@frontend/hooks/useFocusAfterRemove';

import { usePactSeparation } from './usePactSlots';

/**
 * Offered to a sheet from before pact slots had a row of their own (FICHA-5): everything stays in
 * the ordinary slots until the player says so here, and it says first what it would move. Both
 * answers hold: either one takes the notice away, and the magic settings change it later.
 */
export function PactSlotsInvite() {
  const t = useTranslations('magicSystem');
  const titleId = useId();
  const hintId = useId();
  const { pact, row, blocked, separate, keep } = usePactSeparation();
  const undecided = pact?.undecided === true;

  // The answer takes the notice, and the button that had the focus, away: the focus goes to the slots
  const answered = useRef(false);
  useEffect(() => {
    if (undecided || !answered.current) return;
    answered.current = false;
    if (!focusIsLost()) return;
    const card = document.getElementById('sheet-spell-slots');
    (
      card?.querySelector<HTMLElement>('[data-rest-focus] button') ??
      card?.querySelector<HTMLElement>('button')
    )?.focus();
  }, [undecided]);

  if (!pact || !undecided) return null;
  const { spellLevel: level, classMax } = pact;
  const answer = (action: () => Promise<void>) => () => {
    answered.current = true;
    void action();
  };

  return (
    <section
      aria-labelledby={titleId}
      className="border-info-muted bg-info-surface mt-6 flex flex-col gap-2 rounded-md border px-4 py-3"
    >
      <h3 id={titleId} className="text-info-flare text-sm font-medium">
        {t('pactInviteTitle')}
      </h3>
      <p className="text-sm">
        {t('pactInviteText')}{' '}
        {row
          ? t('pactInviteRow', { level, available: row.max - row.used, max: row.max })
          : t('pactInviteNoRow', { level, max: classMax })}
      </p>
      <p id={hintId} className="text-caption text-muted-foreground">
        {t(blocked ? 'pactBlocked' : 'pactInviteLater')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="character"
          size="sm"
          disabled={blocked}
          aria-describedby={hintId}
          className="pointer-coarse:h-11"
          onClick={answer(separate)}
        >
          {t('pactSeparate')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={blocked}
          aria-describedby={hintId}
          className="pointer-coarse:h-11"
          onClick={answer(keep)}
        >
          {t('pactKeep')}
        </Button>
      </div>
    </section>
  );
}
