import type { SupabaseClient } from '@supabase/supabase-js';

import type { PartyConditionsRepo } from '../domain/party-conditions.repo';
import type { ParticipantCondition } from '../domain/system-roller';

/**
 * The character's conditions in one party's combat. Players can't read `encounter_participants`,
 * and `encounter_turns` doesn't say which character a row is, so this reads with the service
 * role, filtered by that party and that character, and only after the route authorized the actor
 * for both (plan, decision 2). Without a combat there are no participants, and no conditions.
 */
export class SupabasePartyConditionsRepository implements PartyConditionsRepo {
  constructor(private readonly adminClient: SupabaseClient) {}

  async conditionsOf(partyId: string, characterId: string): Promise<ParticipantCondition[]> {
    const { data, error } = await this.adminClient
      .from('encounter_participants')
      .select('conditions')
      .eq('party_id', partyId)
      .eq('character_id', characterId);
    if (error) throw new Error(`Failed to read conditions for a roll: ${error.message}`);
    return (data ?? []).flatMap((row) => (row.conditions ?? []) as ParticipantCondition[]);
  }
}
