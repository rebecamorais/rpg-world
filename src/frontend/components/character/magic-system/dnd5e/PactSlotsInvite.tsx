'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { SheetChangedNotice } from '@frontend/components/character/sheet/SheetChangedNotice';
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
  const { pact, row, blocked, conflict, busy, separate, keep } = usePactSeparation();
  const [answering, setAnswering] = useState<'separate' | 'keep' | null>(null);
  const undecided = pact?.undecided === true;

  // While it saves the buttons are off, and the answer takes the notice away: either way the focus
  // would be lost. It goes to the slots, or back to what can be pressed here when it didn't save
  const notice = useRef<HTMLElement>(null);
  const answered = useRef(false);
  useEffect(() => {
    if (busy || !answered.current) return;
    if (!focusIsLost()) {
      if (!undecided) answered.current = false;
      return;
    }
    const slots = document.getElementById('sheet-spell-slots');
    const target = undecided
      ? notice.current?.querySelector<HTMLElement>('button:not(:disabled)')
      : (slots?.querySelector<HTMLElement>('[data-rest-focus] button') ??
        slots?.querySelector<HTMLElement>('button'));
    if (!target) return;
    answered.current = false;
    target.focus();
  }, [undecided, busy, conflict]);

  if (!pact || !undecided) return null;
  const { spellLevel: level, classMax } = pact;
  const answer = (choice: 'separate' | 'keep') => async () => {
    answered.current = true;
    setAnswering(choice);
    await (choice === 'separate' ? separate : keep)();
    setAnswering(null);
  };
  const off = blocked || conflict || busy;

  return (
    <section
      ref={notice}
      aria-labelledby={titleId}
      aria-busy={busy}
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
      {conflict ? (
        <SheetChangedNotice id={hintId} onReload={() => (answered.current = true)} />
      ) : (
        <p id={hintId} className="text-caption text-muted-foreground">
          {t(blocked ? 'pactBlocked' : 'pactInviteLater')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="character"
          size="sm"
          disabled={off}
          loading={answering === 'separate'}
          aria-describedby={hintId}
          className="pointer-coarse:h-11"
          onClick={answer('separate')}
        >
          {t('pactSeparate')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={off}
          loading={answering === 'keep'}
          aria-describedby={hintId}
          className="pointer-coarse:h-11"
          onClick={answer('keep')}
        >
          {t('pactKeep')}
        </Button>
      </div>
    </section>
  );
}
