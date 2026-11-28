import type { Metadata } from 'next';

import type { LocaleParams } from '@/i18n/routing';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Attribution } from '@frontend/components/legal/Attribution';
import {
  LegalDocument,
  LegalList,
  LegalParagraph,
  type LegalSection,
} from '@frontend/components/legal/LegalDocument';
import { richLinks } from '@frontend/components/shared/rich-links';
import { publicPageMetadata } from '@frontend/lib/public-metadata';

import { SOURCES } from '@shared/content/source-manifest';

// Links inside the game content credits, one per tag in the messages
const CREDIT_HREFS = {
  api: 'https://www.dnd5eapi.co',
  database: 'https://github.com/5e-bits/5e-database',
  fivetools: 'https://github.com/5etools-mirror-3/5etools-src',
  foundry: 'https://gitlab.com/fvtt-brasil/dnd5e',
  decito: 'https://github.com/decito/dnd5e-pt-br',
  foundryEs: 'https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es',
  community: 'https://hosted.weblate.org/engage/rpgworldapp/',
  notice: 'https://github.com/rebecamorais/rpg-world/blob/main/NOTICE.md',
};

// The official attributions, untranslated, in the order Wizards' documents were adopted
const OFFICIAL_ATTRIBUTIONS = [
  ['srd-5.1', 'en'],
  ['srd-5.2', 'en'],
  ['srd-5.1', 'es'],
].flatMap(([id, locale]) => {
  const attribution = SOURCES.find((source) => source.id === id)?.attributions[locale];
  return attribution ? [attribution] : [];
});

const CREDIT_LINKS = richLinks(CREDIT_HREFS);

// The sections with a single paragraph, in order between "conduct" and "gameContent"
const PLAIN_SECTIONS = ['content', 'donations', 'liability', 'age', 'updates', 'law'] as const;

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'terms' });
  return publicPageMetadata({
    locale,
    path: '/terms',
    title: t('title'),
    description: t('metaDescription'),
  });
}

export default async function TermsPage({ params }: LocaleParams) {
  setRequestLocale((await params).locale);
  const t = await getTranslations('terms');
  const commonT = await getTranslations('common');
  // Every item of a list in the messages, so none is left out when one is added
  const items = (list: string) =>
    (t.raw(list) as unknown[]).map((_, index) => t.rich(`${list}.${index}`, CREDIT_LINKS));

  const sections: LegalSection[] = [
    {
      id: 'acceptance',
      title: t('sections.acceptance.title'),
      body: <LegalParagraph>{t('sections.acceptance.content')}</LegalParagraph>,
    },
    {
      id: 'conduct',
      title: t('sections.conduct.title'),
      body: (
        <>
          <LegalParagraph>{t('sections.conduct.content')}</LegalParagraph>
          <LegalList items={items('sections.conduct.items')} />
        </>
      ),
    },
    ...PLAIN_SECTIONS.map((id) => ({
      id,
      title: t(`sections.${id}.title`),
      body: <LegalParagraph>{t(`sections.${id}.content`)}</LegalParagraph>,
    })),
    {
      id: 'game-content',
      title: t('sections.gameContent.title'),
      body: (
        <>
          <LegalParagraph>{t('sections.gameContent.content')}</LegalParagraph>
          <div className="break-words">
            <LegalList
              items={[
                ...OFFICIAL_ATTRIBUTIONS.map((attribution) => (
                  <Attribution key={attribution.text} {...attribution} />
                )),
                ...items('sections.gameContent.items'),
              ]}
            />
          </div>
        </>
      ),
    },
  ];

  return (
    <LegalDocument
      title={t('title')}
      lastUpdated={t('lastUpdated')}
      tocLabel={commonT('onThisPage')}
      sections={sections}
    />
  );
}
