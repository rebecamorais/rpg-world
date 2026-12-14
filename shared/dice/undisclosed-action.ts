const ACTION = /^action:.+:(attack|damage)(?::\d+)?$/;
const SPELL = /^spell:.+:attack$/;

/**
 * What a roll may say it was when the action behind it is not for everyone to know (a GM's NPC):
 * only "attack" or "damage". The action's id can hold the weapon, so it goes, and so does the
 * damage line's number. A spell attack says only "attack" too: its key names the spell, and
 * saying it was a spell would already say more. Anything else (a skill, a save) stays as it is.
 */
export function undisclosedWhat(what: string): string {
  if (SPELL.test(what)) return 'action:undisclosed:attack';
  const kind = ACTION.exec(what)?.[1];
  if (!kind) return what;
  return kind === 'attack' ? 'action:undisclosed:attack' : 'action:undisclosed:damage:0';
}

type ModifierPart =
  | { kind: 'tag'; sign: 1 | -1; tag: string; label: string; value: number }
  | { kind: 'number'; sign: 1 | -1; value: number };
type AnyPart = ModifierPart | { kind: 'dice'; sign: 1 | -1 };

/**
 * The parts a roll may show when its action is undisclosed. A spell attack's named parts give the
 * spell away (a saved spell attack, or Intelligence on an attack), so they become one plain number
 * with the same total; the dice stay. Every other roll keeps its parts.
 */
export function undisclosedParts<P extends AnyPart>(what: string, parts: P[]): P[] {
  if (!SPELL.test(what)) return parts;
  const dice = parts.filter((part) => part.kind === 'dice');
  const modifier = parts.reduce(
    (sum, part) => (part.kind === 'dice' ? sum : sum + part.sign * (part as ModifierPart).value),
    0,
  );
  if (modifier === 0) return dice;
  const plain = { kind: 'number', sign: modifier < 0 ? -1 : 1, value: Math.abs(modifier) } as P;
  return [...dice, plain];
}
