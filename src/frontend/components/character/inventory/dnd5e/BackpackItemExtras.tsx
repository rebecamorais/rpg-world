'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { type InventoryItem, isPendingEntry } from '@frontend/hooks/useInventory';

import { WeaponActions } from './WeaponActions';

/** What can be equipped: weapons, armor and shields (rolls design, section 5). */
const EQUIPPABLE: readonly string[] = ['weapon', 'armor', 'shield'];

/**
 * Under an item's rules in the character's backpack: "Equipped" for a weapon, armor or shield
 * (saved at once, like the rest of the backpack), and a weapon's actions.
 */
export function BackpackItemExtras({
  entry,
  onEquip,
}: {
  entry: InventoryItem;
  onEquip: (equipped: boolean) => void;
}) {
  const t = useTranslations('characters.inventory');
  const { item } = entry;
  if (!item || !EQUIPPABLE.includes(item.category)) return null;
  const name = item.name;

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant={entry.equipped ? 'character' : 'outline'}
        size="sm"
        className="h-8 self-start px-3"
        aria-pressed={entry.equipped}
        aria-label={t('equipNamed', { name })}
        disabled={isPendingEntry(entry)}
        onClick={() => onEquip(!entry.equipped)}
      >
        {entry.equipped && <AppIcon name="Check" aria-hidden="true" />}
        {entry.equipped ? t('equipped') : t('equip')}
      </Button>
      {item.category === 'weapon' && <WeaponActions entry={entry} item={item} />}
    </div>
  );
}
