'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { SectionCard } from '@frontend/components/ui/section-card';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useClassBasics } from '@frontend/hooks/useClassBasics';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { inheritSavingThrow, setSavingThrow } from '@frontend/lib/character-sheet-updates';
import { cn } from '@frontend/lib/utils';

import { calculateSavingThrow } from '@shared/systems/dnd5e/calculations';
import { effectiveSavingThrows } from '@shared/systems/dnd5e/class-defaults';
import { ATTRIBUTE_KEYS } from '@shared/systems/dnd5e/constants';
import type { AttributeKey } from '@shared/systems/dnd5e/types';

import { ProficiencyDialog, ProficiencyToggle } from './ProficiencyDialog';
import { ProficiencyDot, ProficiencyLegend, proficiencyValueClass } from './ProficiencyLegend';

export default function SavingThrowsSection() {
  const { attributes, level, savingThrowProficiencies, system } = useLoadedCharacter();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id, system);
  const defaults = useClassBasics();
  // What the player set by hand wins; the rest is what the class gives
  const savingThrows = effectiveSavingThrows(savingThrowProficiencies, defaults);
  const { update } = useCharacterActions();
  const onSavingThrowChange = (key: AttributeKey, isProficient: boolean) =>
    update(setSavingThrow(key, isProficient));
  const t = useTranslations('attributes');
  const tSection = useTranslations('savingThrows');

  const stateName = (key: AttributeKey) =>
    t(savingThrows[key].proficient ? 'proficientIn' : 'noProficiencyIn', { label: t(key) });

  /** Back to the class, only where the value set by hand changes something on screen. */
  const followClass = (key: AttributeKey) => {
    const { proficient, source, classDefault } = savingThrows[key];
    if (!defaults?.savingThrows || source !== 'manual' || proficient === classDefault) return null;
    const name = tSection('followClass', { label: t(key) });
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="touch-target"
        aria-label={name}
        title={name}
        onClick={() => update(inheritSavingThrow(key))}
      >
        <AppIcon name="RotateCcw" aria-hidden="true" />
      </Button>
    );
  };

  return (
    <SectionCard>
      <SectionCard.Header>
        <SectionCard.Title icon="shield-reflect" iconVariant="game" hint={tSection('hint')}>
          {tSection('title')}
        </SectionCard.Title>
        <SectionCard.Actions>
          <ProficiencyLegend />
          {!readOnly && (
            <ProficiencyDialog
              title={tSection('configure')}
              description={tSection('configureHint')}
            >
              {ATTRIBUTE_KEYS.map((key) => (
                <ProficiencyToggle
                  key={key}
                  label={t(key)}
                  name={stateName(key)}
                  proficient={savingThrows[key].proficient}
                  onToggle={() => onSavingThrowChange(key, !savingThrows[key].proficient)}
                  action={followClass(key)}
                />
              ))}
            </ProficiencyDialog>
          )}
        </SectionCard.Actions>
      </SectionCard.Header>
      {/* Only to read: changing a proficiency is in the card's settings */}
      <SectionCard.Body className="grid grid-cols-1 gap-2">
        {ATTRIBUTE_KEYS.map((key) => {
          const { proficient } = savingThrows[key];
          const finalValue = calculateSavingThrow(attributes[key] ?? 10, level, proficient);
          return (
            <div
              key={key}
              data-testid={`save-${key}`}
              className="flex items-center gap-3 p-1 text-sm"
            >
              <ProficiencyDot proficient={proficient} />
              <span
                className={cn(
                  'flex-1 font-medium',
                  proficient ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span aria-hidden="true">{t(key)}</span>
                <span className="sr-only">{stateName(key)}</span>
              </span>
              <span
                className={cn(
                  'mr-2 font-mono font-bold',
                  proficiencyValueClass(finalValue, proficient),
                )}
              >
                {finalValue >= 0 ? '+' : ''}
                {finalValue}
              </span>
            </div>
          );
        })}
      </SectionCard.Body>
    </SectionCard>
  );
}
