import type { ParticipantCondition } from './system-roller';

/**
 * The conditions a character has in a party's combat (every participant of that sheet), or none
 * without a combat. Only asked after the roll is authorized for that character in that party.
 */
export interface PartyConditionsRepo {
  conditionsOf(partyId: string, characterId: string): Promise<ParticipantCondition[]>;
}
