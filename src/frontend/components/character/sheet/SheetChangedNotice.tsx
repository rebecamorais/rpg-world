'use client';

import { useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { useCharacterActions } from '@frontend/context/CharacterContext';
import { focusIsLost } from '@frontend/hooks/useFocusAfterRemove';

/**
 * Where a change saved at once was refused because another device changed the sheet. The save bar
 * says it only while there are edits; this says it next to the button, with the way out. `id` names
 * the text, for the buttons it describes. Once reloaded it goes away: the focus goes to the first
 * button of `around` that can take it, unless the caller moves it (`onReload`).
 */
export function SheetChangedNotice({
  id,
  around,
  onReload,
}: {
  id?: string;
  around?: React.RefObject<HTMLElement | null>;
  onReload?: () => void;
}) {
  const t = useTranslations('common');
  const { reload } = useCharacterActions();
  const [reloading, setReloading] = useState(false);
  const reloaded = useRef(false);
  useEffect(
    () => () => {
      const container = around?.current;
      if (!reloaded.current || !container?.isConnected || !focusIsLost()) return;
      container.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    },
    [around],
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p id={id} role="alert" className="text-danger-flare text-sm">
        {t('errors.character_error_conflict')}
      </p>
      <Button
        variant="outline"
        size="sm"
        loading={reloading}
        className="pointer-coarse:h-11"
        onClick={async () => {
          reloaded.current = true;
          onReload?.();
          setReloading(true);
          await reload?.();
          setReloading(false);
        }}
      >
        {t('reload')}
      </Button>
    </div>
  );
}
