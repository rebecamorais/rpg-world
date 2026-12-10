import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { type LocaleParams } from '@/i18n/routing';
import { setRequestLocale } from 'next-intl/server';

import { BattleLab } from '@frontend/dev/battle/BattleLab';
import { isBattleLabEnabled } from '@frontend/dev/battle/lab-access';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Internal lab for the Battle redesign and the 3D dice: simulated rolls. Not part of the product. */
export default async function BattleLabPage({ params }: LocaleParams) {
  if (!isBattleLabEnabled()) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return <BattleLab />;
}
