import type { Metadata } from 'next';
import Link from 'next/link';

import { type LocaleParams, localizedHref } from '@/i18n/routing';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import {
  AVAILABLE_FEATURES,
  FeatureGrid,
  PLANNED_FEATURES,
} from '@frontend/components/landing/FeatureGrid';
import { FeatureShowcase } from '@frontend/components/landing/FeatureShowcase';
import { PlayCta } from '@frontend/components/layout/PlayCta';
import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { GITHUB_REPO } from '@frontend/constants/site';
import { publicPageMetadata } from '@frontend/lib/public-metadata';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'features' });
  return publicPageMetadata({
    locale,
    path: '/features',
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

/** Public page: what the app does, so visitors can see it before creating an account. */
export default async function FeaturesPage({ params }: LocaleParams) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('features');

  return (
    <div className="container mx-auto flex max-w-6xl flex-1 flex-col gap-16 px-4 py-16 sm:px-8 sm:py-20">
      <header className="flex max-w-3xl flex-col gap-4">
        <p className="text-label text-primary-flare">{t('eyebrow')}</p>
        <h1 className="text-display">{t('title')}</h1>
        <p className="text-muted-foreground text-lg">{t('subtitle')}</p>
      </header>

      <section aria-labelledby="showcase-title" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 id="showcase-title" className="text-title">
            {t('showcase.title')}
          </h2>
          <p className="text-muted-foreground">{t('showcase.subtitle')}</p>
        </div>
        <FeatureShowcase />
      </section>

      <section aria-labelledby="available-title" className="flex flex-col gap-6">
        <h2 id="available-title" className="text-title">
          {t('availableTitle')}
        </h2>
        {/* 3 columns: 15 cards fill the rows of 3; in 4 the last one had a hole */}
        <FeatureGrid features={AVAILABLE_FEATURES} group="items" className="lg:grid-cols-3" />
      </section>

      <section aria-labelledby="planned-title" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 id="planned-title" className="text-title">
            {t('plannedTitle')}
          </h2>
          <p className="text-muted-foreground">{t('plannedSubtitle')}</p>
        </div>
        <FeatureGrid features={PLANNED_FEATURES} group="planned" className="lg:grid-cols-3" />
      </section>

      <section
        aria-labelledby="open-title"
        className="border-border bg-muted/30 flex flex-col gap-4 rounded-xl border p-6 sm:p-8"
      >
        <h2 id="open-title" className="text-title">
          {t('openTitle')}
        </h2>
        <p className="text-muted-foreground max-w-3xl">{t('openDescription')}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <a href={GITHUB_REPO} target="_blank" rel="noopener noreferrer">
              {t('openSource')}
              <AppIcon name="ExternalLink" size={14} aria-hidden="true" />
            </a>
          </Button>
          <Button asChild variant="ghost">
            <Link href={localizedHref('/terms', locale)}>{t('credits')}</Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="cta-title" className="flex flex-col items-center gap-6 text-center">
        <h2 id="cta-title" className="text-title">
          {t('ctaTitle')}
        </h2>
        <PlayCta
          startLabel={t('ctaStart')}
          signedInLabel={t('ctaCharacters')}
          demoLabel={t('ctaDemo')}
        />
      </section>
    </div>
  );
}
