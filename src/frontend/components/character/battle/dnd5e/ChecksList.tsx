'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@frontend/components/ui/section-card';

import { ATTRIBUTE_KEYS } from '@shared/systems/dnd5e/constants/attributes';
import { SKILLS_CATALOG, type SkillKey } from '@shared/systems/dnd5e/constants/skill';
import type { CheckDisplay } from '@shared/systems/dnd5e/dice/sheet-roll';

import { RollButton } from '../RollButton';
import type { Roller } from '../roll-request';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

const skillWhat = (skill: SkillKey) => `skill:${skill.toLowerCase().replaceAll('_', '-')}`;

const RULE_LABEL: Record<string, string> = {
  'jack-of-all-trades': 'jackOfAllTrades',
  'remarkable-athlete': 'remarkableAthlete',
};

/** The number a check adds to the d20; a half proficiency as `(+2) +0`, with the rule on hover. */
function CheckValue({ value }: { value: CheckDisplay }) {
  const t = useTranslations('rolls');
  if (!value.half) {
    return <span className="font-mono font-bold tabular-nums">{signed(value.total)}</span>;
  }
  const rule = RULE_LABEL[value.half.rule];
  const ruleName = rule ? t(`parts.${rule}` as 'parts.jackOfAllTrades') : value.half.rule;
  const hint = t('battle.halfHint', { rule: ruleName });
  return (
    <span className="flex items-baseline gap-1 font-mono tabular-nums" title={hint}>
      <span className="text-character-flare text-caption">({signed(value.half.value)})</span>
      <span className="font-bold">{signed(value.half.base)}</span>
      <span className="sr-only">{hint}</span>
    </span>
  );
}

function CheckRow({
  what,
  name,
  display,
  roller,
}: {
  what: string;
  name: string;
  display: (what: string) => CheckDisplay;
  roller: Roller;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-1">
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      <CheckValue value={display(what)} />
      <RollButton
        what={name}
        mode={roller.mode}
        party={roller.party}
        busy={roller.pending === what}
        disabled={roller.pending !== null && roller.pending !== what}
        onRoll={(anchor) => roller.roll({ what, title: name, anchor })}
      />
    </li>
  );
}

/**
 * The checks of the sheet, read only (plan of #366, decision 4): saving throws, skills and ability
 * checks, each with the number `checkDisplay` gives (the one the route adds to the d20) and its
 * die button.
 */
export function ChecksList({
  display,
  roller,
}: {
  display: (what: string) => CheckDisplay;
  roller: Roller;
}) {
  const t = useTranslations('rolls');
  const tAttributes = useTranslations('attributes');
  const tSkills = useTranslations('skills');

  const groups = [
    {
      id: 'saves',
      rows: ATTRIBUTE_KEYS.map((key) => ({
        what: `save:${key}`,
        name: t('what.save', { ability: tAttributes(key) }),
      })),
    },
    {
      id: 'skills',
      rows: (Object.keys(SKILLS_CATALOG) as SkillKey[])
        .map((key) => ({ what: skillWhat(key), name: tSkills(key) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    },
    {
      id: 'abilities',
      rows: ATTRIBUTE_KEYS.map((key) => ({
        what: `check:${key}`,
        name: t('what.check', { ability: tAttributes(key) }),
      })),
    },
  ] as const;

  return (
    <>
      {groups.map((group) => (
        <SectionCard key={group.id}>
          <SectionCard.Header>
            <SectionCard.Title icon="Dices">{t(`battle.${group.id}`)}</SectionCard.Title>
          </SectionCard.Header>
          <SectionCard.Body>
            <ul className="divide-border flex flex-col divide-y" data-testid={`checks-${group.id}`}>
              {group.rows.map((row) => (
                <CheckRow key={row.what} {...row} display={display} roller={roller} />
              ))}
            </ul>
          </SectionCard.Body>
        </SectionCard>
      ))}
    </>
  );
}
