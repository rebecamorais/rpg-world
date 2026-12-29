import { describe, expect, it, vi } from 'vitest';

import { UserErrorCodes } from './UserError';
import { refuseLeakedPassword } from './leaked-password.service';

describe('refuseLeakedPassword', () => {
  it('recusa a senha que já vazou', async () => {
    const isLeaked = vi.fn().mockResolvedValue(true);

    await expect(refuseLeakedPassword({ isLeaked }, 'Password123!')).rejects.toMatchObject({
      code: UserErrorCodes.PASSWORD_LEAKED,
    });
    expect(isLeaked).toHaveBeenCalledWith('Password123!');
  });

  it('deixa passar a que não vazou', async () => {
    await expect(
      refuseLeakedPassword({ isLeaked: async () => false }, 'never-seen'),
    ).resolves.toBeUndefined();
  });
});
