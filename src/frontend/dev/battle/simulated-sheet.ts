/*
 * SIMULATED: a made-up wizard of level 5 for the Battle lab. No sheet, rule or spell of the app is
 * read here. The numbers follow the 5e rules so the sums make sense (proficiency +3).
 */
import type { RollType } from '@shared/dice/roll';

export interface LabRoll {
  id: string;
  /** What the result is called. */
  title: string;
  /** What the button says, beside the value. */
  label: string;
  value: string;
  type: RollType;
  formula: string;
  /** The weapon or spell it belongs to: its attack marks this one's damage as critical. */
  source?: string;
}

export interface LabAction {
  id: string;
  name: string;
  kind: 'weapon' | 'spell';
  attack?: LabRoll;
  /** The targets roll this, not the player: said, never a button. */
  targetSave?: string;
  damage: LabRoll[];
  details: string[];
}

export const TAGS: Record<string, { value: number; label: string }> = {
  STR: { value: -1, label: 'Strength' },
  DEX: { value: 2, label: 'Dexterity' },
  CON: { value: 1, label: 'Constitution' },
  INT: { value: 4, label: 'Intelligence' },
  WIS: { value: 1, label: 'Wisdom' },
  CHA: { value: 0, label: 'Charisma' },
  PROF: { value: 3, label: 'Proficiency' },
};
const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const d20 = (tags: string[]) => ({
  formula: ['1d20', ...tags].join(' + '),
  value: signed(tags.reduce((sum, tag) => sum + TAGS[tag].value, 0)),
});

export const INITIATIVE: LabRoll = {
  id: 'initiative',
  title: 'Initiative',
  label: 'Initiative',
  type: 'check',
  ...d20(['DEX']),
};

export const SAVES: LabRoll[] = ABILITIES.map((tag) => ({
  id: `save:${tag}`,
  title: `${TAGS[tag].label} save`,
  label: TAGS[tag].label,
  type: 'save',
  ...d20(tag === 'INT' || tag === 'WIS' ? [tag, 'PROF'] : [tag]),
}));

export const ABILITY_CHECKS: LabRoll[] = ABILITIES.map((tag) => ({
  id: `check:${tag}`,
  title: `${TAGS[tag].label} check`,
  label: TAGS[tag].label,
  type: 'check',
  ...d20([tag]),
}));

const SKILL_LIST: [string, string, boolean][] = [
  ['Acrobatics', 'DEX', false],
  ['Animal Handling', 'WIS', false],
  ['Arcana', 'INT', true],
  ['Athletics', 'STR', false],
  ['Deception', 'CHA', false],
  ['History', 'INT', true],
  ['Insight', 'WIS', false],
  ['Intimidation', 'CHA', false],
  ['Investigation', 'INT', false],
  ['Medicine', 'WIS', false],
  ['Nature', 'INT', false],
  ['Perception', 'WIS', true],
  ['Performance', 'CHA', false],
  ['Persuasion', 'CHA', false],
  ['Religion', 'INT', false],
  ['Sleight of Hand', 'DEX', false],
  ['Stealth', 'DEX', true],
  ['Survival', 'WIS', false],
];
export const SKILLS: LabRoll[] = SKILL_LIST.map(([name, tag, proficient]) => ({
  id: `skill:${name}`,
  title: name,
  label: name,
  type: 'check',
  ...d20(proficient ? [tag, 'PROF'] : [tag]),
}));

export const FREE_DICE = [4, 6, 8, 10, 12, 20, 100] as const;
export const freeRoll = (formula: string): LabRoll => ({
  id: `free:${formula}`,
  title: formula,
  label: formula,
  value: '',
  type: 'free',
  formula,
});

const action = (
  id: string,
  name: string,
  kind: LabAction['kind'],
  rolls: { attack?: string[]; targetSave?: string; damage: [string, string, string][] },
  details: string[],
): LabAction => ({
  id,
  name,
  kind,
  targetSave: rolls.targetSave,
  details,
  attack: rolls.attack && {
    id: `${id}:attack`,
    title: `${name}: attack`,
    label: 'To hit',
    type: 'attack',
    source: id,
    ...d20(rolls.attack),
  },
  damage: rolls.damage.map(([label, value, formula], i) => ({
    id: `${id}:damage:${i}`,
    title: `${name}: damage`,
    label,
    value,
    type: 'damage',
    formula,
    source: id,
  })),
});

export const LONG_NAME = 'Arani Thistlewood of the Seventh Silver Court';
const LONG_WEAPON = 'Quarterstaff of the Drowned Archivist of Saltmere';

export const actions = (longNames: boolean): LabAction[] => [
  action(
    'dagger',
    'Dagger',
    'weapon',
    { attack: ['DEX', 'PROF'], damage: [['Damage', '1d4+2', '1d4 + DEX']] },
    ['Piercing. Finesse, Light, Thrown (6/18 m).'],
  ),
  action(
    'staff',
    longNames ? LONG_WEAPON : 'Quarterstaff',
    'weapon',
    {
      attack: ['STR', 'PROF'],
      damage: [
        ['One hand', '1d6−1', '1d6 + STR'],
        ['Two hands', '1d8−1', '1d8 + STR'],
      ],
    },
    ['Bludgeoning. Versatile.'],
  ),
  action(
    'fire-bolt',
    'Fire Bolt',
    'spell',
    { attack: ['INT', 'PROF'], damage: [['Damage', '2d10', '2d10']] },
    ['Fire. Cantrip, 36 m.'],
  ),
  action(
    'fireball',
    'Fireball',
    'spell',
    { targetSave: 'Targets roll Dexterity, DC 15', damage: [['Damage', '8d6', '8d6']] },
    ['Fire. Level 3, 6 m radius. Half damage on a success.', 'Rolling doesn’t spend a spell slot.'],
  ),
];
