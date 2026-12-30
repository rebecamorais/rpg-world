'use client';

import { useTranslations } from 'next-intl';

import { Dialog } from '@frontend/components/ui/dialog';
import { useHomebrewList } from '@frontend/hooks/useHomebrew';
import type { Spell } from '@frontend/types/spells';

import { parseHomebrewSpellKey } from '@shared/systems/dnd5e/homebrew/homebrew-spell';

import { HomebrewRow, HomebrewSection } from '../HomebrewSection';
import { useHomebrewEditor } from '../useHomebrewEditor';
import { HomebrewSpellDialog } from './HomebrewSpellDialog';
import { useMechanicsSummary } from './useMechanicsSummary';

/** The person's spells: created here, learned from a character's spell search ("My homebrew"). */
export function HomebrewSpellsSection({ query }: { query: string }) {
  const t = useTranslations('homebrew');
  const tCharacters = useTranslations('characters');
  const tData = useTranslations('spellsData');
  const mechanicsOf = useMechanicsSummary();
  const { list, isLoading, failed, isFetching, refetch } = useHomebrewList('spells');
  const editor = useHomebrewEditor<Spell>('spells', {
    archiveDescription: t('spells.archiveDescription'),
    // The spell's `id` is its content key; the routes take the entry's uuid
    idOf: (spell) => parseHomebrewSpellKey(spell.id) ?? spell.id,
  });

  return (
    <>
      <HomebrewSection
        title={t('categories.spells')}
        list={list}
        isLoading={isLoading}
        failed={failed}
        isFetching={isFetching}
        refetch={refetch}
        query={query}
        loadingLabel={t('spells.loading')}
        loadError={t('spells.loadError')}
        newLabel={t('spells.new')}
        onNew={() => editor.open('new')}
        empty={{
          icon: 'Sparkles',
          title: t('spells.empty.title'),
          description: t('spells.empty.description'),
        }}
        row={(spell) => (
          <HomebrewRow
            key={spell.id}
            icon="Sparkles"
            name={spell.name}
            badges={[
              spell.homebrew?.levelUnknown
                ? tCharacters('levelUnknown')
                : spell.level === 0
                  ? t('spells.levelCantrip')
                  : t('spells.level', { level: spell.level }),
              tData(`schools.${spell.school}` as never),
              ...(spell.edition ? [t(`form.editions.${spell.edition}`)] : []),
            ]}
            summary={
              spell.classes && spell.classes.length > 0
                ? spell.classes.map((id) => tData(`classes.${id}` as never))
                : [t('spells.noClasses')]
            }
            details={mechanicsOf(spell)}
            updatedAt={spell.homebrew?.updatedAt}
            invalid={spell.homebrew?.invalid}
            onEdit={() => editor.open(spell)}
            onArchive={() => editor.remove(spell)}
          />
        )}
      />
      <Dialog open={editor.editing !== null} onOpenChange={(next) => !next && editor.closeOrAsk()}>
        {editor.editing !== null && (
          <HomebrewSpellDialog
            spell={editor.editing === 'new' ? null : editor.editing}
            saving={editor.saving}
            serverError={editor.serverError}
            conflict={editor.conflict}
            onLoadLatest={editor.loadLatest}
            onSave={editor.save}
            onCancel={editor.closeOrAsk}
            onDirtyChange={editor.onDirtyChange}
          />
        )}
      </Dialog>
    </>
  );
}
