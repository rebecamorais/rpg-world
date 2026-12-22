'use client';

import {
  type CSSProperties,
  Component,
  type ReactNode,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@frontend/components/ui/sheet';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { cn } from '@frontend/lib/utils';

import { FlatDie } from './FlatDie';
import { RevealRoll } from './RevealRoll';
import { RollHistoryList } from './RollHistoryList';
import { RollResult } from './RollResult';
import type { RollSession } from './RollSession';
import type { RollRequest } from './roll-request';

// Its own download, with three.js behind it, only for who turned the 3D dice on
const DiceTray = lazy(() => import('./dice/DiceTray'));

/** A download that fails takes away the 3D dice, never the panel. */
class TrayBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Rolling = Extract<RollSession['state'], { phase: 'rolling' }>;

function RollingView({ rolling, onSkip }: { rolling: Rolling; onSkip: () => void }) {
  const t = useTranslations('rolls.panel');
  const { request, answered, slow, look } = rolling;
  const twice = request.mode === 'advantage' || request.mode === 'disadvantage';
  const body = (
    <>
      {look !== 'instant' && (
        <span className="flex gap-1" aria-hidden="true">
          <FlatDie faces={request.dice?.[0]?.faces ?? 20} rolling />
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

/** No answer came: what is known, and the two ways on. Neither asks the server to roll again. */
function UnknownView({
  request,
  checking,
  onCheck,
  onRollHere,
}: {
  request: RollRequest;
  checking: boolean;
  onCheck: () => void;
  onRollHere: () => void;
}) {
  const t = useTranslations('rolls.result');
  const [looked, setLooked] = useState(false);
  return (
    <div className="flex flex-col gap-2" data-testid="roll-result">
      <h2 className="text-heading font-sans wrap-anywhere">{request.title}</h2>
      <p role="alert" className="text-warning-flare text-sm">
        {request.hidden
          ? t('unknownHidden')
          : request.party
            ? t('unknownParty', { name: request.party.name })
            : t('unknownSelf')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          aria-disabled={checking || undefined}
          onClick={() => {
            if (checking) return;
            setLooked(true);
            onCheck();
          }}
        >
          {checking ? t('checking') : t('check')}
        </Button>
        <Button type="button" variant="ghost" className="h-11" onClick={onRollHere}>
          {t('rollLocally')}
        </Button>
      </div>
      <p role="status" className="text-muted-foreground text-sm empty:hidden">
        {looked && !checking && t('notFound')}
      </p>
    </div>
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
  partyId,
  header,
  notices,
  labelOf,
  next,
  onRollHere,
  idleHint,
  accent,
}: {
  session: RollSession;
  /** The party rolls go to now: only its hidden rolls can be revealed from here. */
  partyId: string | null;
  /** Where rolls go. */
  header: ReactNode;
  notices?: ReactNode;
  /** Names a history entry. */
  labelOf: (entry: HistoryEntry) => string;
  /** What can be done with this result: the attack's damage, the initiative in the combat. */
  next?: (request: RollRequest, roll: HistoryEntry) => ReactNode;
  /** Rolls in this browser; only after the person asks, only when there was no answer. */
  onRollHere: (request: RollRequest) => void;
  /** What to tap before the first roll, when the screen's buttons are not numbers (dice). */
  idleHint?: string;
  /** The character's color, which the history's sheet, outside the page, can't inherit. */
  accent?: CSSProperties;
}) {
  const t = useTranslations('rolls.panel');
  const tResult = useTranslations('rolls.result');
  const tHistory = useTranslations('rolls.history');
  const tModes = useTranslations('rolls.battle.modes');
  const { getMessage } = useErrorMessage();
  const [open, setOpen] = useState(false);
  // Beside the buttons there is room for the history; below that it is a sheet over the page, so
  // only the list scrolls (it used to scroll inside the panel, with the page scrolling behind)
  const beside = useMediaQuery('(min-width: 64rem)') === true;
  // Closed for good, or it would come back by itself when the tablet is turned again
  if (open && beside) setOpen(false);
  const { state, history, mode, controller, look } = session;
  const shown = state.phase === 'result' ? state.roll : null;
  // Another tab of this account hears the roll that is still in the air here, and writes it down
  const rollingId = state.phase === 'rolling' ? state.id : null;
  const landed = history.entries.filter((entry) => !rollingId || entry.requestId !== rollingId);
  const earlier = landed.filter((entry) => entry.id !== shown?.id);

  // What the history learned since the answer: that the total was revealed
  const latest = (entry: HistoryEntry) =>
    history.entries.find(({ id }) => id === entry.id) ?? entry;

  // Without a receipt (the history drops it past its time), the GM can only say the total out loud
  const revealOf = (entry: HistoryEntry, name: string, compact = false) => {
    if (!entry.hidden || entry.local) return null;
    const known = latest(entry);
    // The history is the account's: a reveal at another party would be a surprise to both
    if (!known.revealed && (!known.receipt || known.partyId !== partyId)) return null;
    return (
      <RevealRoll
        key={entry.id}
        entry={known}
        name={name}
        compact={compact}
        onRevealed={history.add}
      />
    );
  };

  // A button here may go away with the result it belonged to ("Roll damage"): the keyboard then
  // stays in the panel instead of going back to the top of the page. A removed element gives no
  // blur, so `inside` is still true
  const panel = useRef<HTMLElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    if (inside.current && !panel.current?.contains(document.activeElement)) {
      panel.current?.focus({ preventScroll: true });
    }
  }, [state]);

  // In a small window the panel is in the page, maybe out of sight: what came of the roll is not
  const { phase } = state;
  useEffect(() => {
    if (phase === 'idle' || phase === 'rolling' || !panel.current) return;
    const { position } = getComputedStyle(panel.current);
    if (position !== 'fixed' && position !== 'sticky') {
      panel.current.scrollIntoView({ block: 'nearest' });
    }
  }, [phase]);

  const historyList = (entries: HistoryEntry[], afterShown: boolean, titled = true) => (
    <RollHistoryList
      titled={titled}
      afterShown={afterShown}
      entries={entries}
      available={history.available}
      labelOf={labelOf}
      actionOf={(entry) => revealOf(entry, labelOf(entry), true)}
    />
  );

  return (
    <>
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
            ref={historyButton}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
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
            <p className="text-muted-foreground flex min-h-10 items-center text-sm">
              {idleHint ?? t('idle')}
            </p>
          )}
          {state.phase === 'rolling' && <RollingView rolling={state} onSkip={controller.reveal} />}
          {state.phase === 'result' && (
            <RollResult key={state.roll.id} title={state.request.title} roll={latest(state.roll)}>
              {revealOf(state.roll, state.request.title)}
              {next?.(state.request, state.roll)}
            </RollResult>
          )}
          {state.phase === 'unknown' && (
            <UnknownView
              request={state.request}
              checking={state.checking}
              onCheck={() => void controller.check()}
              onRollHere={() => onRollHere(state.request)}
            />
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

        <div id="roll-panel-history" className="border-border hidden border-t pt-3 lg:block">
          {!open && historyList(earlier, shown !== null)}
        </div>
        {look.presentation === 'immersive' && (
          <TrayBoundary onFail={() => session.stage.close('unavailable')}>
            <Suspense>
              <DiceTray session={session} />
            </Suspense>
          </TrayBoundary>
        )}

        {/* One message per roll, with its name, once the number is on screen */}
        <p aria-live="polite" aria-atomic="true" className="sr-only" data-testid="roll-announcer">
          {state.phase === 'result' &&
            tResult('announce', { what: state.request.title, total: state.roll.displayTotal })}
          {state.phase === 'result' && state.roll.markers?.critical && `. ${tResult('critical')}`}
        </p>
      </section>
      {/* Outside the section, which would take the focus in here for its own */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          closeButton={false}
          aria-describedby={undefined}
          style={accent}
          className="character-context border-character-flare bg-popover rounded-t-xl border-t-2 p-0"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Beside the buttons there is no History button to go back to
            const button = historyButton.current;
            (button?.getClientRects().length ? button : panel.current)?.focus({
              preventScroll: true,
            });
          }}
        >
          <div className="border-border bg-popover sticky top-0 z-10 border-b">
            <div className="bg-character-surface flex items-center justify-between gap-2 px-3 py-1">
              <SheetTitle>{tHistory('sheetTitle')}</SheetTitle>
              <SheetClose asChild>
                <Button type="button" variant="ghost" className="h-11">
                  <AppIcon name="ChevronDown" aria-hidden="true" />
                  {tHistory('close')}
                </Button>
              </SheetClose>
            </div>
          </div>
          <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {/* The panel is behind the sheet: its result is in the list too */}
            {historyList(landed, false, false)}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
