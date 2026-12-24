'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { ErrorState } from '@frontend/components/ui/empty-state';

interface LoadErrorProps {
  title: string;
  description?: string;
  /** From `useLoadFailure`. */
  load: { isFetching: boolean; retry: () => void };
  /**
   * For a place inside a sheet's fieldset: read only, it disables every button, and the GM must
   * still be able to try again.
   */
  inFieldset?: boolean;
  className?: string;
}

/** Something that didn't load, said as such (not as "there is nothing"), with "Try again". */
export function LoadError({ title, description, load, inFieldset, className }: LoadErrorProps) {
  const t = useTranslations('common');
  const label = load.isFetching ? t('loading') : t('retry');

  return (
    <ErrorState
      title={title}
      description={description}
      className={className}
      action={
        <Button
          asChild={inFieldset}
          variant="outline"
          className="pointer-coarse:min-h-11"
          aria-disabled={load.isFetching}
          onClick={load.retry}
        >
          {inFieldset ? (
            <span
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                load.retry();
              }}
            >
              {label}
            </span>
          ) : (
            label
          )}
        </Button>
      }
    />
  );
}
