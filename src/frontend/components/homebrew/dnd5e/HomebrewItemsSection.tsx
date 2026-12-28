'use client';

import { useTranslations } from 'next-intl';

import { Dialog } from '@frontend/components/ui/dialog';
import type { IconName } from '@frontend/components/ui/icon';
import { useHomebrewItems } from '@frontend/hooks/useHomebrewItems';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { weaponKindIsGuess } from '@shared/systems/dnd5e/actions/weapon-bases';
import { HOMEBREW_ITEM_CATEGORIES } from '@shared/systems/dnd5e/homebrew/homebrew-item';

import { HomebrewRow, HomebrewSection } from '../HomebrewSection';
import { useHomebrewEditor } from '../useHomebrewEditor';
import { HomebrewItemDialog } from './HomebrewItemDialog';

const ICONS: Partial<Record<ItemDto['category'], IconName>> = {
  weapon: 'Sword',
  armor: 'Shield',
  shield: 'Shield',
};

const categoryOf = (item: ItemDto) =>
  HOMEBREW_ITEM_CATEGORIES.find((category) => category === item.category) ?? 'gear';

/** The person's weapons, armor and items (Create → Save → Find → Edit; "Use" is the backpack's Add item). */
export function HomebrewItemsSection({ query }: { query: string }) {
  const t = useTranslations('homebrew');
  const tProperties = useTranslations('characters.inventory.properties');
  const tDamage = useTranslations('spellsData.damageTypes');
  const tWeapons = useTranslations('proficiencies.weapons');
  const tArmor = useTranslations('proficiencies.armor');
  const tStats = useTranslations('combatStats');
  const armorSummary = ({ category, armorType, ac, acBonus }: ItemDto) => [
    category === 'armor' && armorType && tArmor(armorType),
    category === 'armor' && ac !== null && `${tStats('armorClass')} ${ac}`,
    category === 'shield' && ac !== null && `${tStats('armorClass')} +${ac}`,
    acBonus && t('magicBonus', { value: acBonus.value }),
  ];
  const { list, isLoading, failed, isFetching, refetch } = useHomebrewItems();
  const editor = useHomebrewEditor<ItemDto>('items', {
    archiveDescription: t('archive.description'),
  });

  return (
    <>
      <HomebrewSection
        title={t('categories.items')}
        list={list}
        isLoading={isLoading}
        failed={failed}
        isFetching={isFetching}
        refetch={refetch}
        query={query}
        loadingLabel={t('loading')}
        loadError={t('loadError')}
        newLabel={t('new')}
        onNew={() => editor.open('new')}
        empty={{ icon: 'Sword', title: t('empty.title'), description: t('empty.description') }}
        row={(item) => (
          <HomebrewRow
            key={item.id}
            icon={ICONS[item.category] ?? 'Backpack'}
            name={item.name}
            badges={[t(`form.categories.${categoryOf(item)}`), t(`form.editions.${item.edition}`)]}
            summary={[
              item.weaponCategory && tWeapons(item.weaponCategory),
              item.weaponKind && t(`form.weaponKinds.${item.weaponKind}`),
              // An old dart may be here as a melee weapon: said, so its author can find it
              item.category === 'weapon' &&
                !item.weaponKind &&
                weaponKindIsGuess(item.properties) &&
                t('weaponKindUnset'),
              item.damage && `${item.damage.dice} ${tDamage(item.damage.type as never)}`,
              ...item.properties.map((code) => tProperties(code as never)),
              ...armorSummary(item),
            ].filter((part): part is string => Boolean(part))}
            updatedAt={item.homebrew?.updatedAt}
            invalid={item.homebrew?.invalid}
            onEdit={() => editor.open(item)}
            onArchive={() => editor.remove(item)}
          />
        )}
      />
      <Dialog open={editor.editing !== null} onOpenChange={(next) => !next && editor.closeOrAsk()}>
        {editor.editing !== null && (
          <HomebrewItemDialog
            item={editor.editing === 'new' ? null : editor.editing}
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
