import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import type { PublicRoll } from '../domain/roll-views';
import { SupabaseRollPublisher } from './supabase-roll-publisher';

const event = { rollId: 'r1' } as PublicRoll;

function clientWith(httpSend: () => Promise<{ success: boolean }>, removeChannel: () => unknown) {
  return {
    channel: vi.fn(() => ({ httpSend: vi.fn(httpSend) })),
    removeChannel: vi.fn(removeChannel),
  } as unknown as SupabaseClient;
}

describe('SupabaseRollPublisher', () => {
  it('sent: true, even when closing the channel afterwards fails', async () => {
    const client = clientWith(
      async () => ({ success: true }),
      async () => {
        throw new Error('socket closed');
      },
    );
    await expect(new SupabaseRollPublisher(client).publish('p1', event)).resolves.toBe(true);
  });

  it('send failure: false, without throwing', async () => {
    const client = clientWith(
      async () => {
        throw new Error('timeout');
      },
      async () => 'ok',
    );
    await expect(new SupabaseRollPublisher(client).publish('p1', event)).resolves.toBe(false);
  });
});
