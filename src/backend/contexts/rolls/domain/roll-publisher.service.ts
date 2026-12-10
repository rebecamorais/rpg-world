import type { PublicRoll, RevealedRoll } from './roll-views';

/**
 * Sends the public `roll` event to `party:<id>`, from the server only (clients have no INSERT
 * policy on the channel). Resolves whether the channel took it; never throws.
 */
export interface RollPublisher {
  publish(partyId: string, event: PublicRoll | RevealedRoll): Promise<boolean>;
}
