'use client';

/*
 * Internal lab for the Battle redesign (/dev/battle): an exploration with SIMULATED data. Not
 * product UI: its text is in English and stays out of next-intl on purpose, like the Grimoire lab.
 */
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@frontend/components/ui/button';
import { HealthBar } from '@frontend/components/ui/health-bar';
import { AppIcon, type IconName } from '@frontend/components/ui/icon';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import { cn } from '@frontend/lib/utils';

import type { RollMode } from '@shared/dice/roll';

import { ContextualCards } from './ContextualCards';
import { ActionFlow, CompactPanel } from './OtherDirections';
import { RollPanel } from './RollPanel';
import { type Board, type D20Mode, RollTile } from './parts';
import { type Presentation, effectivePresentation } from './presentation';
import { type Luck, type Network, rollsServed } from './simulated-server';
import { INITIATIVE, LONG_NAME, type LabRoll, actions } from './simulated-sheet';
import { useDiceTray } from './use-dice-tray';
import { useRollFlow } from './use-roll-flow';

const DIRECTIONS = { cards: 'B, cards', compact: 'A, compact', flow: 'C, ask first' } as const;
type Direction = keyof typeof DIRECTIONS;
const PARTY = 'The Pioneers';

interface LabSettings {
  direction: Direction;
  look: Presentation;
  network: Network;
  luck: Luck;
  longNames: boolean;
  sound: boolean;
  light: boolean;
}

const DEFAULT_SETTINGS: LabSettings = {
  direction: 'cards',
  look: 'immersive',
  network: 'fast',
  luck: 'random',
  longNames: false,
  sound: false,
  light: false,
};

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <label className="text-body flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <select
        className="focus-ring border-input bg-background h-11 rounded-md border px-2"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {(Object.entries(options) as [T, string][]).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const Check = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) => (
  <label className="text-body flex min-h-11 cursor-pointer items-center gap-2">
    <input
      type="checkbox"
      className="accent-character-flare size-4"
      checked={value}
      onChange={(event) => onChange(event.target.checked)}
    />
    {label}
  </label>
);

const NETWORK_NAMES: Record<Network, string> = {
  fast: 'Fast, 0.12 s',
  slow: 'Slow, 1.8 s',
  failed: 'Fails',
  lost: 'No answer',
  refused: 'Too many rolls',
};
const NAV: [IconName, string][] = [
  ['Shield', 'Status'],
  ['Dices', 'Battle'],
  ['Files', 'Lore'],
  ['BookOpen', 'Spellbook'],
  ['Backpack', 'Inventory'],
];

