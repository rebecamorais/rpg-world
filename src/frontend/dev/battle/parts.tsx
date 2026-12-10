'use client';

import { useId } from 'react';

import { cn } from '@frontend/lib/utils';

import type { RollMode } from '@shared/dice/roll';

import { modeName } from './presentation';
import type { LabAction, LabRoll } from './simulated-sheet';

export type D20Mode = Exclude<RollMode, 'critical'>;

/** What every layout needs to roll: they differ in how the actions are laid out, not in this. */
export interface Board {
  actions: LabAction[];
  mode: D20Mode;
  onMode: (mode: D20Mode) => void;
  critical: ReadonlySet<string>;
  onCritical: (source: string, on: boolean) => void;
  /** The roll on its way: its button says so. */
  busyId: string | null;
  /** `mode` absent: the picked mode for a d20, the mark for a damage. */
  onRoll: (roll: LabRoll, mode?: RollMode) => void;
}

/** Name and value in one button: the value is the thing to press, so it needs no icon beside it. */
export function RollTile({
  roll,
  board,
  critical = false,
  dense = false,
}: {
  roll: LabRoll;
  board: Board;
  critical?: boolean;
  dense?: boolean;
}) {
  const twice = roll.type !== 'damage' && roll.type !== 'free' && board.mode !== 'normal';
  const busy = board.busyId === roll.id;
  const value = critical
    ? roll.value.replace(/^(\d+)d/, (_, n) => `${Number(n) * 2}d`)
    : roll.value;
  return (
    <button
      type="button"
      data-roll={roll.id}
      // What is written comes first (speech control), then what it is for
      aria-label={`${critical ? 'Critical' : roll.label} ${value}, roll ${roll.title}${twice ? ` with ${board.mode}` : ''}`}
      aria-busy={busy || undefined}
      onClick={() => board.onRoll(roll)}
      className={cn(
        'focus-ring border-border bg-card hover:border-character-flare active:bg-character-surface flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-left transition-colors',
        dense ? 'min-h-11 lg:min-h-9' : 'min-h-12 py-1.5',
        critical && 'border-success-flare',
        busy && 'border-character-flare bg-character-surface',
      )}
    >
      <span className="text-body min-w-0">{critical ? 'Critical' : roll.label}</span>{' '}
      <span
        className={cn(
          'font-mono text-base font-bold whitespace-nowrap tabular-nums',
          critical ? 'text-success-flare' : 'text-character-flare',
        )}
      >
        {value}
      </span>
    </button>
  );
}

const MODES: D20Mode[] = ['disadvantage', 'normal', 'advantage'];

/** Chosen before rolling, for the next d20 only. Radios: arrows move it on a keyboard. */
export function ModePicker({ mode, onMode }: Pick<Board, 'mode' | 'onMode'>) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Next d20 roll</legend>
      <div className="border-border bg-card grid grid-cols-3 rounded-lg border p-1">
        {MODES.map((value) => (
          <label
            key={value}
            className="text-body text-muted-foreground has-checked:bg-character-surface has-checked:text-foreground has-checked:ring-character-flare has-focus-visible:outline-ring flex min-h-11 cursor-pointer items-center justify-center rounded-md px-1 has-checked:font-semibold has-checked:ring-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={value}
              checked={mode === value}
              onChange={() => onMode(value)}
            />
            {modeName[value]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
