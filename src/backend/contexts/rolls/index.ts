import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseCharacterRepository } from '@backend/contexts/characters/infrastructure/repositories/supabase-character.repository';

import { RevealRollUseCase } from './application/reveal-roll.use-case';
import { RollTargetsUseCase } from './application/roll-targets.use-case';
import { RollUseCase } from './application/roll.use-case';
import { type ClassLookup, Dnd5eRoller, type ItemLookup } from './dnd5e/dnd5e-roller';
import { SlidingWindowLimiter } from './domain/rate-limit';
import { RecentRolls } from './domain/recent-rolls';
import { RollReceipts, parseReceiptKeys } from './domain/roll-receipt';
import { SupabasePartyConditionsRepository } from './infrastructure/supabase-party-conditions.repository';
import { SupabaseRollFactsRepository } from './infrastructure/supabase-roll-facts.repository';
import { SupabaseRollPublisher } from './infrastructure/supabase-roll-publisher';
import { SupabaseRollTargetsRepository } from './infrastructure/supabase-roll-targets.repository';

/**
 * 60 rolls a minute per person, per server instance (rolls design, section 7; plan, decision 7).
 * State outside the request-scoped container, on purpose: a limit per request
 * would limit nothing. Best effort: it does not hold across instances.
 */
const limiter = new SlidingWindowLimiter({ limit: 60, windowMs: 60_000 });
/** Answers someone may have lost on the way: two minutes, also per instance. */
const recent = new RecentRolls({ ttlMs: 120_000, max: 1_000 });
/** The Battle's list of parties, its own count: read on every notice and every 30 s (#366). */
const targetsLimiter = new SlidingWindowLimiter({ limit: 120, windowMs: 60_000 });

/** A wrong configuration only takes away the reveal, never the rolls; the log doesn't say the value. */
function receiptsFromEnv() {
  try {
    return new RollReceipts(parseReceiptKeys(process.env.ROLL_RECEIPT_KEYS));
  } catch (error) {
    console.error('Hidden rolls can not be revealed:', (error as Error).message);
    return new RollReceipts([]);
  }
}

export const createRollsContext = ({
  userClient,
  adminClient,
  classes,
  items,
}: {
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
  classes: ClassLookup;
  items: ItemLookup;
}) => {
  const facts = new SupabaseRollFactsRepository(
    userClient,
    new SupabaseCharacterRepository(userClient),
  );
  const publisher = new SupabaseRollPublisher(adminClient);
  const receipts = receiptsFromEnv();
  const roll = new RollUseCase({
    limiter,
    recent,
    facts,
    conditions: new SupabasePartyConditionsRepository(adminClient),
    publisher,
    receipts,
    rollers: { dnd5e: new Dnd5eRoller(classes, items) },
    newId: () => crypto.randomUUID(),
  });
  const reveal = new RevealRollUseCase({ limiter, receipts, facts, publisher });
  const targets = new RollTargetsUseCase(
    new SupabaseRollTargetsRepository(userClient),
    targetsLimiter,
  );
  return {
    roll: roll.execute.bind(roll),
    recall: roll.recall.bind(roll),
    reveal: reveal.execute.bind(reveal),
    targets: targets.execute.bind(targets),
  };
};

export type RollsContext = ReturnType<typeof createRollsContext>;
