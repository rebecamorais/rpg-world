import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseCharacterRepository } from '@backend/contexts/characters/infrastructure/repositories/supabase-character.repository';
import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { RevealRollUseCase } from './application/reveal-roll.use-case';
import { RollTargetsUseCase } from './application/roll-targets.use-case';
import { RollUseCase } from './application/roll.use-case';
import { type ClassLookup, Dnd5eRoller, type ItemLookup } from './dnd5e/dnd5e-roller';
import { SlidingWindowLimiter } from './domain/rate-limit';
import { RecentRolls } from './domain/recent-rolls';
import { RollReceipts, parseReceiptKeys } from './domain/roll-receipt';
import { SupabasePartyConditionsRepository } from './infrastructure/supabase-party-conditions.repository';
import {
  type SheetSpellLookup,
  SupabaseRollFactsRepository,
} from './infrastructure/supabase-roll-facts.repository';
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

/** Once per instance: the context is built on every request. */
let warnedKeyless = false;

/**
 * A missing or wrong configuration only takes away the reveal, never the rolls. The log says it
 * when a hidden roll would need it, and never says the value.
 */
function receiptsFromEnv() {
  let keys: ReturnType<typeof parseReceiptKeys> = [];
  let reason = 'ROLL_RECEIPT_KEYS is not set';
  try {
    keys = parseReceiptKeys(process.env.ROLL_RECEIPT_KEYS);
  } catch (error) {
    reason = (error as Error).message;
  }
  return new RollReceipts(keys, Date.now, () => {
    if (warnedKeyless) return;
    warnedKeyless = true;
    console.error('Hidden rolls can not be revealed:', reason);
  });
}

export const createRollsContext = ({
  userClient,
  adminClient,
  classes,
  items,
  homebrewItems,
  spells,
}: {
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
  classes: ClassLookup;
  items: ItemLookup;
  /** The homebrew a sheet carries, for an actor who may read that sheet. */
  homebrewItems?: { findOnCharacter(characterId: string, keys: string[]): Promise<ItemDto[]> };
  /** The spells a sheet has, SRD and homebrew, for an actor who may read that sheet. */
  spells?: SheetSpellLookup;
}) => {
  const facts = new SupabaseRollFactsRepository(
    userClient,
    new SupabaseCharacterRepository(userClient),
    homebrewItems,
    spells,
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
