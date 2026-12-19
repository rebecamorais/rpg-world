import type { SupabaseClient } from '@supabase/supabase-js';

import type { CharacterRepo } from '@backend/contexts/characters/domain/repository';
import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import type { LoadedRollFacts, RollFactsRepo } from '../domain/roll-facts.repo';
import type { CarriedStack, SheetSpell } from '../domain/system-roller';

/** The SRD files and the homebrew a sheet has, read as whoever may read that sheet. */
export interface SheetSpellLookup {
  onCharacter(characterId: string): {
    findByKeys(keys: string[]): Promise<
      {
        id: string;
        name: string;
        level: number;
        mechanics?: SheetSpell['mechanics'];
        homebrew?: { invalid?: true };
      }[]
    >;
  };
}

const failed = (what: string, error: { message: string }) =>
  new Error(`Failed to read ${what} for a roll: ${error.message}`);

/**
 * The facts of a roll, read through the actor's own client, so RLS decides what they see: the
 * sheet (owner, or GM of a party it is brought to), the target party's GM, the actor's own
 * membership and whether the character is in that party. The reads go out together, before any
 * die is rolled (plan, decision 3).
 */
export class SupabaseRollFactsRepository implements RollFactsRepo {
  constructor(
    private readonly client: SupabaseClient,
    private readonly characters: Pick<CharacterRepo, 'findById'>,
    /**
     * The homebrew items the character's sheet carries, if the actor may read that sheet (its owner,
     * the GM of its table); the SRD's are found by the roller.
     */
    private readonly homebrew: {
      findOnCharacter(characterId: string, keys: string[]): Promise<ItemDto[]>;
    } = { findOnCharacter: async () => [] },
    private readonly spells: SheetSpellLookup = {
      onCharacter: () => ({ findByKeys: async () => [] }),
    },
  ) {}

  async load({
    actorId,
    characterId,
    partyId,
    spellKey,
  }: {
    actorId: string;
    characterId?: string;
    partyId?: string;
    spellKey?: string;
  }): Promise<LoadedRollFacts> {
    const [character, party, actorGmsACharacterParty, stacks, spell] = await Promise.all([
      characterId ? this.characters.findById(characterId) : null,
      partyId ? this.party(partyId, actorId, characterId) : null,
      // Only `self` asks it: a party target is checked against that party
      characterId && !partyId ? this.gmsAPartyWith(characterId, actorId) : false,
      characterId ? this.stacks(characterId) : [],
      characterId && spellKey ? this.spell(characterId, spellKey) : null,
    ]);
    return { character, party, actorGmsACharacterParty, stacks, spell };
  }

  /**
   * The spell, if the sheet has it (its own `character_spells`, as the actor reads them: owner or
   * the GM of its table) and the spell can be read: SRD from the files, homebrew through the sheet.
   */
  private async spell(characterId: string, key: string): Promise<SheetSpell | null> {
    const { data, error } = await this.client
      .from('character_spells')
      .select('is_prepared')
      .eq('character_id', characterId)
      .eq('spell_ref', key)
      .maybeSingle();
    if (error) throw failed('the spell', error);
    if (!data) return null;
    const [found] = await this.spells.onCharacter(characterId).findByKeys([key]);
    if (!found) return null;
    return {
      key,
      name: found.name,
      level: found.level,
      prepared: data.is_prepared === true,
      ...(found.homebrew?.invalid && { invalid: true }),
      // Only the served block: a damaged entry has none (its `salvagedMechanics` never rolls)
      ...(found.mechanics && { mechanics: found.mechanics }),
    };
  }

  /**
   * The stacks of the character's own containers (backpack and chests, never the party chest,
   * which has no `character_id`), for its actions. What the actor can't read (RLS) is not there.
   */
  private async stacks(characterId: string): Promise<CarriedStack[]> {
    const { data, error } = await this.client
      .from('containers')
      .select('inventory_items(item_ref, base_item_ref, equipped)')
      .eq('character_id', characterId);
    if (error) throw failed('the containers', error);
    type Row = { item_ref: string; base_item_ref: string | null; equipped: boolean };
    // Actions name an item by its key alone, so a stack whose base was chosen (an armor, today)
    // never stands in for one: only the stacks with no base
    const stacks: CarriedStack[] = (data ?? []).flatMap((row) =>
      ((row.inventory_items ?? []) as Row[])
        .filter((item) => item.base_item_ref === null)
        .map((item) => ({ ref: item.item_ref, equipped: item.equipped })),
    );
    // Only the equipped ones roll; the homebrew lookup skips the SRD keys on its own
    const own = await this.homebrew.findOnCharacter(
      characterId,
      stacks.filter((stack) => stack.equipped).map((stack) => stack.ref),
    );
    const byKey = new Map(own.map((item) => [item.key, item]));
    return stacks.map((stack) => {
      const item = byKey.get(stack.ref);
      return item ? { ...stack, item } : stack;
    });
  }

  private async party(
    partyId: string,
    actorId: string,
    characterId: string | undefined,
  ): Promise<LoadedRollFacts['party']> {
    const [party, membership, link] = await Promise.all([
      this.client.from('parties').select('gm_id').eq('id', partyId).maybeSingle(),
      this.client
        .from('party_members')
        .select('status')
        .eq('party_id', partyId)
        .eq('user_id', actorId)
        .maybeSingle(),
      characterId
        ? this.client
            .from('party_characters')
            .select('character_id')
            .eq('party_id', partyId)
            .eq('character_id', characterId)
            .maybeSingle()
        : null,
    ]);
    if (party.error) throw failed('the party', party.error);
    if (membership.error) throw failed('the membership', membership.error);
    if (link?.error) throw failed('the party character', link.error);
    // A party the actor has no link to at all is not visible: nothing is allowed there
    if (!party.data) return null;
    return {
      gmId: (party.data.gm_id as string | null) ?? null,
      actorIsActiveMember: membership.data?.status === 'active',
      characterBrought: Boolean(link?.data),
    };
  }

  /** Whether the actor runs a party the character is brought to. */
  private async gmsAPartyWith(characterId: string, actorId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('party_characters')
      .select('party_id, parties!inner(gm_id)')
      .eq('character_id', characterId)
      .eq('parties.gm_id', actorId)
      .limit(1);
    if (error) throw failed('the GM parties', error);
    return (data?.length ?? 0) > 0;
  }
}
