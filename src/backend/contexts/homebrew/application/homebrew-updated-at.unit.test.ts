import { describe, expect, it, vi } from 'vitest';

import { errorToHttp } from '@shared/http/error-response';
import { parseInput } from '@shared/http/validation';

import { HomebrewItems, homebrewItemUpdateRouteSchema } from '../dnd5e/dnd5e-homebrew-items';
import { homebrewSpellUpdateSchema } from '../dnd5e/dnd5e-homebrew-spells';
import type { HomebrewEntryRepo } from '../domain/homebrew-entry.repo';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: () => {} }));
vi.mock('@backend/shared/infrastructure/alerts/error-alert', () => ({ reportError: vi.fn() }));

const ITEM = { name: 'Moonblade', edition: '2024', category: 'gear' };
const SPELL = {
  name: 'Moonlit Bolt',
  edition: '2014',
  level: 2,
  school: 'evocation',
  classes: ['wizard'],
  components: ['V', 'S'],
  castingTime: 'action',
  castingValue: 1,
  rangeUnit: 'feet',
  rangeValue: 60,
  durationUnit: 'instantaneous',
  concentration: false,
  ritual: false,
  description: 'A bolt of moonlight.',
};

// As PostgREST sends `updated_at` back, and as the app's form returns it
const LOADED = '2026-12-14T01:00:00.123456+00:00';

describe('updatedAt of an edit', () => {
  // Compared in the database as a timestamp: anything else made PostgREST fail and answered 500
  it.each([
    ['item', homebrewItemUpdateRouteSchema, ITEM],
    ['spell', homebrewSpellUpdateSchema, SPELL],
  ])('the %s route answers 400 for an updatedAt that is not a timestamp', (_, schema, body) => {
    expect(parseInput(schema, { ...body, updatedAt: LOADED }).updatedAt).toBe(LOADED);
    expect(parseInput(schema, { ...body, updatedAt: '2026-12-14T01:00:00Z' })).toBeTruthy();

    for (const updatedAt of ['older', '2026-12-14', '2026-12-14T01:00:00']) {
      const error = (() => {
        try {
          parseInput(schema, { ...body, updatedAt });
        } catch (e) {
          return e;
        }
      })();
      expect(errorToHttp(error).status).toBe(400);
    }
  });

  it('the library refuses it too, without reaching the database', async () => {
    const update = vi.fn();
    const items = new HomebrewItems({ update } as unknown as HomebrewEntryRepo);

    await expect(
      items.update('00000000-0000-4000-8000-0000000000aa', 'id', { ...ITEM, updatedAt: 'older' }),
    ).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });

  it('the library passes a timestamp with an offset on to the database', async () => {
    const update = vi.fn().mockResolvedValue(null);
    const findByIds = vi.fn().mockResolvedValue([]);
    const items = new HomebrewItems({ update, findByIds } as unknown as HomebrewEntryRepo);

    await expect(
      items.update('00000000-0000-4000-8000-0000000000aa', 'id', { ...ITEM, updatedAt: LOADED }),
    ).rejects.toThrow();
    expect(update).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-0000000000aa',
      expect.anything(),
      'id',
      expect.anything(),
      LOADED,
    );
  });
});
