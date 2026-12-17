'use client';

import { useId } from 'react';

import { useTranslations } from 'next-intl';

import { Label } from '@frontend/components/ui/label';
import { SelectField } from '@frontend/components/ui/select-field';
import { Skeleton } from '@frontend/components/ui/skeleton';
import { useCharacterMeta } from '@frontend/context/CharacterContext';
import { type InventoryItem, useInventory } from '@frontend/hooks/useInventory';
import { useItems } from '@frontend/hooks/useItems';
import { useSheetSource } from '@frontend/hooks/useSheetSource';

/**
 * Which armor a generic magic armor ("Armor, +1", Mithral Armor, the 2024 Dwarven Plate) is made
 * of: only the ones the item accepts, by their ids, never guessed from a name. Saved at once, for
 * one of the entry's items: the only one changes in place, one of a stack joins the stack of that
 * armor. Shown in the item's details and where the
 * AC says it needs it; not on a sheet the person only reads.
 */
export function ArmorBasePicker({ entry }: { entry: InventoryItem }) {
  const t = useTranslations('characters.inventory.armorBase');
  const id = useId();
  const { id: characterId } = useCharacterMeta();
  const { readOnly } = useSheetSource(characterId);
  const { setArmorBase } = useInventory(characterId);
  const { byKey, isLoading } = useItems();
  const { item } = entry;
  const options = item?.armorBase?.options;
  if (!item || !options || readOnly) return null;

  // The options are the bases' keys, in the item's own book
  const labelOf = (base: string) => {
    const found = byKey.get(base);
    return found
      ? `${found.name} (${t('ac', { value: found.ac ?? '—' })})`
      : base.slice(base.lastIndexOf(':') + 1);
  };
  const focusEntry = (saved: InventoryItem) =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-focus-key="${saved.id}"]`)?.focus(),
    );

  return (
    <div className="flex max-w-sm flex-col gap-1.5">
      <Label htmlFor={id}>{t('label')}</Label>
      {/* The names come from the catalog: the field waits for them, rather than showing ids */}
      {isLoading ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <SelectField
          id={id}
          value={item.armorBase?.chosen ?? ''}
          placeholder={t('choose')}
          onValueChange={(base) => setArmorBase(entry.id, base, focusEntry)}
          options={options.map((base) => ({ value: base, label: labelOf(base) }))}
          aria-describedby={`${id}-hint`}
          className="w-full"
        />
      )}
      <p id={`${id}-hint`} className="text-muted-foreground text-caption">
        {entry.quantity > 1 ? t('hintOne', { count: entry.quantity }) : t('hint')}
      </p>
    </div>
  );
}
