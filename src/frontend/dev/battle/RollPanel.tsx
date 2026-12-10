'use client';

import { useState } from 'react';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { cn } from '@frontend/lib/utils';

import type { RollResult } from '@shared/dice/roll';

import { FlatDie } from './FlatDie';
import { modeName } from './presentation';
import { formulaOf } from './simulated-server';
import { type LabRoll, TAGS } from './simulated-sheet';
import type { DoneRoll, RollFlow, Shown } from './use-roll-flow';

const minus = (sign: number) => (sign < 0 ? '−' : '+');

/** "17 + 2 Dexterity + 3 Proficiency": the sum, always in sight. */
function sumText(result: RollResult): string {
  return result.parts
    .map((part, i) => {
      const value =
        part.kind === 'dice'
          ? part.principal
            ? String(part.subtotal)
            : part.rolls.join(' + ')
          : part.kind === 'tag'
            ? `${Math.abs(part.value)} ${TAGS[part.tag]?.label ?? part.tag}`
            : String(part.value);
      const sign = part.kind === 'tag' && part.value < 0 ? -part.sign : part.sign;
      return i === 0 ? `${sign < 0 ? '−' : ''}${value}` : `${minus(sign)} ${value}`;
    })
    .join(' ');
}

const plain = (done: DoneRoll) =>
  done.mode === 'normal'
    ? done.roll.title
    : `${done.roll.title}, ${modeName[done.mode].toLowerCase()}`;

function Marker({ done }: { done: DoneRoll }) {
  const { markers } = done.result;
  // A 20 or a 1 means something on an attack; elsewhere it is only a high or a low number
  if (markers?.critical)
    return <span className="text-success-flare font-semibold">Critical hit</span>;
  if (markers?.natural20)
    return <span className="text-success-flare font-semibold">Natural 20</span>;
  if (markers?.natural1) return <span className="text-danger-flare font-semibold">Natural 1</span>;
  return null;
}

function DiceOf({ result }: { result: RollResult }) {
  const dice = result.parts.flatMap((part) =>
    part.kind === 'dice'
      ? part.rolls.map((value, i) => ({
          faces: part.faces,
          value,
          dropped: part.principal !== undefined && part.principal.kept !== i,
          principal: part.principal !== undefined,
        }))
      : [],
  );
  const small = dice.length > 2;
  return (
    <span className={cn('flex shrink-0 flex-wrap gap-1', small && 'max-w-32')} aria-hidden="true">
      {dice.slice(0, 12).map((die, i) => (
        <FlatDie
          key={i}
          {...die}
          size={small ? 'sm' : 'md'}
          tone={
            die.principal && !die.dropped && die.value === 20
              ? 'good'
              : die.principal && !die.dropped && die.value === 1
                ? 'bad'
                : undefined
          }
        />
      ))}
    </span>
  );
}

function RollingView({
  shown,
  onSkip,
}: {
  shown: Extract<Shown, { phase: 'rolling' }>;
  onSkip(): void;
}) {
  const faces = formulaOf(shown.roll).terms.flatMap((t) => (t.kind === 'dice' ? [t.faces] : []));
  const twice = shown.mode === 'advantage' || shown.mode === 'disadvantage';
  const body = (
    <>
      <span className="flex gap-1" aria-hidden="true">
        {(twice ? [20, 20] : faces.slice(0, 1)).map((f, i) => (
          <FlatDie key={i} faces={f} rolling />
        ))}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="text-heading line-clamp-2">{shown.roll.title}</span>
        <span className="text-body text-muted-foreground block">
          {shown.slow && !shown.answered
            ? 'Still waiting for the server…'
            : shown.answered
              ? 'Rolling… tap to see it now'
              : 'Rolling…'}
        </span>
      </span>
    </>
  );
  const row = 'flex min-h-16 w-full items-center gap-3';
  // Before the answer there is nothing to skip to
  return shown.answered ? (
    <button
      type="button"
      className={cn(row, 'focus-ring cursor-pointer rounded-md')}
      onClick={onSkip}
    >
      {body}
    </button>
  ) : (
    <div className={row} aria-busy="true">
      {body}
    </div>
  );
}

function ResultView({
  done,
  critical,
  damage,
  onRoll,
  inCombat,
}: {
  done: DoneRoll;
  critical: boolean;
  damage: LabRoll[];
  onRoll(roll: LabRoll, critical: boolean): void;
  inCombat: boolean;
}) {
  const [applied, setApplied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-16 items-center gap-3">
        <DiceOf result={done.result} />
        <div className="min-w-0 flex-1">
          <h2 className="text-heading line-clamp-2 font-sans">{done.roll.title}</h2>
          <p className="text-body text-muted-foreground">
            {done.mode !== 'normal' && `${modeName[done.mode]}: `}
            {sumText(done.result)}
          </p>
          <p className="text-body empty:hidden">
            <Marker done={done} />
            {done.local && (
              <span className="text-warning-flare"> Rolled on this device, not at the table</span>
            )}
          </p>
        </div>
        <output
          className="text-foreground font-mono text-5xl font-bold tabular-nums"
          data-testid="total"
        >
          {done.result.total}
        </output>
      </div>
      {damage.length > 0 && (
        <div className="flex gap-2">
          {damage.map((roll) => (
            <Button
              key={roll.id}
              variant="character"
              className="h-11 flex-1"
              onClick={() => onRoll(roll, critical)}
            >
              {critical ? 'Roll critical damage' : 'Roll damage'}
              {damage.length > 1 && `, ${roll.label.toLowerCase()}`}
            </Button>
          ))}
        </div>
      )}
      {done.roll.id === 'initiative' && inCombat && !done.local && (
        <Button
          variant="character"
          className="h-11"
          disabled={applied}
          onClick={() => setApplied(true)}
        >
          {applied
            ? `Initiative ${done.result.total} is in the combat`
            : `Use ${done.result.total} in the combat`}
        </Button>
      )}
    </div>
  );
}

