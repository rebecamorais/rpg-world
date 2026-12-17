import { DiceError } from '@shared/dice/errors';
import { format, parse } from '@shared/dice/parse';
import type { RandomSource } from '@shared/dice/random';
import { evaluate } from '@shared/dice/roll';

import { RollError, RollErrorCodes } from '../domain/RollError';
import type { PartyConditionsRepo } from '../domain/party-conditions.repo';
import type { SlidingWindowLimiter } from '../domain/rate-limit';
import type { RecentRolls } from '../domain/recent-rolls';
import { authorizeRoll } from '../domain/roll-authorization';
import type { RollFactsRepo } from '../domain/roll-facts.repo';
import type { RollPublisher } from '../domain/roll-publisher.service';
import type { RollReceipts } from '../domain/roll-receipt';
import type { RollRequest } from '../domain/roll-request';
import {
  type CompletedRoll,
  type PrivateRoll,
  toPrivateRoll,
  toPublicRoll,
} from '../domain/roll-views';
import type { SystemRoll, SystemRoller } from '../domain/system-roller';

interface RollDeps {
  limiter: SlidingWindowLimiter;
  recent: RecentRolls;
  facts: RollFactsRepo;
  conditions: PartyConditionsRepo;
  publisher: RollPublisher;
  /** Signs the hidden rolls, so their total can be revealed later. */
  receipts: Pick<RollReceipts, 'issue'>;
  /** One roller per game system, by the sheet's `system`. */
  rollers: Partial<Record<string, SystemRoller>>;
  newId: () => string;
  /** Tests inject a source; the default is the engine's `crypto` one. */
  random?: RandomSource;
}

const FREE = 'free:';
/** The sheet rolls of the route's contract (design, section 7): they need a character. */
const SHEET_ROLL = /^(save|skill|check|action|spell):|^initiative$/;
/** A spell roll names its spell's key: `spell:<key>:attack`, `spell:<key>:damage:<line>:<slot>`. */
const SPELL_KEY = /^spell:(.+):(?:attack|(?:damage|healing):\d+:\d+)$/;

/**
 * `POST /api/rolls` (rolls design, sections 7 and 8): the server reads the saved sheet, rolls,
 * stores nothing, and publishes the public shape to the party's channel when the target is a party
 * and the roll is not hidden. In order: the rate limit, `hidden` with `self`, the facts (as the
 * actor, RLS), the joint authorization, the conditions of the target party's combat, the roll,
 * then the publication. A failed publication answers `published: false`; nothing is rolled again.
 * A request that comes twice with the same `requestId` gets the first answer (this instance only).
 */
export class RollUseCase {
  constructor(private readonly deps: RollDeps) {}

  async execute(request: RollRequest): Promise<PrivateRoll> {
    const { actorId, requestId } = request;
    if (!requestId) return this.roll(request);
    return this.deps.recent.once(actorId, requestId, () => this.roll(request));
  }

  /** The answer a person lost on the way, if this instance still holds it. Never rolls. */
  async recall(actorId: string, requestId: string): Promise<PrivateRoll> {
    const answer = this.deps.recent.find(actorId, requestId);
    if (!answer) throw new RollError(RollErrorCodes.NOT_HELD);
    return answer;
  }

  private async roll(request: RollRequest): Promise<PrivateRoll> {
    const { actorId, characterId, target, hidden } = request;
    const limit = this.deps.limiter.take(actorId);
    if (!limit.ok) {
      throw new RollError(RollErrorCodes.RATE_LIMITED, {
        retryAfter: Math.ceil(limit.retryAfterMs / 1000),
      });
    }
    if (hidden && target.kind === 'self') throw new RollError(RollErrorCodes.HIDDEN_FORBIDDEN);

    const partyId = target.kind === 'party' ? target.partyId : undefined;
    const spellKey = SPELL_KEY.exec(request.what)?.[1];
    const facts = await this.deps.facts.load({
      actorId,
      ...(characterId && { characterId }),
      ...(partyId && { partyId }),
      ...(spellKey && { spellKey }),
    });
    const { character } = facts;
    if (characterId && !character) throw new RollError(RollErrorCodes.CHARACTER_NOT_FOUND);
    authorizeRoll(
      { actorId, target, hidden },
      {
        ...facts,
        character: character && { ownerId: character.ownerUsername, kind: character.kind },
      },
    );

    const conditions =
      partyId && character ? await this.deps.conditions.conditionsOf(partyId, character.id) : [];

    let rolled: SystemRoll;
    try {
      if (character) {
        const roller = this.deps.rollers[character.system];
        if (!roller) throw new Error(`no roller for system ${character.system}`);
        rolled = roller.roll({
          character,
          what: request.what,
          mode: request.mode,
          conditions,
          stacks: facts.stacks,
          spell: facts.spell,
          random: this.deps.random,
        });
      } else {
        rolled = this.freeRoll(request);
      }
    } catch (error) {
      if (error instanceof DiceError) {
        throw new RollError(RollErrorCodes.INVALID_ROLL, { ...error.details, reason: error.code });
      }
      throw error;
    }

    const roll: CompletedRoll = {
      rollId: this.deps.newId(),
      ...(request.requestId && { requestId: request.requestId }),
      actorId,
      characterId: character?.id ?? null,
      characterIsNpc: character?.kind === 'npc',
      target,
      hidden,
      ...rolled,
    };

    let published = false;
    if (partyId && !hidden) {
      published = await this.deps.publisher.publish(partyId, toPublicRoll(roll)).catch(() => false);
    }
    const receipt =
      partyId && hidden
        ? this.deps.receipts.issue({
            rollId: roll.rollId,
            actorId,
            partyId,
            characterId: roll.characterId,
            total: roll.displayTotal,
          })
        : null;
    return toPrivateRoll(roll, published, receipt ?? undefined);
  }

  /** The free formula with no character: no system, so no tag resolves (never 0). */
  private freeRoll({ what, mode }: RollRequest): SystemRoll {
    if (!what.startsWith(FREE)) {
      if (SHEET_ROLL.test(what)) throw new RollError(RollErrorCodes.CHARACTER_REQUIRED);
      throw new RollError(RollErrorCodes.UNKNOWN_ROLL);
    }
    const formula = parse(what.slice(FREE.length), { tags: [] });
    const result = evaluate(formula, {
      type: 'free',
      mode,
      resolve: () => {
        throw new Error('no character to resolve tags');
      },
      random: this.deps.random,
    });
    return { what: `${FREE}${format(formula)}`, result, displayTotal: result.total, warnings: [] };
  }
}