export function BattleLab({ initial = DEFAULT_SETTINGS }: { initial?: LabSettings }) {
  const [settings, setSettings] = useState(initial);
  const set =
    <K extends keyof LabSettings>(key: K) =>
    (value: LabSettings[K]) =>
      setSettings((all) => ({ ...all, [key]: value }));
  const [open, setOpen] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)') === true;
  const tray = useDiceTray(settings.look === 'immersive' && !reducedMotion, canvas);
  const look = effectivePresentation(settings.look, {
    reducedMotion,
    dice3d: tray.status === 'ready',
  });

  const [to, setTo] = useState(PARTY);
  const flow = useRollFlow({ ...settings, look, renderer: tray.renderer, to });
  const [mode, setMode] = useState<D20Mode>('normal');
  const list = useMemo(() => actions(settings.longNames), [settings.longNames]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.light ? 'light' : 'dark';
  }, [settings.light]);
  // For the measuring scripts only (docs/research/2026-12-09-batalha-e-dados-3d)
  const { renderer } = tray;
  useEffect(() => {
    Object.assign(window, { battleLab: { renderer, rollsServed } });
  }, [renderer]);

  const onRoll = (roll: LabRoll, asked?: RollMode) => {
    const marked = flow.critical.has(roll.source ?? '') ? 'critical' : 'normal';
    const picked = roll.type === 'damage' ? marked : mode;
    // A free roll without exactly one d20 has nothing to roll twice
    const usesD20 = roll.type !== 'damage' && (roll.type !== 'free' || roll.formula === '1d20');
    const started = flow.roll(
      roll,
      asked ?? (roll.type === 'free' && !usesD20 ? 'normal' : picked),
    );
    if (started && usesD20) setMode('normal');
  };
  const board: Board = {
    actions: list,
    mode,
    onMode: setMode,
    critical: flow.critical,
    onCritical: flow.markCritical,
    busyId: flow.shown.phase === 'rolling' ? flow.shown.roll.id : null,
    onRoll,
  };
  const layouts: Record<Direction, ReactNode> = {
    cards: <ContextualCards board={board} />,
    compact: <CompactPanel board={board} />,
    flow: <ActionFlow board={board} />,
  };

  return (
    <div
      ref={root}
      className="character-context min-h-dvh"
      style={{ '--character-color': 'var(--brand)' } as CSSProperties}
    >
      <div className="border-border bg-background sticky top-0 z-30 border-b" data-testid="lab-bar">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1">
          <p className="text-body text-warning-flare">Prototype, simulated rolls</p>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-controls="lab-settings"
            onClick={() => setOpen(!open)}
          >
            <AppIcon name="Settings2" aria-hidden="true" />
            Try options
          </Button>
        </div>
        {open && (
          <div
            id="lab-settings"
            className="mx-auto grid max-h-[70dvh] max-w-6xl grid-cols-2 gap-3 overflow-y-auto px-4 pb-4 md:grid-cols-4"
          >
            <Choice
              label="Dice"
              options={{
                instant: 'Instant',
                quick: 'Quick, 0.55 s',
                immersive: 'Immersive, 1.1 s',
              }}
              value={settings.look}
              onChange={set('look')}
            />
            <Choice
              label="Layout"
              options={DIRECTIONS}
              value={settings.direction}
              onChange={set('direction')}
            />
            <Choice
              label="Server"
              options={NETWORK_NAMES}
              value={settings.network}
              onChange={set('network')}
            />
            <Choice
              label="Luck"
              options={{ random: 'Random', natural20: 'Natural 20', natural1: 'Natural 1' }}
              value={settings.luck}
              onChange={set('luck')}
            />
            <Check label="Dice sounds" value={settings.sound} onChange={set('sound')} />
            <Check label="Long names" value={settings.longNames} onChange={set('longNames')} />
            <Check label="Light theme" value={settings.light} onChange={set('light')} />
            <p
              className="text-caption text-muted-foreground col-span-2 md:col-span-4"
              data-testid="lab-facts"
            >
              {reducedMotion
                ? 'Your device asks for less motion, so every roll is instant.'
                : `3D dice: ${tray.status}${tray.loadMs ? ` in ${Math.round(tray.loadMs)} ms` : ''}.`}{' '}
              {flow.timing &&
                `Last roll (${flow.timing.look}): answered in ${Math.round(flow.timing.answeredMs)} ms, shown in ${Math.round(flow.timing.shownMs)} ms. `}
              Repeated taps ignored: {flow.ignoredTaps}.
            </p>
          </div>
        )}
      </div>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 pt-4 pb-80 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:pb-10">
        <div className="flex min-w-0 flex-col gap-4">
          <header className="flex flex-col gap-3">
            <h1 className="text-title text-character-flare">
              {settings.longNames ? LONG_NAME : 'Arani the Bold'}
            </h1>
            <HealthBar current={24} max={32} temp={5} aria-hidden="true" />
            <div className="text-body flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
              <span>
                <span className="text-muted-foreground">HP</span> <b className="font-mono">24/32</b>{' '}
                <b className="text-warning-flare font-mono">+5</b>
              </span>
              <span>
                <span className="text-muted-foreground">AC</span> <b className="font-mono">12</b>
              </span>
              <span>
                <span className="text-muted-foreground">Speed</span>{' '}
                <b className="font-mono">9 m</b>
              </span>
              {settings.direction !== 'flow' && <RollTile roll={INITIATIVE} board={board} />}
            </div>
          </header>
          {layouts[settings.direction]}
        </div>

        <RollPanel
          flow={flow}
          damageOf={(source) => list.find((a) => a.id === source)?.damage ?? []}
          inCombat={to === PARTY}
        >
          <label className="flex min-w-0 items-center gap-2">
            <span className="shrink-0">Rolls go to</span>
            <select
              className="focus-ring text-foreground bg-popover h-8 min-w-0 rounded-md font-semibold"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            >
              <option>{PARTY}</option>
              <option>only you</option>
            </select>
          </label>
        </RollPanel>
      </main>

      {/* Over the sheet, under the panel; never in the way of a tap */}
      <canvas
        ref={canvas}
        aria-hidden="true"
        data-testid="dice-tray"
        className={cn(
          'pointer-events-none fixed inset-x-0 top-12 z-10 h-[calc(100dvh-16rem)] w-full lg:h-[calc(100dvh-3rem)] lg:w-[calc(100%-24rem)]',
          settings.look !== 'immersive' && 'invisible',
        )}
      />

      {/* A drawing of the app's tab bar, so the space left on a phone is the real one */}
      <div
        aria-hidden="true"
        className="border-border bg-background fixed inset-x-0 bottom-0 z-20 grid h-14 grid-cols-5 border-t lg:hidden"
      >
        {NAV.map(([icon, name]) => (
          <span
            key={name}
            className={cn(
              'text-caption flex flex-col items-center justify-center gap-0.5',
              name === 'Battle' ? 'text-character-flare font-semibold' : 'text-muted-foreground',
            )}
          >
            <AppIcon name={icon} size={18} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