/**
 * The one place where rolls happen on screen: what is rolling, what it came to, what can follow,
 * and what came before. At the bottom on a phone, beside the actions on a wide screen. It covers
 * nothing and asks for no closing.
 */
export function RollPanel({
  flow,
  damageOf,
  inCombat,
  children,
}: {
  flow: RollFlow;
  damageOf: (source: string | undefined) => LabRoll[];
  inCombat: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { shown, history } = flow;
  const earlier = shown.phase === 'result' ? history.slice(1) : history;

  return (
    <section
      aria-label="Rolls"
      className="border-border bg-popover fixed inset-x-0 bottom-14 z-20 flex flex-col gap-2 border-t p-3 lg:sticky lg:top-16 lg:bottom-auto lg:rounded-xl lg:border lg:p-4"
      data-testid="roll-panel"
    >
      <div className="text-body text-muted-foreground flex items-center justify-between gap-2">
        {children}
        <Button
          variant="ghost"
          size="sm"
          className="-mr-2 lg:hidden"
          aria-expanded={open}
          aria-controls="roll-history"
          onClick={() => setOpen(!open)}
        >
          <AppIcon name="History" aria-hidden="true" />
          History
        </Button>
      </div>

      <div className="lg:min-h-32" data-phase={shown.phase} data-testid="roll-state">
        {shown.phase === 'idle' && (
          <p className="text-body text-muted-foreground flex min-h-10 items-center">
            Tap a number to roll it.
          </p>
        )}
        {shown.phase === 'rolling' && <RollingView shown={shown} onSkip={flow.reveal} />}
        {shown.phase === 'result' && (
          <ResultView
            key={shown.done.id}
            done={shown.done}
            critical={flow.critical.has(shown.done.roll.source ?? '')}
            damage={shown.done.roll.type === 'attack' ? damageOf(shown.done.roll.source) : []}
            onRoll={(roll, critical) => flow.roll(roll, critical ? 'critical' : 'normal')}
            inCombat={inCombat}
          />
        )}
        {(shown.phase === 'failed' || shown.phase === 'lost') && (
          <div className="flex flex-col gap-2" role="alert">
            <p className="text-heading line-clamp-2">{shown.roll.title}</p>
            <p className="text-body text-warning-flare">
              {shown.phase === 'failed'
                ? 'The roll didn’t reach the server. Nothing was rolled.'
                : 'No answer from the server. The roll may have reached the table: check before rolling again.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                className="h-11"
                variant="outline"
                onClick={() => flow.roll(shown.roll, shown.mode)}
              >
                Roll again
              </Button>
              <Button
                className="h-11"
                variant="ghost"
                onClick={() => flow.rollHere(shown.roll, shown.mode)}
              >
                Roll on this device
              </Button>
            </div>
          </div>
        )}
        {shown.phase === 'refused' && (
          <div role="alert">
            <p className="text-heading line-clamp-2">{shown.roll.title}</p>
            <p className="text-body text-danger-flare">
              Too many rolls in a minute. Try again in {shown.retryAfter} seconds.
            </p>
          </div>
        )}
      </div>

      <div
        id="roll-history"
        className={cn('max-h-52 overflow-y-auto lg:max-h-80', !open && 'hidden lg:block')}
      >
        <h2 className="text-label text-muted-foreground border-border border-t pt-3 pb-1">
          Earlier rolls
        </h2>
        {earlier.length === 0 ? (
          <p className="text-body text-muted-foreground py-1">None yet.</p>
        ) : (
          <ol data-testid="history">
            {earlier.map((done) => (
              <li
                key={done.id}
                className="border-border flex items-center gap-3 border-b py-2 last:border-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-body line-clamp-1">{plain(done)}</span>
                  <span className="text-caption text-muted-foreground line-clamp-1">
                    {sumText(done.result)}. {done.local ? 'On this device' : `To ${done.to}`}
                  </span>
                </span>
                <span className="font-mono text-lg font-bold tabular-nums">
                  {done.result.total}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* One message per roll, with its name, when the number is already on screen */}
      <p className="sr-only" aria-live="polite" data-testid="announcement">
        {shown.phase === 'result' &&
          `${plain(shown.done)}: ${shown.done.result.total}.${shown.done.result.markers?.critical ? ' Critical hit.' : ''}`}
      </p>
    </section>
  );
}
