import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseCharacterRepository } from '@backend/contexts/characters/infrastructure/repositories/supabase-character.repository';

import { RollTargetsUseCase } from './application/roll-targets.use-case';
import { RollUseCase } from './application/roll.use-case';
import { type ClassLookup, Dnd5eRoller, type ItemLookup } from './dnd5e/dnd5e-roller';
import { SlidingWindowLimiter } from './domain/rate-limit';
import { RecentRolls } from './domain/recent-rolls';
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
  const roll = new RollUseCase({
    limiter,
    recent,
    facts: new SupabaseRollFactsRepository(userClient, new SupabaseCharacterRepository(userClient)),
    conditions: new SupabasePartyConditionsRepository(adminClient),
    publisher: new SupabaseRollPublisher(adminClient),
    rollers: { dnd5e: new Dnd5eRoller(classes, items) },
    newId: () => crypto.randomUUID(),
  });
  const targets = new RollTargetsUseCase(
    new SupabaseRollTargetsRepository(userClient),
    targetsLimiter,
  );
  return {
    roll: roll.execute.bind(roll),
    recall: roll.recall.bind(roll),
    targets: targets.execute.bind(targets),
  };
};

export type RollsContext = ReturnType<typeof createRollsContext>;
