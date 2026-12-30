'use client';

import * as React from 'react';

import { useTranslations } from 'next-intl';

import { Card } from '@frontend/components/ui/card';
import { cn } from '@frontend/lib/utils';

import { ResourceCardHeader } from '../ResourceCardHeader';

interface PactRow {
  /** The level every pact slot has. */
  spellLevel: number;
  max: number;
  used: number;
}

interface Props extends React.ComponentProps<'div'> {
  slots: Record<string, { max: number; used: number }>;
  onSlotsChange: (level: string, max: number, used: number) => void;
  /** Pact Magic's slots, on a row of their own: they come back on a short rest too. */
  pact?: PactRow | null;
  onPactChange?: (used: number) => void;
  /** The rows are being changed: no slot is spent until that lands. */
  busy?: boolean;
  systemLabel: string;
  action?: React.ReactNode;
}

/** Lowering a level's capacity keeps what was spent: never more spent than it has now. */
const spentOf = ({ max, used }: { max: number; used: number }) =>
  Math.min(Math.max(used || 0, 0), max);

export function SpellSlots({
  slots,
  onSlotsChange,
  pact,
  onPactChange,
  busy = false,
  systemLabel,
  action,
  className,
  ...props
}: Props) {
  const t = useTranslations('magicSystem');
  const allLevels = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const activeLevels = allLevels.filter((lvl) => (slots[lvl.toString()]?.max || 0) > 0);
  const pactRow = pact && pact.max > 0 ? pact : null;

  const rows = [...activeLevels.map((lvl) => slots[lvl.toString()]), ...(pactRow ? [pactRow] : [])];
  const totalMax = rows.reduce((acc, row) => acc + row.max, 0);
  const totalUsed = rows.reduce((acc, row) => acc + spentOf(row), 0);
  const totalAvailable = totalMax - totalUsed;

  return (
    <Card
      aria-busy={busy || undefined}
      className={cn(
        'group bg-background/60 hover:border-info-muted relative flex min-h-[160px] flex-col justify-between overflow-hidden p-4 shadow-sm transition-colors',
        className,
      )}
      {...props}
    >
      <ResourceCardHeader
        icon="crystal-ball"
        iconVariant="game"
        iconClassName="text-info-flare"
        title={systemLabel}
        hint={pactRow ? `${t('slotsHint')} ${t('pactHint')}` : t('slotsHint')}
        badge={
          <span className="bg-info-surface text-info-flare rounded-full px-2 py-0.5 font-mono text-xs font-bold whitespace-nowrap tabular-nums">
            {totalAvailable} / {totalMax}
          </span>
        }
        action={action}
      />

      {/* The rest checklist's "go" focuses the first slot in here, not the gear */}
      {/* Each level as wide as its slots, wrapping as a whole: a fixed grid of five columns split
          a level's four slots into 2 + 2 */}
      <div data-rest-focus className="my-auto flex flex-wrap gap-x-3 gap-y-3 pt-4">
        {rows.length === 0 && <p className="text-caption text-muted-foreground">{t('noSlots')}</p>}
        {pactRow && (
          // A line of its own when there are ordinary slots too: two pools, spent apart
          <div className={cn(activeLevels.length > 0 && 'border-border w-full border-b pb-3')}>
            <SlotRow
              label={`${t('pact')} · ${t('level', { level: pactRow.spellLevel })}`}
              max={pactRow.max}
              used={pactRow.used}
              nameOf={(slot, available) =>
                t(available ? 'pactSlotAvailable' : 'pactSlotSpent', {
                  level: pactRow.spellLevel,
                  slot,
                })
              }
              onChange={(used) => onPactChange?.(used)}
              disabled={busy}
              round
            />
          </div>
        )}
        {activeLevels.map((lvl) => {
          const level = lvl.toString();
          return (
            <SlotRow
              key={lvl}
              label={t('level', { level: lvl })}
              {...slots[level]}
              nameOf={(slot, available) =>
                t(available ? 'slotAvailable' : 'slotSpent', { level: lvl, slot })
              }
              onChange={(used) => onSlotsChange(level, slots[level].max, used)}
              disabled={busy}
            />
          );
        })}
      </div>
    </Card>
  );
}

/** One pool of slots: what it is, how many are left, and a mark for each. */
function SlotRow({
  label,
  max,
  used,
  nameOf,
  onChange,
  disabled,
  round = false,
}: {
  label: string;
  max: number;
  used: number;
  /** The button's name; an available slot spends one, a spent one recovers one. */
  nameOf: (slot: number, available: boolean) => string;
  onChange: (used: number) => void;
  disabled: boolean;
  /** Round marks: pact slots, told from the ordinary ones by more than the label. */
  round?: boolean;
}) {
  const t = useTranslations('magicSystem');
  const spent = spentOf({ max, used });
  const available = max - spent;

  return (
    <div className="flex max-w-full min-w-9 flex-col gap-0.5">
      <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
        <span className="text-label">{label}</span> · {t('slotCount', { available, max })}
      </span>
      {/* Each slot is a button around a small mark, side by side with no gap, so the hit
          areas (24px, 44px to a finger) never overlap a neighbor's */}
      <div className="flex flex-wrap">
        {Array.from({ length: max }).map((_, i) => {
          const isAvailable = i < available;
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              // The state is in the name, not in aria-pressed ("pressed" meaning "available"
              // read backwards)
              aria-label={nameOf(i + 1, isAvailable)}
              onClick={() => onChange(spent + (isAvailable ? 1 : -1))}
              className="focus-ring flex size-6 items-center justify-center rounded-sm disabled:cursor-wait pointer-coarse:size-11"
            >
              <span
                aria-hidden="true"
                data-slot-mark={isAvailable ? 'available' : 'spent'}
                className={cn(
                  'relative size-2.5 transition-[background-color,border-color,box-shadow] duration-300 pointer-coarse:size-3.5',
                  round ? 'rounded-full' : 'rounded-[1px]',
                  isAvailable
                    ? 'bg-info-flare shadow-[0_0_8px_var(--info-muted)]'
                    : // Spent: an outline strong enough to see (3:1) and a stroke across
                      // it, so it never depends on the color alone
                      'border-info-flare after:bg-info-flare border bg-transparent after:absolute after:top-1/2 after:left-1/2 after:h-px after:w-[141%] after:-translate-1/2 after:-rotate-45',
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
