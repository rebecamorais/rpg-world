'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';
import { Input } from '@frontend/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@frontend/components/ui/tabs';

import { HomebrewItemsSection } from './dnd5e/HomebrewItemsSection';
import { HomebrewSpellsSection } from './dnd5e/HomebrewSpellsSection';

export const HOMEBREW_CATEGORIES = ['items', 'spells'] as const;
export type HomebrewCategory = (typeof HOMEBREW_CATEGORIES)[number];

/**
 * The person's own content, one library: a tab per kind that works today, one search for all, and
 * the same rows, forms and delete everywhere. The tab is kept in the address (`?category=spells`),
 * so a reload or a link opens the same one.
 */
export function HomebrewLibrary({ initial }: { initial: HomebrewCategory }) {
  const t = useTranslations('homebrew');
  const [category, setCategory] = useState<HomebrewCategory>(initial);
  const [query, setQuery] = useState('');

  const choose = (next: string) => {
    const value = next as HomebrewCategory;
    setCategory(value);
    const url = new URL(window.location.href);
    if (value === 'items') url.searchParams.delete('category');
    else url.searchParams.set('category', value);
    window.history.replaceState(null, '', url);
  };

  return (
    <Tabs value={category} onValueChange={choose} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabsList className="self-start">
          {HOMEBREW_CATEGORIES.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`categories.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="relative sm:w-64">
          <AppIcon
            name="Search"
            size={16}
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('search')}
            aria-label={t('search')}
            className="pl-9"
          />
        </div>
      </div>
      <TabsContent value="items">
        <HomebrewItemsSection query={query} />
      </TabsContent>
      <TabsContent value="spells">
        <HomebrewSpellsSection query={query} />
      </TabsContent>
    </Tabs>
  );
}
