'use client';

import { useTranslations } from 'next-intl';

import { Hint } from '@frontend/components/ui/hint';
import { SectionCard } from '@frontend/components/ui/section-card';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { setSkill } from '@frontend/lib/character-sheet-updates';
import { cn } from '@frontend/lib/utils';

import { calculateSkillValue } from '@shared/systems/dnd5e/calculations';
import { SKILLS_CATALOG, SKILL_KEYS, type SkillKey } from '@shared/systems/dnd5e/constants';
import type { CharacterSkill } from '@shared/systems/dnd5e/types';

import { ProficiencyDialog, ProficiencyToggle } from './ProficiencyDialog';
import { ProficiencyDot, ProficiencyLegend, proficiencyValueClass } from './ProficiencyLegend';

export default function SkillsSection() {
  const { attributes, level, skills = {}, system } = useLoadedCharacter();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id, system);
  const { update } = useCharacterActions();
  const onSkillChange = (key: SkillKey, skill: CharacterSkill) => update(setSkill(key, skill));
  const t = useTranslations('skills');
  const tAttr = useTranslations('attributes');

  // Prepare and sort skills alphabetically by their translated labels
  const sortedSkills = [...SKILL_KEYS]
    .map((key) => ({
      key,
      label: t(key),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const half = Math.ceil(sortedSkills.length / 2);
  const firstCol = sortedSkills.slice(0, half);
  const secondCol = sortedSkills.slice(half);

  const skillOf = (key: SkillKey) => skills[key] ?? { isProficient: false, expertise: false };

  const stateName = (key: SkillKey, label: string) => {
    const { isProficient, expertise } = skillOf(key);
    if (expertise) return t('expertiseIn', { label });
    return isProficient ? t('proficientIn', { label }) : t('noProficiencyIn', { label });
  };

  // None, then proficient, then expertise, then none again
  const cycle = (key: SkillKey) => {
    const { isProficient, expertise } = skillOf(key);
    onSkillChange(key, {
      isProficient: !isProficient || !expertise,
      expertise: !!isProficient && !expertise,
    });
  };

  // Only to read: changing a proficiency is in the card's settings
  const renderSkill = ({ key, label }: { key: SkillKey; label: string }) => {
    const cat = SKILLS_CATALOG[key];
    const { isProficient, expertise } = skillOf(key);
    const finalValue = calculateSkillValue(
      attributes[cat.attribute] ?? 10,
      level,
      isProficient,
      expertise,
    );

    return (
      <div key={key} data-testid={`skill-${key}`} className="flex items-center gap-3 p-1 text-sm">
        <ProficiencyDot proficient={isProficient} expertise={expertise} />
        <span
          className={cn(
            'min-w-0 flex-1 truncate font-medium',
            isProficient ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          <span aria-hidden="true">{label}</span>
          <span className="sr-only">{stateName(key, label)}</span>
        </span>
        <Hint
          label={label}
          hint={`${t(`descriptions.${key}`)} ${t('usesAttribute', { attribute: tAttr(cat.attribute) })}`}
          className="text-muted-foreground hover:text-foreground w-10 shrink-0 text-center font-mono text-xs"
        >
          ({tAttr(`abbreviations.${cat.attribute}`)})
        </Hint>
        <span
          className={cn(
            'mr-2 w-6 shrink-0 text-right font-mono font-bold',
            proficiencyValueClass(finalValue, isProficient),
          )}
        >
          {finalValue >= 0 ? '+' : ''}
          {finalValue}
        </span>
      </div>
    );
  };

  return (
    <SectionCard className="w-full">
      <SectionCard.Header>
        <SectionCard.Title icon="Scroll">{t('title')}</SectionCard.Title>
        <SectionCard.Actions>
          <ProficiencyLegend withExpertise />
          {!readOnly && (
            <ProficiencyDialog title={t('configure')} description={t('configureHint')}>
              {sortedSkills.map(({ key, label }) => (
                <ProficiencyToggle
                  key={key}
                  label={label}
                  name={stateName(key, label)}
                  proficient={skillOf(key).isProficient}
                  expertise={skillOf(key).expertise}
                  onToggle={() => cycle(key)}
                />
              ))}
            </ProficiencyDialog>
          )}
        </SectionCard.Actions>
      </SectionCard.Header>
      <SectionCard.Body className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        <div className="flex flex-col gap-y-2">{firstCol.map(renderSkill)}</div>
        <div className="flex flex-col gap-y-2">{secondCol.map(renderSkill)}</div>
      </SectionCard.Body>
    </SectionCard>
  );
}
