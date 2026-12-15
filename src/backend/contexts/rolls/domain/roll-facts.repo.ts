import type { Character } from '@backend/contexts/characters/domain/entity/Character';

import type { RollFacts } from './roll-authorization';
import type { CarriedStack, SheetSpell } from './system-roller';

/** The facts of a roll, with the whole character the system rolls on. */
export interface LoadedRollFacts extends Omit<RollFacts, 'character'> {
  /** Null when the roll is for no character, or the actor can't read it (or it's gone). */
  character: Character | null;
  /** The stacks of the character's own containers (as the actor reads them); empty with none. */
  stacks: CarriedStack[];
  /** The spell a spell roll names, from the sheet's own list; null when it isn't there or unseen. */
  spell?: SheetSpell | null;
}

/** Reads, as the actor (RLS), what the authorization needs, before rolling. */
export interface RollFactsRepo {
  load(query: {
    actorId: string;
    characterId?: string;
    partyId?: string;
    /** A spell roll's spell: read only then. */
    spellKey?: string;
  }): Promise<LoadedRollFacts>;
}
