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
