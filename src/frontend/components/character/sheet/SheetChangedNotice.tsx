'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { useCharacterActions } from '@frontend/context/CharacterContext';

/**
 * Where a change saved at once was refused because another device changed the sheet. The save bar
 * says it only while there are edits; this says it next to the button, with the way out.
 */
export function SheetChangedNotice({ onReload }: { onReload?: () => void }) {
  const t = useTranslations('common');
  const { reload } = useCharacterActions();
  const [reloading, setReloading] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-danger-flare text-sm">
        {t('errors.character_error_conflict')}
      </p>
      <Button
        variant="outline"
        size="sm"
        loading={reloading}
        className="pointer-coarse:h-11"
        onClick={async () => {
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
