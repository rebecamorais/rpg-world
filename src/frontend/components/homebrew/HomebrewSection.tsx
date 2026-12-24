'use client';

import type { ReactNode } from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadError } from '@frontend/components/shared/LoadError';
import { Badge } from '@frontend/components/ui/badge';
import { Button } from '@frontend/components/ui/button';
import { EmptyState } from '@frontend/components/ui/empty-state';
import { AppIcon, type IconName } from '@frontend/components/ui/icon';
import { Skeleton } from '@frontend/components/ui/skeleton';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';

import { normalizeSearch } from '@shared/content/normalize-search';

/*
 * The pieces every kind of homebrew shares on the Homebrew page: the section (title, new button,
 * loading, error, empty and "no match" states, the list) and the row (name, labels, one summary
 * line, when it changed, edit and delete). Each kind only says what its rows show.
 */

interface SectionProps<T extends { id: string; name: string }> {
  title: string;
  list: T[];
  isLoading: boolean;
  failed: boolean;
  isFetching: boolean;
  refetch: () => unknown;
  /** The page's search: a row shows when its name has it, accents and case ignored. */
  query: string;
  loadingLabel: string;
  loadError: string;
  newLabel: string;
  onNew: () => void;
  empty: { icon: IconName; title: string; description: string };
  row: (entry: T) => ReactNode;
}

export function HomebrewSection<T extends { id: string; name: string }>({
  title,
  list,
  isLoading,
  failed,
  isFetching,
  refetch,
  query,
  loadingLabel,
  loadError,
  newLabel,
  onNew,
  empty,
  row,
}: SectionProps<T>) {
  const t = useTranslations('homebrew');
  const load = useLoadFailure({
    failed,
    loaded: !failed && !isLoading && !isFetching,
    isFetching,
    refetch,
  });
  const wanted = normalizeSearch(query.trim());
  const shown = wanted
    ? list.filter((entry) => normalizeSearch(entry.name).includes(wanted))
    : list;

  const newButton = (
    <Button onClick={onNew}>
      <AppIcon name="Plus" size={18} aria-hidden="true" />
      {newLabel}
    </Button>
  );

  return (
    <section className="flex flex-col gap-4" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading">{title}</h2>
        {list.length > 0 && newButton}
      </div>

      {load.failed ? (
        <LoadError title={loadError} load={load} />
      ) : isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <span role="status" className="sr-only">
            {loadingLabel}
          </span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={empty.icon}
          title={empty.title}
          description={empty.description}
          action={newButton}
        />
      ) : shown.length === 0 ? (
        <p className="text-muted-foreground text-body py-6 text-center" role="status">
          {t('noMatches', { query: query.trim() })}
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={title}>
          {shown.map((entry) => row(entry))}
        </ul>
      )}
    </section>
  );
}

interface RowProps {
  icon: IconName;
  name: string;
  badges: string[];
  summary: string[];
  /** A second line of the kind's own, shown only when there is something in it. */
  details?: string[];
  /** When the author last changed it (ISO). */
  updatedAt?: string;
  /** The saved data no longer passes the schema: editing it is how it gets fixed. */
  invalid?: boolean;
  onEdit: () => void;
  onArchive: () => void;
}

export function HomebrewRow({
  icon,
  name,
  badges,
  summary,
  details = [],
  updatedAt,
  invalid,
  onEdit,
  onArchive,
}: RowProps) {
  const t = useTranslations('homebrew');
  const format = useFormatter();
  return (
    <li className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <AppIcon
            name={icon}
            size={18}
            aria-hidden="true"
            className="text-muted-foreground shrink-0"
          />
          <span className="text-body min-w-0 font-semibold break-words">{name}</span>
          {badges.map((badge) => (
            <Badge key={badge} variant="outline">
              {badge}
            </Badge>
          ))}
        </div>
        {summary.length > 0 && (
          <p className="text-muted-foreground text-caption">{summary.join(' · ')}</p>
        )}
        {details.length > 0 && <p className="text-caption break-words">{details.join(' · ')}</p>}
        {invalid && <p className="text-danger-flare text-caption">{t('invalidData')}</p>}
        {updatedAt && (
          <p className="text-muted-foreground text-caption">
            {t('updatedAt', {
              date: format.dateTime(new Date(updatedAt), { dateStyle: 'medium' }),
            })}
          </p>
        )}
      </div>
      <div className="flex gap-2 self-end sm:self-center">
        <Button variant="outline" size="sm" onClick={onEdit} aria-label={t('editNamed', { name })}>
          <AppIcon name="Pencil" aria-hidden="true" />
          {t('edit')}
        </Button>
        <Button
          variant="destructive-ghost"
          size="sm"
          onClick={onArchive}
          aria-label={t('archive.named', { name })}
        >
          <AppIcon name="Trash2" aria-hidden="true" />
          {t('archive.action')}
        </Button>
      </div>
    </li>
  );
}
