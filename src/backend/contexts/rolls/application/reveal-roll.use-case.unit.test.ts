import { describe, expect, it, vi } from 'vitest';

import { SlidingWindowLimiter } from '../domain/rate-limit';
import type { LoadedRollFacts } from '../domain/roll-facts.repo';
import { RECEIPT_TTL_MS, RollReceipts } from '../domain/roll-receipt';
import { RevealRollUseCase } from './reveal-roll.use-case';

const NOW = 1_800_000_000_000;
const KEYS = [{ kid: 'a', secret: 's'.repeat(32) }];
const rolled = {
  rollId: 'r1',
  actorId: 'gm',
  partyId: 'x',
  characterId: 'goblin',
  total: 17,
};

function setup({
  gmId = 'gm' as string | null,
  now = NOW,
  visible = true,
  limit = 60,
  limiterNow = Date.now,
} = {}) {
  const load = vi.fn(
    async () =>
      ({
        character: null,
        party: visible ? { gmId, actorIsActiveMember: false, characterBrought: false } : null,
        actorGmsACharacterParty: false,
        stacks: [],
      }) as LoadedRollFacts,
  );
  const publish = vi.fn(async () => true);
  const useCase = new RevealRollUseCase({
    limiter: new SlidingWindowLimiter({ limit, windowMs: 60_000, now: limiterNow }),
    receipts: new RollReceipts(KEYS, () => now),
    facts: { load },
    publisher: { publish },
  });
  return { useCase, load, publish };
}
const receipt = new RollReceipts(KEYS, () => NOW).issue(rolled)!.token;
const asked = { actorId: 'gm', partyId: 'x', receipt };

describe('RevealRollUseCase', () => {
  it('o mestre revela: a mesa recebe o rollId e o total, e mais nada', async () => {
    const { useCase, publish } = setup();
    expect(await useCase.execute(asked)).toEqual({ published: true });
    expect(publish).toHaveBeenCalledExactlyOnceWith('x', {
      rollId: 'r1',
      revealed: true,
      displayTotal: 17,
    });
  });

  it.each([
    ['de outra mesa', { partyId: 'y' }, {}, 'roll_error_reveal_forbidden', false],
    ['de outra pessoa', { actorId: 'ana' }, {}, 'roll_error_reveal_forbidden', false],
    ['forjado', { receipt: 'x.y' }, {}, 'roll_error_receipt_invalid', false],
    ['vencido', {}, { now: NOW + RECEIPT_TTL_MS }, 'roll_error_receipt_expired', false],
    ['de quem deixou de ser mestre', {}, { gmId: 'ana' }, 'roll_error_reveal_forbidden', true],
    ['de mesa que ficou sem mestre', {}, { gmId: null }, 'roll_error_reveal_forbidden', true],
    ['de mesa que sumiu', {}, { visible: false }, 'roll_error_reveal_forbidden', true],
  ])('recibo %s: recusado, sem publicar', async (_, over, state, code, reads) => {
    const { useCase, load, publish } = setup(state);
    await expect(useCase.execute({ ...asked, ...over })).rejects.toMatchObject({ code });
    expect(publish).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(reads ? 1 : 0);
  });

  it('repetir é aceito; a falha ao publicar é dita', async () => {
    const { useCase, publish } = setup();
    await useCase.execute(asked);
    publish.mockRejectedValue(new Error('down'));
    expect(await useCase.execute(asked)).toEqual({ published: false });
  });

  it('conta no limite de uso, e a recusa diz em quantos segundos tentar de novo', async () => {
    let clock = 0;
    const { useCase, load } = setup({ limit: 1, limiterNow: () => clock });
    await useCase.execute(asked);
    clock = 1_800;
    const refused = await useCase.execute(asked).catch((error) => error);
    expect(refused).toMatchObject({ code: 'roll_error_rate_limited' });
    // 58.2 s left of the one-minute window, in whole seconds, rounded up
    expect(refused.details).toEqual({ retryAfter: 59 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('confere o mestre de agora na mesa do recibo, por quem pede', async () => {
    const { useCase, load } = setup();
    await useCase.execute(asked);
    expect(load).toHaveBeenCalledExactlyOnceWith({ actorId: 'gm', partyId: 'x' });
  });
});
