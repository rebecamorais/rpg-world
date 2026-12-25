import { describe, expect, it, vi } from 'vitest';

import { CombatRepo, ParticipantRecord } from '../domain/repository/combat.repo';
import { AddParticipantUseCase } from './add-participant.use-case';

const npc = (id: string, characterId: string, label: string): ParticipantRecord => ({
  id,
  characterId,
  side: 'enemy',
  label,
  initiative: null,
  position: 0,
  hpCurrent: 7,
  hpTemp: 0,
  conditions: [],
  visibility: 'visible',
  fate: null,
  deathSaves: { successes: 0, failures: 0 },
  deathRevealed: false,
});

describe('AddParticipantUseCase: numeração depois de uma remoção', () => {
  it('com o "Goblin 1" removido, o próximo é o 4, e os de outra ficha não contam', async () => {
    const addParticipants = vi.fn().mockResolvedValue(undefined);
    const repo = {
      findEncounter: vi.fn().mockResolvedValue({
        round: 1,
        currentParticipantId: null,
        participants: [
          npc('g2', 'goblin', 'Goblin 2'),
          npc('g3', 'goblin', 'Goblin 3'),
          npc('o1', 'orc', 'Goblin 8'),
        ],
      }),
      partyCharacterIds: vi.fn().mockResolvedValue([]),
      enemySheet: vi.fn().mockResolvedValue({ name: 'Goblin' }),
      addParticipants,
    } as unknown as CombatRepo;

    await new AddParticipantUseCase(repo).execute('party-1', 'goblin', 2);

    expect(addParticipants).toHaveBeenCalledWith('party-1', [
      { characterId: 'goblin', side: 'enemy', label: 'Goblin 4' },
      { characterId: 'goblin', side: 'enemy', label: 'Goblin 5' },
    ]);
  });
});
