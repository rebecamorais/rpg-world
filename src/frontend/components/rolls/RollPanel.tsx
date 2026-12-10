'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { cn } from '@frontend/lib/utils';

import { FlatDie } from './FlatDie';
import { RollHistoryList } from './RollHistoryList';
import { RollResult } from './RollResult';
import type { RollSession } from './RollSession';
import type { RollRequest } from './roll-request';

type Rolling = Extract<RollSession['state'], { phase: 'rolling' }>;

function RollingView({ rolling, onSkip }: { rolling: Rolling; onSkip: () => void }) {
  const t = useTranslations('rolls.panel');
  const { request, answered, slow, look } = rolling;
  const twice = request.mode === 'advantage' || request.mode === 'disadvantage';
  const body = (
    <>
      {look !== 'instant' && (
        <span className="flex gap-1" aria-hidden="true">
          <FlatDie faces={request.faces ?? 20} rolling />
          {twice && <FlatDie faces={20} rolling />}
        </span>
      )}
      <span className="min-w-0 flex-1 text-left">
        <span className="text-heading block wrap-anywhere">{request.title}</span>
        <span className="text-muted-foreground block text-sm">
          {answered ? t('skip') : slow ? t('slow') : t('rolling')}
        </span>
      </span>
    </>
  );
  const row = 'flex min-h-16 w-full items-center gap-3';
  // Before the answer there is nothing to skip to
  return answered ? (
    <button
      type="button"
      className={cn(row, 'focus-ring cursor-pointer rounded-md')}
      onClick={onSkip}
    >
      {body}
    </button>
  ) : (
    <div className={row}>{body}</div>
  );
}

/**
 * The one place where a person's rolls happen on screen: what is rolling, what it came to, what
 * can follow and what came before. At the bottom on a phone, beside the page on a wide screen; it
 * covers no result, takes no focus and never asks to be closed. Any screen with a roll session can
 * show it: the game's own parts come through the props.
 */
export function RollPanel({
  session,
  header,
  notices,
  labelOf,
  next,
  onRollHere,
}: {
  session: RollSession;
  /** Where rolls go. */
  header: ReactNode;
  notices?: ReactNode;
  /** Names a history entry. */
  labelOf: (entry: HistoryEntry) => string;
  /** What can be done with this result: the attack's damage, the initiative in the combat. */
  next?: (request: RollRequest, roll: HistoryEntry) => ReactNode;
  /** Rolls in this browser; only after the person asks, only when there was no answer. */
  onRollHere: (request: RollRequest) => void;
}) {
  const t = useTranslations('rolls.panel');
  const tResult = useTranslations('rolls.result');
  const tModes = useTranslations('rolls.battle.modes');
  const { getMessage } = useErrorMessage();
  const [open, setOpen] = useState(false);
  const { state, history, mode, controller } = session;
  const shown = state.phase === 'result' ? state.roll : null;
  const earlier = shown
    ? history.entries.filter((entry) => entry.id !== shown.id)
    : history.entries;

  // A button here may go away with the result it belonged to ("Roll damage"): the keyboard then
  // stays in the panel instead of going back to the top of the page. A removed element gives no
  // blur, so `inside` is still true
  const panel = useRef<HTMLElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    if (inside.current && !panel.current?.contains(document.activeElement)) {
      panel.current?.focus({ preventScroll: true });
    }
  }, [state]);

  return (
    <section
      ref={panel}
      tabIndex={-1}
      onFocus={() => (inside.current = true)}
      onBlur={() => (inside.current = false)}
      aria-label={t('label')}
      data-testid="roll-panel"
      data-scroll-pad="roll-panel"
      className="focus-ring border-border bg-popover fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 flex max-h-[55dvh] flex-col gap-2 overflow-y-auto border-t p-3 transition-[left] duration-200 ease-out sm:left-(--sidebar-offset) md:bottom-0 lg:sticky lg:inset-x-auto lg:top-[calc(var(--sticky-top,0px)+1rem)] lg:bottom-auto lg:max-h-[calc(100dvh-var(--sticky-top,0px)-2rem)] lg:rounded-xl lg:border lg:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        {header}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="touch-target shrink-0 lg:hidden"
          aria-expanded={open}
          aria-controls="roll-panel-history"
          onClick={() => setOpen(!open)}
        >
          <AppIcon name="History" aria-hidden="true" />
          {t('history')}
        </Button>
      </div>
      {notices}
      {mode !== 'normal' && (
        <p className="text-character-flare text-sm font-semibold">
          {t('nextMode', { mode: tModes(mode) })}
        </p>
      )}

      <div data-testid="roll-state" data-phase={state.phase}>
        {state.phase === 'idle' && (
          <p className="text-muted-foreground flex min-h-10 items-center text-sm">{t('idle')}</p>
        )}
        {state.phase === 'rolling' && <RollingView rolling={state} onSkip={controller.reveal} />}
        {state.phase === 'result' && (
          <RollResult key={state.roll.id} title={state.request.title} roll={state.roll}>
            {next?.(state.request, state.roll)}
          </RollResult>
        )}
        {state.phase === 'unknown' && (
          <div className="flex flex-col gap-2" data-testid="roll-result">
            <h2 className="text-heading font-sans wrap-anywhere">{state.request.title}</h2>
            <p role="alert" className="text-warning-flare text-sm">
              {state.request.party
                ? tResult('unknownParty', { name: state.request.party.name })
                : tResult('unknownSelf')}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                aria-disabled={state.checking || undefined}
                onClick={() => {
                  if (!state.checking) void controller.check();
                }}
              >
                {state.checking ? tResult('checking') : tResult('check')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-11"
                onClick={() => onRollHere(state.request)}
              >
                {tResult('rollLocally')}
              </Button>
            </div>
          </div>
        )}
        {state.phase === 'refused' && (
          <div className="flex flex-col gap-1" data-testid="roll-result">
            <h2 className="text-heading font-sans wrap-anywhere">{state.request.title}</h2>
            <p role="alert" className="text-danger-flare text-sm">
              {getMessage(state.code)}
              {state.retryAfter !== undefined &&
                ` ${tResult('retryAfter', { seconds: state.retryAfter })}`}
            </p>
          </div>
        )}
      </div>

      <div
        id="roll-panel-history"
        className={cn('border-border border-t pt-3', !open && 'hidden lg:block')}
      >
        <RollHistoryList
          afterShown={shown !== null}
          entries={earlier}
          available={history.available}
          labelOf={labelOf}
        />
      </div>

      {/* One message per roll, with its name, once the number is on screen */}
      <p aria-live="polite" aria-atomic="true" className="sr-only" data-testid="roll-announcer">
        {state.phase === 'result' &&
          tResult('announce', { what: state.request.title, total: state.roll.displayTotal })}
        {state.phase === 'result' && state.roll.markers?.critical && `. ${tResult('critical')}`}
      </p>
    </section>
  );
}
