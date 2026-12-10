'use client';

import { usePathname, useSearchParams } from 'next/navigation';

import { useTranslations } from 'next-intl';

import type { IconName } from '@frontend/components/ui/icon';
import { useDemo } from '@frontend/demo/DemoContext';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { CharacterTab } from '@frontend/types/character-sheet';

export interface SheetTabLink {
  id: CharacterTab;
  label: string;
  icon: IconName;
  href: string;
  isActive: boolean;
}

/** The party the sheet was opened from (`?party=`), kept from tab to tab (plan of #366, decision 7). */
export function useNavParty(): string | null {
  const party = useSearchParams()?.get('party');
  return party && /^[0-9a-f-]{36}$/i.test(party) ? party : null;
}

/** The sheet's tabs, for the side menu and the phone's tab bar alike. */
export function useSheetTabs(characterId: string, system?: string): SheetTabLink[] {
  const t = useTranslations('characters.tabs');
  const pathname = usePathname();
  const navParty = useNavParty();
  const { pagesPath, readOnly } = useSheetSource(characterId, system);
  const { isDemo } = useDemo();
  // Rolling by someone else's sheet is #367: the GM's read-only view of a player's sheet has none
  const battle = !readOnly || isDemo;
  const query = navParty ? `?party=${navParty}` : '';

  const tabs: Omit<SheetTabLink, 'isActive'>[] = [
    { id: CharacterTab.STATUS, label: t('status'), icon: 'Shield', href: pagesPath },
    ...(battle
      ? [
          {
            id: CharacterTab.BATTLE,
            label: t('battle'),
            icon: 'Dices' as const,
            href: `${pagesPath}/battle`,
          },
        ]
      : []),
    { id: CharacterTab.LORE, label: t('lore'), icon: 'Files', href: `${pagesPath}/lore` },
    { id: CharacterTab.SPELLS, label: t('spells'), icon: 'BookOpen', href: `${pagesPath}/spells` },
    {
      id: CharacterTab.INVENTORY,
      label: t('inventory'),
      icon: 'Backpack',
      href: `${pagesPath}/inventory`,
    },
  ];

  return tabs.map((tab) => ({
    ...tab,
    href: `${tab.href}${query}`,
    // Status is the sheet's root: every other tab's path starts with it
    isActive:
      tab.id === CharacterTab.STATUS ? pathname === tab.href : !!pathname?.startsWith(tab.href),
  }));
}
