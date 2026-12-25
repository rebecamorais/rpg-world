/**
 * The labels of `count` new npcs from the sheet called `name`, given the labels of the ones of that
 * sheet already in the combat. A lone one keeps the sheet's name; more are numbered, carrying on
 * after both how many are there and the highest number in use: with "Goblin 1" removed out of
 * three, the next is "Goblin 4", not a second "Goblin 3". A number of five digits or more, which only
 * a rename by hand gives, is read as a name: carrying on from it would outgrow the label's limit.
 */
export function npcLabels(name: string, present: (string | null)[], count: number): string[] {
  if (count === 1 && present.length === 0) return [name];

  const prefix = `${name} `;
  const highest = present.reduce((max, label) => {
    if (!label?.startsWith(prefix)) return max;
    const rest = label.slice(prefix.length);
    return /^\d{1,4}$/.test(rest) ? Math.max(max, Number(rest)) : max;
  }, 0);
  const start = Math.max(present.length, highest);

  return Array.from({ length: count }, (_, i) => `${name} ${start + i + 1}`);
}
