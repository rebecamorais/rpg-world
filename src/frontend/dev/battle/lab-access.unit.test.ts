import { describe, expect, it } from 'vitest';

import { isBattleLabEnabled } from './lab-access';

describe('isBattleLabEnabled', () => {
  it('is closed in production unless asked for', () => {
    expect(isBattleLabEnabled({ NODE_ENV: 'production' })).toBe(false);
    expect(isBattleLabEnabled({ NODE_ENV: 'production', BATTLE_LAB: '1' })).toBe(true);
    expect(isBattleLabEnabled({ NODE_ENV: 'development' })).toBe(true);
  });
});
