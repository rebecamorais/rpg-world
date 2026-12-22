'use client';

import type { ReactNode } from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { cn } from '@frontend/lib/utils';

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
}: {
  /** The newest roll is shown elsewhere and left out of `entries`. */
  afterShown?: boolean;
  entries: readonly HistoryEntry[];
  available: boolean;
  labelOf: (entry: HistoryEntry) => string;
  /** What can still be done with an earlier roll. */
  actionOf?: (entry: HistoryEntry) => ReactNode;
}) {
  const t = useTranslations('rolls.history');
  const format = useFormatter();
  // The app's own time zone is fixed (UTC); the entries exist only in the browser, which knows its own
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();

  const whoOf = (entry: HistoryEntry) => {
    if (entry.origin === 'own') return entry.who.character ?? t('you');
    const actor = entry.who.gm ? t('gm') : (entry.who.actor ?? t('someone'));
    return entry.who.character ? t('by', { actor, character: entry.who.character }) : actor;
  };

  return (
    <section className="flex flex-col gap-2" aria-labelledby="roll-history-title">
      <h2 id="roll-history-title" className="text-label text-muted-foreground">
        {t('title')}
      </h2>
      {!available ? (
        <p className="text-caption text-muted-foreground" role="status">
          {t('unavailable')}
        </p>
      ) : entries.length === 0 ? (
        <p className="text-caption text-muted-foreground">
          {t(afterShown ? 'noEarlier' : 'empty')}
        </p>
      ) : (
        <ol className="flex flex-col" data-testid="roll-history">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className={cn(
                'border-border flex items-center justify-between gap-3 border-b py-2 last:border-0',
                entry.origin === 'party' && 'bg-muted/40 -mx-2 rounded-md px-2',
              )}
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm">{labelOf(entry)}</span>
                <span className="text-caption text-muted-foreground truncate">
                  {whoOf(entry)}
                  {entry.local && ` · ${t('local')}`}
                  {entry.hidden && ` · ${t('hidden')}`}
                  {' · '}
                  <time dateTime={new Date(entry.at).toISOString()} data-testid="roll-time">
                    {format.dateTime(entry.at, { hour: '2-digit', minute: '2-digit', timeZone })}
                  </time>
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {actionOf?.(entry)}
                <span className="font-mono text-lg font-bold tabular-nums">
                  {entry.displayTotal}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
