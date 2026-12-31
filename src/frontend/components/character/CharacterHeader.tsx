'use client';

import { useState } from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import { CharacterPortrait } from '@frontend/components/character/CharacterPortrait';
import { ChoiceSelect } from '@frontend/components/character/ChoiceSelect';
import { Button } from '@frontend/components/ui/button';
import { Card, CardContent } from '@frontend/components/ui/card';
import { FieldLabel, InlineField } from '@frontend/components/ui/field';
import { HelpHint } from '@frontend/components/ui/hint';
import { NumberInput } from '@frontend/components/ui/number-input';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { Progress } from '@frontend/components/ui/progress';
import {
  BACKGROUND_ICONS,
  CLASS_ICONS,
  CharacterAlignment,
  CharacterBackground,
  CharacterRace,
  RACE_ICONS,
} from '@frontend/constants/character-choices';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useCharacterChoices } from '@frontend/hooks/useCharacterChoices';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { setLevel } from '@frontend/lib/character-sheet-updates';
import { CharacterClass } from '@frontend/types/spells';

import { getProficiencyBonus } from '@shared/systems/dnd5e/calculations';
import { isMulticlass, separateLevels } from '@shared/systems/dnd5e/class-levels';

import { ImageViewerDialog } from '../shared/ImageViewerDialog';
import { AdjustableAvatarViewer } from './AdjustableAvatarViewer';
import { AddClassButton, ClassLevelsField, ClassLevelsInvite } from './identity/dnd5e/ClassLevels';
import { SheetFieldset } from './sheet/SheetFieldset';

/** Same limit as the API's character schema, so a save never fails on length. */
const TEXT_MAX = 100;

/** A field of the identity as plain text: a dash when nothing was picked, never "Define…". */
function ReadOnlyValue({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="text-heading text-foreground break-words">{value || '—'}</dd>
    </div>
  );
}

/** "Proficiency bonus", with what it is on tap. */
function ProficiencyBonusLabel() {
  const t = useTranslations('characterHeader');
  return (
    <span className="inline-flex items-center gap-1">
      {t('proficiencyBonus')}
      <HelpHint label={t('proficiencyBonus')} hint={t('proficiencyBonusHint')} />
    </span>
  );
}

/**
 * The identity of a sheet nobody edits here (the GM's view, the party's sheet panel): the same
 * facts as the fields, as text. A select with its chevron or a stepper that does nothing looked
 * editable and broken.
 */
function ReadOnlyIdentity({
  level,
  pb,
  xp,
  nextLevelXp,
  progress,
  race,
  characterClass,
  multiclass,
  background,
  alignment,
}: {
  level: number;
  pb: number;
  xp: number;
  nextLevelXp: number;
  progress: number;
  race: string | undefined;
  characterClass: string | undefined;
  /** More than one class: the text says them all, where the list would show only the first. */
  multiclass: boolean;
  background: string | undefined;
  alignment: string | undefined;
}) {
  const t = useTranslations('characterHeader');
  const format = useFormatter();
  const choices = useCharacterChoices();
  // A listed option (or old free text that matches one, like "Mago") in the reader's language,
  // the same one the select would show; the player's own text as typed
  const raceId = choices.raceOf(race);
  const classId = multiclass ? null : choices.classOf(characterClass);
  const backgroundId = choices.backgroundOf(background);
  const alignmentId = choices.alignmentOf(alignment);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
      <div className="flex flex-col justify-between gap-4">
        <dl className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <ReadOnlyValue label={t('level')} value={format.number(level || 1)} />
          <ReadOnlyValue label={t('proficiencyBonus')} value={`+${pb}`} />
        </dl>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label text-muted-foreground">{t('xp')}</span>
            <span className="text-xs font-medium">
              <span className="text-character-flare font-mono">{format.number(xp)}</span>
              <span className="text-muted-foreground"> / {format.number(nextLevelXp)}</span>
            </span>
          </div>
          <Progress
            aria-label={t('xpProgress')}
            value={progress}
            className="h-2"
            indicatorClassName="bg-character"
          />
        </div>
      </div>
      <dl className="grid grid-cols-2 content-between gap-x-4 gap-y-4">
        <ReadOnlyValue label={t('race')} value={raceId ? choices.raceLabelOf(raceId) : race} />
        <ReadOnlyValue
          label={t('class')}
          value={classId ? choices.classLabelOf(classId) : characterClass}
        />
        <ReadOnlyValue
          label={t('background')}
          value={backgroundId ? choices.backgroundLabelOf(backgroundId) : background}
        />
        <ReadOnlyValue
          label={t('alignment')}
          value={alignmentId ? choices.alignmentLabelOf(alignmentId) : alignment}
        />
      </dl>
    </div>
  );
}

