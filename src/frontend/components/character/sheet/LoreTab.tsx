'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { usePathname } from 'next/navigation';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import LoreSection from '@frontend/components/character/LoreSection';
import ProficienciesSection from '@frontend/components/character/stats/ProficienciesSection';
import { LoadingState } from '@frontend/components/shared/LoadingState';
import { Button } from '@frontend/components/ui/button';
import { ErrorState } from '@frontend/components/ui/empty-state';
import { useCharacterMeta } from '@frontend/context/CharacterContext';
import { type LoreData, useCharacterLore } from '@frontend/hooks/useCharacterLore';
import { useDraft } from '@frontend/hooks/useDraft';
import { focusIsLost } from '@frontend/hooks/useFocusAfterRemove';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { useLeaveGuard } from '@frontend/hooks/useUnsavedChanges';

import { SaveControls, useCharacterSave, useClaimCharacterBar } from './SaveControls';
import { SheetFieldset } from './SheetFieldset';
import { SheetPage } from './SheetPage';

/**
 * The Lore tab: loads the lore only here and edits it in its own draft. The character's draft
 * (edits made on other tabs) can be pending too: one bar saves both ("Save all"), instead of two
 * bars that took a quarter of a phone's screen. The proficiencies here belong to that draft.
 */
export function LoreTab() {
  const { id } = useCharacterMeta();
  const t = useTranslations('characters');
  const { lore, error, isFetching, refetch, updateLore, isSaving } = useCharacterLore(id);
  const { draft, isDirty, update, commit, discard } = useDraft<LoreData>(lore);
  // Kept until the lore arrives: a retry clears the query's error, and the button being pressed would
  // leave the page (and drop the focus) for as long as it takes
  const [loadFailed, setLoadFailed] = useState(false);
  if (error && !lore && !loadFailed) setLoadFailed(true);
  if (lore && loadFailed) setLoadFailed(false);
  const narrative = useRef<HTMLDivElement>(null);
  const retried = useRef(false);
  const loaded = !!draft;
  useEffect(() => {
    if (!loaded || !retried.current) return;
    retried.current = false;
    if (focusIsLost()) narrative.current?.focus({ preventScroll: true });
  }, [loaded]);
  // Failed again: lore that arrives later on its own (the connection is back) moves no focus
  useEffect(() => {
    if (error && !isFetching) retried.current = false;
  }, [error, isFetching]);
  const pathname = usePathname();
  const tCommon = useTranslations('common');
  const { readOnly } = useSheetSource(id);
  // The lore draft lives in this tab: leaving it, even to another tab, drops the edits
  useLeaveGuard(isDirty, (path) => path === pathname, tCommon('leaveConfirm'));

  const saveLore = useCallback(async () => {
    try {
      // Only the edited fields: the others may have been saved on another device since the load
      await commit((_, edits) => updateLore(edits));
      toast.success(t('loreSaved'));
    } catch {
      // useCharacterLore already shows the error
    }
  }, [commit, updateLore, t]);

  // The character's draft joins this tab's bar
  useClaimCharacterBar();
  const sheet = useCharacterSave();
  const sheetDirty = sheet?.isDirty ?? false;
  // A field with an error or a conflict on the sheet's draft holds only the sheet's save: the lore
  // still saves, and once it has, the bar shows the sheet's problem with its own way out
  const sheetBlocked = !!(sheet?.hasErrors || sheet?.conflict);
  const both = isDirty && sheetDirty && !sheetBlocked;
  const save = async () => {
    await Promise.all([isDirty && saveLore(), sheetDirty && !sheetBlocked && sheet?.onSave()]);
  };
  const discardAll = () => {
    if (isDirty) discard();
    if (sheetDirty && !sheetBlocked) sheet?.onDiscard();
  };

  return (
    <SheetPage
      icon="Files"
      tab={t('tabs.lore')}
      actions={
        readOnly ? null : (
          <SaveControls
            isDirty={isDirty || sheetDirty}
            isSaving={isSaving || (sheet?.isSaving ?? false)}
            onSave={save}
            onDiscard={discardAll}
            // Shown only once the lore is saved: until then Save keeps the lore, and Discard
            // (which would drop the lore too) isn't offered as the way out of the sheet's conflict
            hasErrors={!isDirty && sheetDirty && sheet?.hasErrors}
            conflict={!isDirty && sheetDirty && sheet?.conflict}
            onReload={sheet?.onReload}
            label={
              both
                ? tCommon('unsavedLoreAndSheet')
                : isDirty
                  ? tCommon('unsavedLore')
                  : tCommon('unsavedSheet')
            }
            saveLabel={both ? tCommon('saveAll') : undefined}
          />
        )
      }
    >
      <div className="flex flex-col gap-6">
        {/* Part of the character, not of the lore: there to read and edit while the lore loads, or
            fails to. Outside the fieldset, which would turn off its tags on a read-only sheet */}
        <ProficienciesSection />
        {draft ? (
          <div ref={narrative} tabIndex={-1} className="outline-none">
            <SheetFieldset>
              <LoreSection
                data={draft}
                readOnly={readOnly}
                onChange={(field, value) => update({ [field]: value })}
              />
            </SheetFieldset>
          </div>
        ) : loadFailed ? (
          <ErrorState
            title={t('loreLoadError')}
            action={
              <Button
                variant="outline"
                className="pointer-coarse:min-h-11"
                aria-disabled={isFetching}
                onClick={() => {
                  if (isFetching) return;
                  retried.current = true;
                  void refetch();
                }}
              >
                {isFetching ? tCommon('loading') : t('loreRetry')}
              </Button>
            }
          />
        ) : (
          <LoadingState thematic />
        )}
      </div>
    </SheetPage>
  );
}
