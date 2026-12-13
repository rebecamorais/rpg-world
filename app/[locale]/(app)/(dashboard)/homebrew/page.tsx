import type { Metadata } from 'next';

import { getTranslations } from 'next-intl/server';

import { getApi } from '@api';

import { HomebrewLibrary } from '@frontend/components/homebrew/HomebrewLibrary';
import {
  HOMEBREW_CATEGORIES,
  type HomebrewCategory,
} from '@frontend/components/homebrew/homebrew-categories';
import { SeededQuery } from '@frontend/components/providers/SeededQuery';
import { PageContainer } from '@frontend/components/shared/PageContainer';
import { HOMEBREW_ITEMS_QUERY_KEY, HOMEBREW_SPELLS_QUERY_KEY } from '@frontend/lib/query-keys';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('homebrew');
  return { title: t('title') };
}

async function loadLibrary() {
  const { authApi, homebrewApi } = await getApi();
  const user = await authApi.getSessionUser();
  if (!user) return { items: null, spells: null };
  const [items, spells] = await Promise.all([
    homebrewApi.listItems(user.id).catch(() => null),
    homebrewApi.listSpells(user.id).catch(() => null),
  ]);
  return { items, spells };
}

/** What the person made, private to them: weapons and items, spells (plan homebrew-gap-analysis). */
export default async function HomebrewPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const [t, library, { category }] = await Promise.all([
    getTranslations('homebrew'),
    loadLibrary(),
    searchParams,
  ]);
  const initial: HomebrewCategory = HOMEBREW_CATEGORIES.includes(category as HomebrewCategory)
    ? (category as HomebrewCategory)
    : 'items';
  return (
    <PageContainer title={t('title')} description={t('subtitle')}>
      <SeededQuery queryKey={HOMEBREW_ITEMS_QUERY_KEY} data={library.items}>
        <SeededQuery queryKey={HOMEBREW_SPELLS_QUERY_KEY} data={library.spells}>
          <HomebrewLibrary initial={initial} />
        </SeededQuery>
      </SeededQuery>
    </PageContainer>
  );
}
