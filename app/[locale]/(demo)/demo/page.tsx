import Link from 'next/link';

import { type LocaleParams, localizedHref } from '@/i18n/routing';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { PartyPage } from '@frontend/components/party/PartyPage';
import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { DEMO_PARTY_ID, DEMO_ROLL_HERO } from '@frontend/demo/ids';

export default async function DemoPartyRoute({ params }: LocaleParams) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('demo');

  return (
    <div className="flex flex-col gap-6">
      {/* Rolling was two screens away (a card's sheet, then its Battle tab): one tap from here */}
      <Button asChild size="lg" className="self-start">
        <Link href={localizedHref(`/demo/characters/${DEMO_ROLL_HERO}/battle`, locale)}>
          <AppIcon name="Dices" size={18} aria-hidden="true" />
          {t('rollAttack')}
        </Link>
      </Button>
      <PartyPage partyId={DEMO_PARTY_ID} />
    </div>
  );
}
