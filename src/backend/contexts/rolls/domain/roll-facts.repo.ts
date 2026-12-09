import type { Character } from '@backend/contexts/characters/domain/entity/Character';

import type { RollFacts } from './roll-authorization';

/** The facts of a roll, with the whole character the system rolls on. */
export interface LoadedRollFacts extends Omit<RollFacts, 'character'> {
  /** Null when the roll is for no character, or the actor can't read it (or it's gone). */
  character: Character | null;
}

/** Reads, as the actor (RLS), what the authorization needs, before rolling. */
export interface RollFactsRepo {
  load(query: {
    actorId: string;
    characterId?: string;
    partyId?: string;
  }): Promise<LoadedRollFacts>;
}
