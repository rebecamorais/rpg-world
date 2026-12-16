'use client';

import { useEffect, useRef } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';

import type { EditConflict } from './useHomebrewEditor';

interface Props<T> {
  conflict: EditConflict<T>;
  /** The form's labels of what the other edit changed, so the choice isn't a blind one. */
  changed: string[];
  saving: boolean;
  /** The form is replaced by the saved version. */
  onLoadLatest: (latest: T) => void;
  /** What is in the form is saved: over the other edit, or as a new entry when it was deleted. */
  onKeepMine: () => void;
}

/**
 * The entry changed, or was deleted, after this form opened it. Nothing was saved and what was
 * typed is still there: the person chooses which version stays. It takes the focus, since it comes
 * as the answer to "Save changes", far below the fields.
 */
export function HomebrewConflict<T>({
  conflict,
  changed,
  saving,
  onLoadLatest,
  onKeepMine,
}: Props<T>) {
  const t = useTranslations('homebrew.conflict');
  const ref = useRef<HTMLDivElement>(null);
  // Again for a second conflict: the entry changed once more while the person decided
  useEffect(() => ref.current?.focus(), [conflict]);

  const gone = conflict.kind === 'gone';
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="border-warning-muted bg-warning-surface focus-ring flex flex-col gap-3 rounded-lg border p-3"
    >
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold">{t(gone ? 'goneTitle' : 'title')}</p>
        <p className="text-caption">{t(gone ? 'goneDescription' : 'description')}</p>
        {changed.length > 0 && (
          <p className="text-caption">{t('changed', { fields: changed.join(', ') })}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {conflict.kind === 'changed' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => onLoadLatest(conflict.latest)}
          >
            {t('loadLatest')}
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onKeepMine}>
          {t(gone ? 'saveAsNew' : 'keepMine')}
        </Button>
      </div>
    </div>
  );
}
