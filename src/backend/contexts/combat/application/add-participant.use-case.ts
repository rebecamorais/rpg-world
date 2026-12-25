import { CombatError, CombatErrorCodes } from '../domain/CombatError';
import { NpcSide } from '../domain/Encounter';
import { npcLabels } from '../domain/npc-labels';
import { CombatRepo, NewParticipant } from '../domain/repository/combat.repo';

/**
 * Adds a character brought to the party (once), or `count` enemies or allies from one of the GM's
 * npc sheets. A lone one keeps the sheet's name; more are numbered, carrying on from the ones
 * already in the combat ("Goblin 4" after three, also when one of the three was removed).
 */
export class AddParticipantUseCase {
  constructor(private readonly repository: CombatRepo) {}

  async execute(
    partyId: string,
    characterId: string,
    count: number,
    side: NpcSide = 'enemy',
  ): Promise<void> {
    const [encounter, partyCharacters] = await Promise.all([
      this.repository.findEncounter(partyId),
      this.repository.partyCharacterIds(partyId),
    ]);
    if (!encounter) throw new CombatError(CombatErrorCodes.NOT_FOUND);

    if (partyCharacters.includes(characterId)) {
      return this.repository.addParticipants(partyId, [
        { characterId, side: 'player', label: null },
      ]);
    }

    const enemy = await this.repository.enemySheet(characterId);
    if (!enemy) throw new CombatError(CombatErrorCodes.CHARACTER_NOT_ALLOWED);

    const present = encounter.participants
      .filter((p) => p.characterId === characterId)
      .map((p) => p.label);
    const npcs: NewParticipant[] = npcLabels(enemy.name, present, count).map((label) => ({
      characterId,
      side,
      label,
    }));
    return this.repository.addParticipants(partyId, npcs);
  }
}
