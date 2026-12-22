'use client';

import { type ReactNode, useId } from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import { AppIcon, type IconName } from '@frontend/components/ui/icon';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { type RollKind, rollKind } from '@frontend/lib/rolls/roll-kind';
import { cn } from '@frontend/lib/utils';

const NEUTRAL = { box: 'border-input bg-muted text-foreground', text: 'text-foreground' };

/** Each kind's color and icon (the owner's pick, 22 Dec). The kind is also written: never color alone. */
const KINDS: Record<RollKind, { icon: IconName; box: string; text: string }> = {
  attack: {
    icon: 'Swords',
    box: 'border-warning-muted bg-warning-surface text-warning-flare',
    text: 'text-warning-flare',
  },
  damage: {
    icon: 'Flame',
    box: 'border-danger-muted bg-danger-surface text-danger-flare',
    text: 'text-danger-flare',
  },
  healing: {
    icon: 'HeartPulse',
    box: 'border-success-muted bg-success-surface text-success-flare',
    text: 'text-success-flare',
  },
  check: {
    icon: 'Target',
    box: 'border-info-muted bg-info-surface text-info-flare',
    text: 'text-info-flare',
  },
  save: {
    icon: 'Shield',
    box: 'border-save-muted bg-save-surface text-save-flare',
    text: 'text-save-flare',
  },
  free: { icon: 'Dices', ...NEUTRAL },
  revealed: { icon: 'Eye', ...NEUTRAL },
};

/**
 * This browser's rolls, newest first (plan of #366, decision 8): one's own and the marked party's,
 * each saying who rolled by which character ("GM" for the party's GM), the local ones marked.
 */
export function RollHistoryList({
  entries,
  available,
  labelOf,
  afterShown = false,
  actionOf,
  titled = true,
}: {
  /** False where the title is already on screen (the phone's sheet). */
  titled?: boolean;
  /** The newest roll is shown elsewhere and left out of `entries`. */
  afterShown?: boolean;
  entries: readonly HistoryEntry[];
  available: boolean;
  labelOf: (entry: HistoryEntry) => string;
  /** What can still be done with an earlier roll. */
  actionOf?: (entry: HistoryEntry) => ReactNode;
}) {
  const t = useTranslations('rolls.history');
  const tResult = useTranslations('rolls.result');
  const titleId = useId();
  const format = useFormatter();
  // The app's own time zone is fixed (UTC); the entries exist only in the browser, which knows its own
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();

  const whoOf = (entry: HistoryEntry) => {
    if (entry.origin === 'own') return entry.who.character ?? t('you');
    const actor = entry.who.gm ? t('gm') : (entry.who.actor ?? t('someone'));
    return entry.who.character ? t('by', { actor, character: entry.who.character }) : actor;
  };

  const markOf = ({ markers }: HistoryEntry) => {
    if (markers?.critical) return { text: tResult('critical'), className: 'text-success-flare' };
    if (markers?.natural20) return { text: tResult('natural20'), className: 'text-success-flare' };
    if (markers?.natural1) return { text: tResult('natural1'), className: 'text-danger-flare' };
    return null;
  };

  return (
    <section className="flex flex-col gap-2" aria-labelledby={titled ? titleId : undefined}>
      {titled && (
        <h2 id={titleId} className="text-label text-muted-foreground">
          {t('title')}
        </h2>
      )}
      {!available ? (
        <p className="text-caption text-muted-foreground" role="status">
          {t('unavailable')}
        </p>
      ) : entries.length === 0 ? (
        <p className="text-caption text-muted-foreground">
          {t(afterShown ? 'noEarlier' : 'empty')}
        </p>
      ) : (
        <ol className="flex flex-col gap-2" data-testid="roll-history">
          {entries.map((entry) => {
            const kind = rollKind(entry);
            const look = KINDS[kind];
            const mark = markOf(entry);
            return (
              <li
                key={entry.id}
                data-kind={kind}
                className="border-border bg-card flex items-center gap-3 rounded-lg border p-2"
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-md border',
                    look.box,
                  )}
                  aria-hidden="true"
                >
                  <AppIcon name={look.icon} size={20} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="text-sm font-semibold wrap-anywhere">{labelOf(entry)}</span>
                  <span className="text-caption text-muted-foreground wrap-anywhere">
                    {kind !== 'revealed' && (
                      <>
                        <span className={look.text}>{t(`kinds.${kind}`)}</span>
                        {' · '}
                      </>
                    )}
                    {mark && (
                      <>
                        <span className={cn('font-semibold', mark.className)}>{mark.text}</span>
                        {' · '}
                      </>
                    )}
                    {whoOf(entry)}
                    {entry.local && ` · ${t('local')}`}
                    {entry.hidden && ` · ${t('hidden')}`}
                    {' · '}
                    <time
                      dateTime={new Date(entry.at).toISOString()}
                      className="whitespace-nowrap"
                      data-testid="roll-time"
                    >
                      {format.dateTime(entry.at, { hour: '2-digit', minute: '2-digit', timeZone })}
                    </time>
                  </span>
                  {actionOf?.(entry)}
                </div>
                <span
                  className={cn(
                    'min-w-14 shrink-0 rounded-md border px-2 py-1 text-center font-mono text-xl font-bold tabular-nums',
                    look.box,
                  )}
                >
                  {entry.displayTotal}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