export default function CharacterHeader() {
  const character = useLoadedCharacter();
  const {
    name,
    class: classNameStr,
    level,
    race,
    background,
    alignment,
    xp = 0,
    avatarUrl,
  } = character;
  const levels = separateLevels(character);
  const { update } = useCharacterActions();
  const { id } = useCharacterMeta();
  // Read only (the GM, the party's sheet panel): the identity as text, nothing to customize
  const { readOnly } = useSheetSource(id);
  const pb = getProficiencyBonus(level);
  const t = useTranslations('characterHeader');
  const format = useFormatter();
  const choices = useCharacterChoices();
  const tImage = useTranslations('avatarUpload');
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  // A sheet with no class yet opens on the fields: there is nothing to sum up
  const [identityOpen, setIdentityOpen] = useState(!readOnly && !classNameStr);

  // Simple XP progress calculation
  const xpThresholds = [
    0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
    165000, 195000, 225000, 265000, 305000, 355000,
  ];
  const currentLevelXp = xpThresholds[level - 1] || 0;
  const nextLevelXp = xpThresholds[level] || xpThresholds[xpThresholds.length - 1];
  const progress = Math.min(
    100,
    Math.max(0, ((xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100),
  );

  // The fields wait behind a button on every screen: at the table, the hit points matter more,
  // and reading who the character is never edits it
  const summary = [
    // With no class, a bare "3" would say nothing
    // With the levels apart the text has each one, and the total goes after it
    ...(levels
      ? [classNameStr, `${t('level')} ${level}`]
      : [[choices.classLabel(classNameStr) || t('level'), level].join(' ')]),
    choices.raceLabel(race),
  ]
    .filter(Boolean)
    .join(' · ');
  const toggleLabel = readOnly
    ? identityOpen
      ? t('hideIdentity')
      : t('showIdentity')
    : identityOpen
      ? t('closeIdentity')
      : t('editIdentity');

  return (
    <Card className="overflow-hidden shadow-sm">
      <CardContent className="flex flex-col gap-5 p-4">
        <div className="flex items-center gap-4">
          {/* The button sits over the avatar instead of wrapping it: the initials would be its
              visible text and not match the aria-label (WCAG 2.5.3). The avatar is hidden from
              screen readers: the h1 already names the character */}
          <div className="relative shrink-0 rounded-lg transition-transform has-[button:active]:scale-95 has-[button:hover]:scale-105">
            <CharacterPortrait
              avatarUrl={avatarUrl}
              characterClass={classNameStr}
              className="h-16 w-16 shrink-0 md:h-20 md:w-20"
            />
            {avatarUrl ? (
              <button
                type="button"
                onClick={() => setIsViewerOpen(true)}
                aria-label={tImage('view')}
                className="focus-ring absolute inset-0 cursor-zoom-in rounded-lg"
              />
            ) : null}
            {readOnly ? (
              <ImageViewerDialog
                src={avatarUrl}
                alt={name}
                open={isViewerOpen}
                onOpenChange={setIsViewerOpen}
              />
            ) : (
              <AdjustableAvatarViewer
                characterId={id}
                src={avatarUrl}
                alt={name}
                open={isViewerOpen}
                onOpenChange={setIsViewerOpen}
              />
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              {summary && <p className="text-heading text-foreground min-w-0">{summary}</p>}
              <Button
                variant="outline"
                size="sm"
                aria-expanded={identityOpen}
                aria-controls="char-identity"
                onClick={() => setIdentityOpen((open) => !open)}
              >
                {toggleLabel}
              </Button>
            </div>
            {/* Open, the fields below say the same */}
            {!identityOpen && (
              <div className="text-caption flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-muted-foreground flex items-center gap-1">
                  <ProficiencyBonusLabel />
                  <span className="text-character-flare font-mono font-bold">+{pb}</span>
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {t('xpSummary', { xp, next: nextLevelXp })}
                </span>
              </div>
            )}
          </div>
        </div>

        {!readOnly && <ClassLevelsInvite />}

        {/* The fields only: the image can be viewed on a read-only sheet too. Closed, they are gone,
            not just hidden: an invalid one left behind would hold the whole sheet's save unseen */}
        <div id="char-identity" className="min-w-0" hidden={!identityOpen}>
          {!identityOpen ? null : readOnly ? (
            <ReadOnlyIdentity
              level={level}
              pb={pb}
              xp={xp}
              nextLevelXp={nextLevelXp}
              progress={progress}
              race={race}
              characterClass={classNameStr}
              multiclass={isMulticlass(character)}
              background={background}
              alignment={alignment}
            />
          ) : (
            <SheetFieldset>
              <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
                {/* Left Column: Core Stats */}
                {/* Spread over the avatar's height, so the card has no empty corner */}
                <div className="flex flex-col justify-between gap-4">
                  {/* The name is the page's h1 (SheetPage); here it is edited like the other fields */}
                  <InlineField
                    id="char-name"
                    maxLength={TEXT_MAX}
                    // A character's name, not the user's: keep the browser's personal autofill away
                    autoComplete="off"
                    label={t('name')}
                    value={name || ''}
                    onChange={(e) => update({ name: e.target.value })}
                    placeholder={t('namePlaceholder')}
                    className="text-heading"
                  />

                  {/* Level & PB Row: wraps on a narrow card, so the bonus is never cut off */}
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <div className="flex shrink-0 items-center gap-2">
                      {levels ? (
                        // The sum of the classes: it changes with them, in the dialog
                        <>
                          <span className="text-label text-muted-foreground">{t('level')}</span>
                          <span className="text-heading tabular-nums">{format.number(level)}</span>
                        </>
                      ) : (
                        <>
                          <FieldLabel htmlFor="char-level">{t('level')}</FieldLabel>
                          <NumberStepper
                            id="char-level"
                            min={1}
                            max={20}
                            value={level || 1}
                            onChange={(val) => update(setLevel(val))}
                            size="sm"
                            containerClassName="py-0 gap-2"
                          />
                        </>
                      )}
                    </div>

                    <div className="flex flex-1 items-center gap-2">
                      <span className="text-label text-muted-foreground">
                        <ProficiencyBonusLabel />
                      </span>
                      <div className="bg-muted/40 text-character-flare flex h-8 min-w-8 items-center justify-center rounded-md px-2 font-mono text-sm font-bold">
                        +{pb}
                      </div>
                    </div>
                  </div>

                  {/* XP Section */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <FieldLabel htmlFor="char-xp">{t('xp')}</FieldLabel>
                      <div className="flex items-center gap-1 text-xs font-medium">
                        <NumberInput
                          ghost
                          grouped
                          id="char-xp"
                          min={0}
                          max={10_000_000}
                          value={xp}
                          onValueChange={(next) => update({ xp: next })}
                          className="text-character-flare h-5 w-16 text-right font-mono text-xs md:text-xs pointer-coarse:h-11 pointer-coarse:w-24 pointer-coarse:text-base"
                        />
                        <span className="text-muted-foreground">
                          / {format.number(nextLevelXp)}
                        </span>
                      </div>
                    </div>
                    <Progress
                      aria-label={t('xpProgress')}
                      value={progress}
                      className="h-2"
                      indicatorClassName="bg-character"
                    />
                  </div>
                </div>

                {/* Right Column: Information Grid */}
                <div className="grid grid-cols-2 content-between gap-x-4 gap-y-4">
                  <ChoiceSelect
                    id="char-race"
                    maxLength={TEXT_MAX}
                    label={t('race')}
                    value={race || ''}
                    matched={choices.raceOf(race)}
                    options={Object.values(CharacterRace).map((value) => ({
                      value,
                      label: choices.raceLabelOf(value),
                      icon: RACE_ICONS[value],
                    }))}
                    onChange={(value) => update({ race: value })}
                    placeholder={t('racePlaceholder')}
                    otherLabel={t('otherOption')}
                    otherPlaceholder={t('raceOtherPlaceholder')}
                  />
                  {levels ? (
                    <ClassLevelsField />
                  ) : (
                    <div className="flex min-w-0 flex-col gap-2">
                      <ChoiceSelect
                        id="char-class"
                        maxLength={TEXT_MAX}
                        label={t('class')}
                        value={classNameStr || ''}
                        matched={choices.classOf(classNameStr)}
                        options={Object.values(CharacterClass).map((value) => ({
                          value,
                          label: choices.classLabelOf(value),
                          icon: CLASS_ICONS[value],
                        }))}
                        onChange={(value) => update({ class: value })}
                        placeholder={t('classPlaceholder')}
                        otherLabel={t('otherOption')}
                        otherPlaceholder={t('classOtherPlaceholder')}
                      />
                      <AddClassButton />
                    </div>
                  )}
                  <ChoiceSelect
                    id="char-background"
                    maxLength={TEXT_MAX}
                    label={t('background')}
                    value={background || ''}
                    matched={choices.backgroundOf(background)}
                    options={Object.values(CharacterBackground).map((value) => ({
                      value,
                      label: choices.backgroundLabelOf(value),
                      icon: BACKGROUND_ICONS[value],
                    }))}
                    onChange={(value) => update({ background: value })}
                    placeholder={t('backgroundPlaceholder')}
                    otherLabel={t('otherOption')}
                    otherPlaceholder={t('backgroundOtherPlaceholder')}
                  />
                  <ChoiceSelect
                    id="char-alignment"
                    maxLength={TEXT_MAX}
                    label={t('alignment')}
                    value={alignment || ''}
                    matched={choices.alignmentOf(alignment)}
                    options={Object.values(CharacterAlignment).map((value) => ({
                      value,
                      label: choices.alignmentLabelOf(value),
                    }))}
                    onChange={(value) => update({ alignment: value })}
                    placeholder={t('alignmentPlaceholder')}
                    otherLabel={t('otherOption')}
                    otherPlaceholder={t('alignmentOtherPlaceholder')}
                  />
                </div>
              </div>
            </SheetFieldset>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
