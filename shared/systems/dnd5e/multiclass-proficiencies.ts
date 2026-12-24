import type { ClassChoice } from './class-choices';
import { type ClassDefaults, classDefaults } from './class-defaults';
import type { ClassId } from './class-match';
import type { ClassContent } from './class-resources';
import type { Edition } from './content/editions';
import type { ClassProficiencySource } from './proficiencies';
import { followsClassDefaults } from './sheet-values';
import type { AttributeKey } from './types';

/*
 * What a class gives when it isn't the initial one (docs/plans/2026-12-19-multiclasse.md, phase 3).
 * The content files have only the class's full list, so the tables are written here from the books.
 */

interface MulticlassGrant {
  armor?: string[];
  weapons?: string[];
  tools?: string[];
  /** Skills to pick from the class's own list (the Bard's is every skill). */
  skills?: number;
  /** Tools to pick, of these kinds (`TOOL_KIND_ITEMS`). */
  toolChoice?: { count: number; from: string[] };
}

const INSTRUMENT = { count: 1, from: ['musical-instrument'] };

/**
 * 2014: SRD 5.1, "Multiclassing Proficiencies" (p. 57). 2024: SRD 5.2.1, "As a Multiclass
 * Character" in each class (pp. 28 to 77). An empty entry gives only the hit die.
 */
const MULTICLASS_GRANTS: Record<Edition, Record<ClassId, MulticlassGrant>> = {
  '2014': {
    barbarian: { armor: ['shield'], weapons: ['simple', 'martial'] },
    bard: { armor: ['light'], skills: 1, toolChoice: INSTRUMENT },
    cleric: { armor: ['light', 'medium', 'shield'] },
    druid: { armor: ['light', 'medium', 'shield'] },
    fighter: { armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'] },
    monk: { weapons: ['simple', 'shortsword'] },
    paladin: { armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'] },
    ranger: { armor: ['light', 'medium', 'shield'], weapons: ['simple', 'martial'], skills: 1 },
    rogue: { armor: ['light'], tools: ['thieves-tools'], skills: 1 },
    sorcerer: {},
    warlock: { armor: ['light'], weapons: ['simple'] },
    wizard: {},
  },
  '2024': {
    barbarian: { armor: ['shield'], weapons: ['martial'] },
    bard: { armor: ['light'], skills: 1, toolChoice: INSTRUMENT },
    cleric: { armor: ['light', 'medium', 'shield'] },
    druid: { armor: ['light', 'shield'] },
    fighter: { armor: ['light', 'medium', 'shield'], weapons: ['martial'] },
    monk: {},
    paladin: { armor: ['light', 'medium', 'shield'], weapons: ['martial'] },
    ranger: { armor: ['light', 'medium', 'shield'], weapons: ['martial'], skills: 1 },
    rogue: { armor: ['light'], tools: ['thieves-tools'], skills: 1 },
    sorcerer: {},
    warlock: { armor: ['light'] },
    wizard: {},
  },
};

type Content = Pick<ClassContent, 'classId' | 'edition' | 'proficiencies'>;

/**
 * What the class gives as one that isn't the initial, or null when the sheet follows no class (as
 * `classDefaults`). Its picks have their own identity (`2014/bard/multiclass-skills`): the Bard's 3
 * skills, picked while it was the initial class, aren't the 1 it gives as another.
 */
export function multiclassDefaults(
  edition: Edition | undefined,
  content: Content | null,
): Pick<ClassDefaults, 'armor' | 'weapons' | 'tools' | 'choices'> | null {
  if (!content || !followsClassDefaults(edition) || content.edition !== edition) return null;
  const { classId } = content;
  const { armor, weapons, tools, skills, toolChoice } =
    MULTICLASS_GRANTS[content.edition][classId as ClassId];
  const key = (choice: string) => `${content.edition}/${classId}/multiclass-${choice}`;
  const choices: ClassChoice[] = [];
  if (skills) {
    const from = [...content.proficiencies.skills.from];
    choices.push({ key: key('skills'), kind: 'skills', count: skills, from });
  }
  if (toolChoice) choices.push({ key: key('tools'), kind: 'tools', ...toolChoice });
  return { armor: armor ?? [], weapons: weapons ?? [], tools: tools ?? [], choices };
}

/**
 * What each of the sheet's classes (`classesOf`, the initial one first) gives, for
 * `effectiveProficiencies`: the initial one everything, the others what the multiclass rules give.
 */
export const proficiencySources = (
  edition: Edition | undefined,
  classes: readonly (Omit<ClassProficiencySource, 'defaults' | 'content'> & {
    content: ClassContent | null;
  })[],
  attributes: Record<AttributeKey, number>,
): ClassProficiencySource[] =>
  classes.map((own, i) => ({
    ...own,
    defaults:
      i === 0
        ? classDefaults(edition, own.content, attributes)
        : multiclassDefaults(edition, own.content),
  }));

/** Every pick the sheet's classes ask for, the initial class's first. */
export const sheetChoices = (sources: readonly ClassProficiencySource[]): ClassChoice[] =>
  sources.flatMap(({ defaults }) => defaults?.choices ?? []);
