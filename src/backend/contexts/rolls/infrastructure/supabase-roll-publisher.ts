import type { SupabaseClient } from '@supabase/supabase-js';

import type { RollPublisher } from '../domain/roll-publisher.service';
import type { PublicRoll, RevealedRoll } from '../domain/roll-views';

const TIMEOUT_MS = 5_000;

/**
 * The `roll` event on the party's private channel, sent by the server with the service role
 * through Realtime's REST endpoint (plan, decision 1). It is the first message with content on
 * `party:<id>`: safe because it is the public shape (`toPublicRoll`, `toRevealedRoll`), heard only by who may listen
 * (`party_channel_listen`: the GM and active members), and sent only from here. Clients still have
 * no INSERT policy on `realtime.messages`, so they can't send it.
 */
export class SupabaseRollPublisher implements RollPublisher {
  constructor(private readonly adminClient: SupabaseClient) {}

  async publish(partyId: string, event: PublicRoll | RevealedRoll): Promise<boolean> {
    const channel = this.adminClient.channel(`party:${partyId}`, { config: { private: true } });
    try {
      const sent = await channel.httpSend('roll', event, { timeout: TIMEOUT_MS });
      return sent.success;
    } catch (error) {
      // The roller sees `published: false`; nothing is rolled again
      console.warn('Roll not published to the party channel:', (error as Error)?.message);
      return false;
    } finally {
      // Closing must not turn a sent event into `published: false`
      await this.adminClient.removeChannel(channel).catch(() => undefined);
    }
  }
}
