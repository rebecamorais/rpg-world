import type { Metadata } from 'next';

import { getTranslations } from 'next-intl/server';

import { BattleView } from '@frontend/components/character/battle/dnd5e/BattleView';
import { SheetPage } from '@frontend/components/character/sheet/SheetPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('characters.tabs');
  return { title: t('battle') };
}

/** The Battle tab (#366): the sheet's numbers with a die beside each, read only. */
export default async function CharacterBattlePage() {
  const t = await getTranslations('characters.tabs');

  return (
    <SheetPage icon="Dices" tab={t('battle')}>
      <BattleView />
    </SheetPage>
  );
}
