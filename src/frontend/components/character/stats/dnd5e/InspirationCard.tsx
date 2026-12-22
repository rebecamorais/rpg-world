'use client';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';
import { SectionCard } from '@frontend/components/ui/section-card';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { setInspiration } from '@frontend/lib/character-sheet-updates';
import { cn } from '@frontend/lib/utils';

// saveNow already showed the error and put the server's mark back on screen
const ignore = () => {};

/**
 * Inspiration (2014) or Heroic Inspiration (2024): a sheet without an edition follows 2014. The
 * mark is play, saved at once.
 */
export function InspirationCard() {
  const t = useTranslations('inspiration');
  const { inspiration, edition } = useLoadedCharacter();
  const { saveNow } = useCharacterActions();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  const version = edition === '2024' ? '2024' : '2014';
  const name = t(`name${version}`);

  return (
    <SectionCard id="sheet-inspiration">
      <SectionCard.Header className="border-b-0">
        <SectionCard.Title icon="Star" hint={t(`hint${version}`)}>
          {name}
        </SectionCard.Title>
        <SectionCard.Actions>
          <label
            className={cn(
              'flex min-h-9 items-center gap-2 text-sm pointer-coarse:min-h-11',
              !readOnly && 'cursor-pointer',
            )}
          >
            <span className="relative flex shrink-0">
              <input
                type="checkbox"
                checked={inspiration === true}
                disabled={readOnly}
                onChange={(event) => saveNow(setInspiration(event.target.checked)).catch(ignore)}
                aria-label={t('haveLabel', { name })}
                data-rest-focus
                className={cn(
                  'focus-ring accent-character-flare size-4',
                  // The browser greys a disabled box; a read-only sheet keeps its state at full color
                  'disabled:border-muted-foreground disabled:checked:border-character-flare disabled:checked:bg-character-flare disabled:appearance-none disabled:rounded-sm disabled:border',
                )}
              />
              {readOnly && inspiration && (
                <AppIcon
                  name="Check"
                  size={12}
                  strokeWidth={3}
                  className="text-background pointer-events-none absolute inset-0 m-auto forced-colors:text-[CanvasText]"
                  aria-hidden="true"
                />
              )}
            </span>
            {t('have')}
          </label>
        </SectionCard.Actions>
      </SectionCard.Header>
    </SectionCard>
  );
}
