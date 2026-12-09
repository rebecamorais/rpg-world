import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@database-types';

import type { CharacterCombat, RollTargetsRepo, TargetParty } from '../domain/roll-targets.repo';

const failed = (what: string, error: { message: string }) =>
  new Error(`Failed to read ${what} for the roll targets: ${error.message}`);

type PartyRow = { id: string; name: string; gm_id: string | null };

const toParty = (row: PartyRow): TargetParty => ({
  partyId: row.id,
  name: row.name,
  gmId: row.gm_id,
});

const byName = (a: TargetParty, b: TargetParty) =>
  a.name.localeCompare(b.name) || a.partyId.localeCompare(b.partyId);

/**
 * Where a character's rolls may go, read through the person's own client: RLS decides which
 * sheet, parties, links and combats they see, as in the roll route's facts.
 */
export class SupabaseRollTargetsRepository implements RollTargetsRepo {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async character(characterId: string) {
    const { data, error } = await this.client
      .from('characters')
      .select('owner_id, kind')
      .eq('id', characterId)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw failed('the character', error);
    return data && { ownerId: data.owner_id, kind: data.kind as 'pc' | 'npc' };
  }

  /** The parties the character is brought to (as far as the person sees them). */
  private async broughtTo(characterId: string): Promise<Set<string>> {
    const { data, error } = await this.client
      .from('party_characters')
      .select('party_id')
      .eq('character_id', characterId);
    if (error) throw failed('the party characters', error);
    return new Set(data.map((row) => row.party_id));
  }

  async playerParties(actorId: string, characterId: string) {
    const [memberships, brought] = await Promise.all([
      this.client
        .from('party_members')
        .select('parties!inner(id, name, gm_id)')
        .eq('user_id', actorId)
        .eq('status', 'active'),
      this.broughtTo(characterId),
    ]);
    if (memberships.error) throw failed('the memberships', memberships.error);
    return memberships.data
      .map((row) => toParty(row.parties as unknown as PartyRow))
      .filter((party) => brought.has(party.partyId))
      .sort(byName);
  }

  async gmParties(actorId: string, characterId?: string) {
    const [parties, brought] = await Promise.all([
      this.client.from('parties').select('id, name, gm_id').eq('gm_id', actorId),
      characterId ? this.broughtTo(characterId) : null,
    ]);
    if (parties.error) throw failed('the GM parties', parties.error);
    return parties.data
      .map(toParty)
      .filter((party) => !brought || brought.has(party.partyId))
      .sort(byName);
  }

  /**
   * The GM reads the combat's participants; a player can't (RLS), and reads the turns, where only
   * their own rows say which character they are.
   */
  async combatOf(partyId: string, characterId: string, asGm: boolean): Promise<CharacterCombat> {
    if (asGm) {
      const [encounter, participants] = await Promise.all([
        this.client.from('encounters').select('party_id').eq('party_id', partyId).maybeSingle(),
        this.client
          .from('encounter_participants')
          .select('character_id')
          .eq('party_id', partyId)
          .eq('character_id', characterId),
      ]);
      if (encounter.error) throw failed('the combat', encounter.error);
      if (participants.error) throw failed('the participants', participants.error);
      return { combat: encounter.data !== null, inCombat: participants.data.length > 0 };
    }
    const { data, error } = await this.client.rpc('encounter_turns', { p_party_id: partyId });
    if (error) throw failed('the turns', error);
    return {
      combat: data.length > 0,
      inCombat: data.some((row) => (row.character_id as string | null) === characterId),
    };
  }
}
