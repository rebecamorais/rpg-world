'use client';

import { useTranslations } from 'next-intl';

import { RollTile } from '@frontend/components/rolls/RollTile';
import type { Roller } from '@frontend/components/rolls/roll-request';

import { ATTRIBUTE_KEYS } from '@shared/systems/dnd5e/constants/attributes';
import { SKILLS_CATALOG, type SkillKey } from '@shared/systems/dnd5e/constants/skill';
import type { CheckDisplay } from '@shared/systems/dnd5e/dice/sheet-roll';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

const skillWhat = (skill: SkillKey) => `skill:${skill.toLowerCase().replaceAll('_', '-')}`;

const RULE_LABEL: Record<string, string> = {
  'jack-of-all-trades': 'jackOfAllTrades',
  'remarkable-athlete': 'remarkableAthlete',
};

type Display = (what: string) => CheckDisplay;

interface Check {
  what: string;
  label: string;
  title: string;
}

/** One check with the number the route adds to the d20; a half proficiency as `(+2) +0`. */
function CheckTile({ check, display, roller }: { check: Check; display: Display; roller: Roller }) {
  const t = useTranslations('rolls');
  const { total, half } = display(check.what);
  const tile = { label: check.label, press: { what: check.what, title: check.title }, roller };
  if (!half) return <RollTile {...tile} value={signed(total)} usesMode />;
  const rule = RULE_LABEL[half.rule];
  const ruleName = rule ? t(`parts.${rule}` as 'parts.jackOfAllTrades') : half.rule;
  return (
    <RollTile
      {...tile}
      usesMode
      value={
        <>
          <span className="text-caption font-normal">({signed(half.value)})</span>{' '}
          {signed(half.base)}
        </>
      }
      valueText={`(${signed(half.value)}) ${signed(half.base)} (${t('battle.halfHint', { rule: ruleName })})`}
    />
  );
}

const GRID = 'grid grid-cols-1 gap-2 min-[22rem]:grid-cols-2 md:grid-cols-3';

function Tiles({
  checks,
  id,
  ...rest
}: { checks: Check[]; id: string } & Omit<Parameters<typeof CheckTile>[0], 'check'>) {
  return (
    <ul className={GRID} data-testid={`checks-${id}`}>
      {checks.map((check) => (
        <li key={check.what} className="flex">
          <CheckTile check={check} {...rest} />
        </li>
      ))}
    </ul>
  );
}

/** The saving throws, read only: each with the number `checkDisplay` gives. */
export function SaveTiles(props: { display: Display; roller: Roller }) {
  const t = useTranslations('rolls');
  const tAttributes = useTranslations('attributes');
  const checks = ATTRIBUTE_KEYS.map((key) => ({
    what: `save:${key}`,
    label: tAttributes(key),
    title: t('what.save', { ability: tAttributes(key) }),
  }));
  return <Tiles id="saves" checks={checks} {...props} />;
}

/** The skills, then the bare ability checks. */
export function CheckTiles(props: { display: Display; roller: Roller }) {
  const t = useTranslations('rolls');
  const tAttributes = useTranslations('attributes');
  const tSkills = useTranslations('skills');
  const groups = [
    {
      id: 'skills',
      checks: (Object.keys(SKILLS_CATALOG) as SkillKey[])
        .map((key) => ({ what: skillWhat(key), label: tSkills(key), title: tSkills(key) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    {
      id: 'abilities',
      checks: ATTRIBUTE_KEYS.map((key) => ({
        what: `check:${key}`,
        label: tAttributes(key),
        title: t('what.check', { ability: tAttributes(key) }),
      })),
    },
  ] as const;
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ id, checks }) => (
        <section key={id} aria-labelledby={`battle-${id}`}>
          <h3 id={`battle-${id}`} className="mb-2 font-sans text-sm font-semibold">
            {t(`battle.${id}`)}
          </h3>
          <Tiles id={id} checks={checks} {...props} />
        </section>
      ))}
    </div>
  );
}
