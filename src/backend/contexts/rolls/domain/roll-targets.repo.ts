/** A party a roll could go to. */
export interface TargetParty {
  partyId: string;
  name: string;
  gmId: string | null;
}

/** What the party's combat says about one character. */
export interface CharacterCombat {
  /** The party has a combat (being prepared or running). */
  combat: boolean;
  /** The character is one of its participants. */
  inCombat: boolean;
}

/** Reads, as the person asking (RLS), where a character's rolls may go. */
export interface RollTargetsRepo {
  /** Null when the person can't read the sheet, or it's gone. */
  character(characterId: string): Promise<{ ownerId: string; kind: 'pc' | 'npc' } | null>;
  /** The parties where `actorId` is an active member and the character is brought. */
  playerParties(actorId: string, characterId: string): Promise<TargetParty[]>;
  /** The parties `actorId` runs; with a character, only those it is brought to. */
  gmParties(actorId: string, characterId?: string): Promise<TargetParty[]>;
  combatOf(partyId: string, characterId: string, asGm: boolean): Promise<CharacterCombat>;
}
