import type { ClassContent } from '@shared/systems/dnd5e/class-resources';
import type { ClassLookup, RollSheet } from '@shared/systems/dnd5e/dice/sheet-roll';

/** The classes a roll sheet has rules from, for `useClassContents`. */
export const rollClassIds = ({ classes, classId }: RollSheet): (string | null)[] =>
  classes?.map((own) => own.classId) ?? [classId];

/**
 * What was loaded, as the rules look it up. They only ever ask for the sheet's own classes, in its
 * rule edition: the ones loaded here.
 */
export const loadedClasses = (contents: (ClassContent | null)[]): ClassLookup => ({
  resources: (_, classId) => contents.find((content) => content?.classId === classId) ?? null,
});
