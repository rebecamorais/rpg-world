const ACTION = /^action:.+:(attack|damage)(?::\d+)?$/;

/**
 * What a roll may say it was when the action behind it is not for everyone to know (a GM's NPC):
 * only "attack" or "damage". The action's id can hold the weapon, so it goes, and so does the
 * damage line's number. Anything else (a skill, a save) names no action and stays as it is.
 */
export function undisclosedWhat(what: string): string {
  const kind = ACTION.exec(what)?.[1];
  if (!kind) return what;
  return kind === 'attack' ? 'action:undisclosed:attack' : 'action:undisclosed:damage:0';
}
