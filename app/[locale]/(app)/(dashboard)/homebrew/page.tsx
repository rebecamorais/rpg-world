import type { Metadata } from 'next';

import { getTranslations } from 'next-intl/server';

import { getApi } from '@api';

import { HomebrewItemsPage } from '@frontend/components/homebrew/dnd5e/HomebrewItemsPage';
import { SeededQuery } from '@frontend/components/providers/SeededQuery';
import { PageContainer } from '@frontend/components/shared/PageContainer';
import { HOMEBREW_ITEMS_QUERY_KEY } from '@frontend/lib/query-keys';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('homebrew');
  return { title: t('title') };
}

async function loadItems() {
  const { authApi, homebrewApi } = await getApi();
  const user = await authApi.getSessionUser();
  return user ? homebrewApi.listItems(user.id).catch(() => null) : null;
}

/** What the person made: for now, weapons and items, private to them (plan homebrew-gap-analysis). */
export default async function HomebrewPage() {
  const [t, items] = await Promise.all([getTranslations('homebrew'), loadItems()]);
  return (
    <PageContainer title={t('title')} description={t('subtitle')}>
      <SeededQuery queryKey={HOMEBREW_ITEMS_QUERY_KEY} data={items}>
        <HomebrewItemsPage />
      </SeededQuery>
    </PageContainer>
  );
}
