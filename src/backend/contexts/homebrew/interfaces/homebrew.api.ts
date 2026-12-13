import type { HomebrewContext } from '../index';

export const makeHomebrewApi = (context: HomebrewContext) => ({
  listItems: (ownerId: string, includeArchived = false) =>
    context.items.list(ownerId, includeArchived),
  createItem: (ownerId: string, input: unknown) => context.items.create(ownerId, input),
  updateItem: (ownerId: string, id: string, input: unknown) =>
    context.items.update(ownerId, id, input),
  archiveItem: (ownerId: string, id: string) => context.items.archive(ownerId, id),
  listSpells: (ownerId: string, includeArchived = false) =>
    context.spells.list(ownerId, includeArchived),
  createSpell: (ownerId: string, input: unknown) => context.spells.create(ownerId, input),
  updateSpell: (ownerId: string, id: string, input: unknown) =>
    context.spells.update(ownerId, id, input),
  archiveSpell: (ownerId: string, id: string) => context.spells.archive(ownerId, id),
});
