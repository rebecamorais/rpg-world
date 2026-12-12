'use client';

import { ReactNode } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { ResourceBoxesEditor } from '@frontend/components/character/resources/ResourceBoxesEditor';
import { SaveCharacterButton } from '@frontend/components/character/sheet/SaveControls';
import ImageUpload from '@frontend/components/shared/ImageUpload';
import { PageContainer } from '@frontend/components/shared/PageContainer';
import { SectionCard } from '@frontend/components/ui/section-card';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import AppLink from '@frontend/demo/AppLink';
import { useSheetSource } from '@frontend/hooks/useSheetSource';

import { EDITIONS } from '@shared/systems/dnd5e/content/editions';

import { AccentColorPicker } from './AccentColorPicker';
import { AppearancePreview } from './AppearancePreview';
import { SheetBackgroundSettings } from './SheetBackgroundSettings';

function Section({
  id,
  title,
  hint,
  children,
}: {
  id?: string;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <SectionCard id={id}>
      <SectionCard.Header>
        <SectionCard.Title>{title}</SectionCard.Title>
      </SectionCard.Header>
      <SectionCard.Body className="flex flex-col gap-4">
        <p className="text-caption text-muted-foreground">{hint}</p>
        {children}
      </SectionCard.Body>
    </SectionCard>
  );
}

/** The rules edition the class boxes follow. Native radios: there is no radio primitive in ui. */
function EditionSettings() {
  const t = useTranslations('sheetSettings');
  const { edition } = useLoadedCharacter();
  const { update } = useCharacterActions();

  return (
    <div role="radiogroup" aria-label={t('classResourcesTitle')} className="flex flex-wrap gap-2">
      {EDITIONS.map((value) => (
        <label
          key={value}
          className="border-border has-checked:border-character-flare has-checked:bg-muted has-focus-visible:ring-ring flex min-h-8 cursor-pointer items-center gap-2 rounded-md border px-3 py-1 text-sm has-focus-visible:ring-2 pointer-coarse:min-h-11"
        >
          <input
            type="radio"
            name="edition"
            value={value}
            checked={edition === value}
            onChange={() => update({ edition: value })}
            className="accent-character-flare"
          />
          {t(`edition${value}`)}
        </label>
      ))}
    </div>
  );
}

/**
 * The character's image. Saved as soon as it is cropped or removed, not left in the sheet's draft:
 * the file is already uploaded, and leaving without Save would lose it.
 */
function CharacterImageUpload() {
  const t = useTranslations('avatarUpload');
  const { id } = useCharacterMeta();
  const { avatarUrl, name } = useLoadedCharacter();
  const { saveNow } = useCharacterActions();

  const save = async (url: string, message: string) => {
    try {
      await saveNow({ avatarUrl: url });
      toast.success(message);
    } catch {
      // The save already showed the error, with "Try again"
    }
  };

  return (
    <ImageUpload
      currentUrl={avatarUrl}
      name={name}
      target="character"
      targetId={id}
      onUploadSuccess={(url) => save(url, t('saved'))}
      onRemove={() => save('', t('removed'))}
      keepFullImage
    />
  );
}

/**
 * The sheet's settings: how it looks and which edition its class resources follow. Opened by the
 * gear on the sheet and left out of its menu. The page exists only under the owner's route, so
 * whoever only reads a sheet never reaches it.
 */
export function AppearanceTab() {
  const t = useTranslations('characterAppearance');
  const ts = useTranslations('sheetSettings');
  const { id } = useCharacterMeta();
  const { system } = useLoadedCharacter();
  const { pagesPath } = useSheetSource(id, system);

  return (
    <PageContainer
      title={t('title')}
      description={t('description')}
      titleClassName="text-character-flare"
      eyebrow={
        <AppLink
          href={pagesPath}
          className="focus-ring touch-target hover:text-foreground underline"
        >
          {t('back')}
        </AppLink>
      }
      actions={<SaveCharacterButton />}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Phones: on top and pinned, so each choice is seen while scrolling the controls */}
        <div className="sticky top-2 z-10 lg:order-last">
          <AppearancePreview />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section
            id="class-resources"
            title={ts('classResourcesTitle')}
            hint={ts('classResourcesHint')}
          >
            <EditionSettings />
            <ResourceBoxesEditor />
          </Section>
          <Section title={t('colorTitle')} hint={t('colorHint')}>
            <AccentColorPicker />
          </Section>
          <Section title={t('imageTitle')} hint={t('imageHint')}>
            <div className="self-start">
              <CharacterImageUpload />
            </div>
          </Section>
          <Section title={t('backgroundTitle')} hint={t('backgroundHint')}>
            <SheetBackgroundSettings />
          </Section>
        </div>
      </div>
    </PageContainer>
  );
}
