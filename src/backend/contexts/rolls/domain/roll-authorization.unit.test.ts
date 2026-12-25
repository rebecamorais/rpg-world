import { describe, expect, it } from 'vitest';

import { RollError, RollErrorCodes } from './RollError';
import { type RollFacts, authorizeRoll } from './roll-authorization';
import type { RollTarget } from './roll-request';

const OWNER = 'owner';
const GM = 'gm';
const OTHER = 'other';
const X = 'party-x';
const SELF: RollTarget = { kind: 'self' };
const TO_X: RollTarget = { kind: 'party', partyId: X };

const pc = { ownerId: OWNER, kind: 'pc' as const };
const npcOfGm = { ownerId: GM, kind: 'npc' as const };

/** Party X as the actor sees it: its GM, whether the actor is an active member, whether the character is brought. */
const partyX = (actorIsActiveMember: boolean, characterBrought: boolean) => ({
  gmId: GM,
  actorIsActiveMember,
  characterBrought,
});

const facts = (over: Partial<RollFacts> = {}): RollFacts => ({
  character: null,
  party: null,
  actorGmsACharacterParty: false,
  ...over,
});

const outcome = (
  actorId: string,
  target: RollTarget,
  rollFacts: RollFacts,
  hidden = false,
): 'ok' | string => {
  try {
    authorizeRoll({ actorId, target, hidden }, rollFacts);
    return 'ok';
  } catch (error) {
    if (error instanceof RollError) return error.code;
    throw error;
  }
};

// The table of section 7 of the rolls design, one row per case, plus the two extra rows it asks for
describe('authorizeRoll: tabela da seção 7', () => {
  it('dona do personagem, o dela, self: sim', () => {
    expect(outcome(OWNER, SELF, facts({ character: pc }))).toBe('ok');
  });

  it('dona, party:X: só se é membro ativo de X e o personagem está levado a X', () => {
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: partyX(true, true) }))).toBe('ok');
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: partyX(true, false) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: partyX(false, true) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
  });

  it('membro que saiu da mesa (sem vínculo ativo, personagem já fora): não', () => {
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: partyX(false, false) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
    // A party the actor can no longer see at all
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: null }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
  });

  it('personagem retirado da mesa: nem a dona nem o mestre publicam em X', () => {
    const removed = facts({ character: pc, party: partyX(true, false) });
    expect(outcome(OWNER, TO_X, removed)).toBe(RollErrorCodes.FORBIDDEN);
    expect(outcome(GM, TO_X, { ...removed, party: partyX(false, false) })).toBe(
      RollErrorCodes.FORBIDDEN,
    );
  });

  it('mestre de X, personagem levado a X (jogador), party:X: sim', () => {
    expect(outcome(GM, TO_X, facts({ character: pc, party: partyX(false, true) }))).toBe('ok');
  });

  it('mestre de X, NPC dele, party:X: sim (NPC do mestre conta como levado às mesas dele)', () => {
    expect(outcome(GM, TO_X, facts({ character: npcOfGm, party: partyX(false, false) }))).toBe(
      'ok',
    );
  });

  it('NPC de outra pessoa nunca está levado a X', () => {
    const npcOfOther = { ownerId: OTHER, kind: 'npc' as const };
    expect(outcome(GM, TO_X, facts({ character: npcOfOther, party: partyX(false, false) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
  });

  it('mestre de X, personagem levado a X, self: sim (só o mestre vê)', () => {
    expect(outcome(GM, SELF, facts({ character: pc, actorGmsACharacterParty: true }))).toBe('ok');
  });

  it('mestre de X, personagem levado só a outra mesa Y: não, para nenhum destino em X', () => {
    // The GM of X reads the sheet through Y (he is GM of Y too), but it is not brought to X
    const onlyInY = facts({
      character: pc,
      party: partyX(false, false),
      actorGmsACharacterParty: true,
    });
    expect(outcome(GM, TO_X, onlyInY)).toBe(RollErrorCodes.FORBIDDEN);
    expect(outcome(GM, TO_X, onlyInY, true)).toBe(RollErrorCodes.FORBIDDEN);
  });

  it('quem não é dona nem mestre de uma mesa do personagem, self: não', () => {
    expect(outcome(OTHER, SELF, facts({ character: pc }))).toBe(RollErrorCodes.FORBIDDEN);
  });

  it('qualquer um, sem personagem, self: sim', () => {
    expect(outcome(OTHER, SELF, facts())).toBe('ok');
  });

  it('sem personagem, party:X: só membro ativo ou mestre de X', () => {
    expect(outcome(OTHER, TO_X, facts({ party: partyX(true, false) }))).toBe('ok');
    expect(outcome(GM, TO_X, facts({ party: partyX(false, false) }))).toBe('ok');
    expect(outcome(OTHER, TO_X, facts({ party: partyX(false, false) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
    expect(outcome(OTHER, TO_X, facts({ party: null }))).toBe(RollErrorCodes.FORBIDDEN);
  });

  it('mestre de X com um personagem de jogador dele, não levado a X: não (só o NPC conta como levado)', () => {
    const pcOfGm = { ownerId: GM, kind: 'pc' as const };
    expect(outcome(GM, TO_X, facts({ character: pcOfGm, party: partyX(false, false) }))).toBe(
      RollErrorCodes.FORBIDDEN,
    );
  });

  it('mesa sem mestre: ninguém é mestre dela', () => {
    const noGm = { gmId: null, actorIsActiveMember: false, characterBrought: true };
    expect(outcome(GM, TO_X, facts({ character: pc, party: noGm }))).toBe(RollErrorCodes.FORBIDDEN);
  });
});

describe('authorizeRoll: hidden', () => {
  it('só o mestre de X, com destino party:X', () => {
    expect(outcome(GM, TO_X, facts({ character: pc, party: partyX(false, true) }), true)).toBe(
      'ok',
    );
    expect(outcome(GM, TO_X, facts({ party: partyX(false, false) }), true)).toBe('ok');
  });

  it('mestre com destino self: 403, em vez de ignorar', () => {
    expect(outcome(GM, SELF, facts({ character: pc, actorGmsACharacterParty: true }), true)).toBe(
      RollErrorCodes.HIDDEN_FORBIDDEN,
    );
  });

  it('mestre de X com destino self: a mesa nos fatos não libera a escondida', () => {
    // Hidden is for a roll sent to the party; the party being known is not enough. The route
    // never loads a party for a self target: this pins the function, not a state it produces
    const known = facts({ character: npcOfGm, party: partyX(false, true) });
    expect(outcome(GM, SELF, known, true)).toBe(RollErrorCodes.HIDDEN_FORBIDDEN);
    expect(outcome(GM, SELF, known)).toBe('ok');
  });

  it('mesa que a pessoa não vê: 403, pública ou escondida', () => {
    expect(outcome(GM, TO_X, facts({ character: pc }))).toBe(RollErrorCodes.FORBIDDEN);
    expect(outcome(GM, TO_X, facts({ character: pc }), true)).toBe(RollErrorCodes.HIDDEN_FORBIDDEN);
  });

  it('dona membro ativo, com tudo certo para publicar: 403 com hidden', () => {
    expect(outcome(OWNER, TO_X, facts({ character: pc, party: partyX(true, true) }), true)).toBe(
      RollErrorCodes.HIDDEN_FORBIDDEN,
    );
    expect(outcome(OWNER, TO_X, facts({ party: partyX(true, false) }), true)).toBe(
      RollErrorCodes.HIDDEN_FORBIDDEN,
    );
  });
});
