import { describe, expect, it } from 'vitest';

import {
  type SavedAction,
  hiddenActionsSchema,
  savedActionsSchema,
  validateSavedActions,
} from './saved-actions';

const ID = '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30';
const DAGGER = 'dnd5e:srd-5.1:item:dagger';

const action = (fields: Partial<SavedAction> = {}): SavedAction => ({
  id: ID,
  name: 'Adaga envenenada',
  itemRef: DAGGER,
  replaces: `gen:${DAGGER}:melee`,
  attack: { v: 1, formula: '1d20 + PROF + DEX' },
  damage: [{ v: 1, formula: '1d4 + DEX + 1d6', type: 'piercing' }],
  ...fields,
});

describe('forma das ações salvas (schema)', () => {
  it('aceita uma ação completa e uma sem item', () => {
    const unarmed = {
      id: crypto.randomUUID(),
      name: 'Ataque desarmado',
      attack: { v: 1, formula: '1d20 + PROF + STR' },
      damage: [{ v: 1, formula: '1 + STR', type: 'bludgeoning' }],
    };
    expect(savedActionsSchema.safeParse([action(), unarmed]).success).toBe(true);
  });

  it.each([
    ['id que não é uuid', { id: 'a1' }],
    ['nome vazio', { name: '  ' }],
    ['nome com 61 caracteres', { name: 'x'.repeat(61) }],
    ['itemRef que não é de item', { itemRef: 'dnd5e:srd-5.1:spell:fireball' }],
    ['replaces que não é id gerado', { replaces: 'gen:dagger:melee' }],
    ['versão desconhecida', { attack: { v: 2, formula: '1d20' } }],
    ['sem acerto nem dano', { attack: undefined, damage: undefined }],
    ['cinco linhas de dano', { damage: Array(5).fill({ v: 1, formula: '1d4', type: 'piercing' }) }],
    ['tipo de dano desconhecido', { damage: [{ v: 1, formula: '1d4', type: 'sonic' }] }],
    ['ability fora da lista', { attack: { v: 1, formula: '1d20', ability: 'CON' } }],
  ])('recusa %s', (_name, fields) => {
    expect(savedActionsSchema.safeParse([action(fields as Partial<SavedAction>)]).success).toBe(
      false,
    );
  });

  it('recusa ids repetidos e mais de 50 ações', () => {
    expect(savedActionsSchema.safeParse([action(), action()]).success).toBe(false);
    const many = Array.from({ length: 51 }, () => action({ id: crypto.randomUUID() }));
    expect(savedActionsSchema.safeParse(many).success).toBe(false);
  });

  it('hiddenActions: só ids gerados bem formados, até 200', () => {
    expect(hiddenActionsSchema.safeParse([`gen:${DAGGER}:thrown`]).success).toBe(true);
    expect(hiddenActionsSchema.safeParse(['gen:dagger:thrown']).success).toBe(false);
    expect(hiddenActionsSchema.safeParse(Array(201).fill(`gen:${DAGGER}:thrown`)).success).toBe(
      false,
    );
  });
});

describe('validação das fórmulas ao salvar (motor de dados)', () => {
  it('ações válidas: nenhum erro', () => {
    expect(validateSavedActions([action(), action({ attack: undefined })])).toBeNull();
  });

  it('tag desconhecida no acerto é recusada, com a ação e o campo', () => {
    expect(
      validateSavedActions([
        action({ id: crypto.randomUUID() }),
        action({ attack: { v: 1, formula: '1d20 + DES' } }),
      ]),
    ).toEqual({ index: 1, field: 'attack', code: 'unknown-tag' });
  });

  it('tag em minúscula ou alias traduzido não vale: a fórmula salva é canônica', () => {
    expect(validateSavedActions([action({ attack: { v: 1, formula: '1d20 + dex' } })])).toEqual(
      expect.objectContaining({ field: 'attack' }),
    );
  });

  it('acerto sem exatamente um d20 principal é recusado', () => {
    expect(validateSavedActions([action({ attack: { v: 1, formula: '1d6 + STR' } })])).toEqual({
      index: 0,
      field: 'attack',
      code: 'principal-die-required',
    });
    expect(validateSavedActions([action({ attack: { v: 1, formula: '1d20 + 1d20' } })])).toEqual(
      expect.objectContaining({ code: 'principal-die-required' }),
    );
  });

  it('fora dos limites é recusado', () => {
    expect(
      validateSavedActions([action({ attack: { v: 1, formula: `1d20 + ${'1 + '.repeat(12)}1` } })]),
    ).toEqual(expect.objectContaining({ field: 'attack', code: 'too-many-terms' }));
    expect(
      validateSavedActions([action({ damage: [{ v: 1, formula: '101d6', type: 'fire' }] })]),
    ).toEqual({ index: 0, field: 'damage', line: 0, code: 'too-many-dice-in-term' });
  });

  it('o dano que passaria do limite no crítico é recusado já ao salvar', () => {
    expect(
      validateSavedActions([
        action({
          damage: [
            { v: 1, formula: '1d4', type: 'piercing' },
            { v: 1, formula: '60d6', type: 'fire' },
          ],
        }),
      ]),
    ).toEqual({ index: 0, field: 'damage', line: 1, code: 'too-many-dice-in-term' });
  });

  it('o acerto que passaria do limite com vantagem é recusado já ao salvar', () => {
    expect(validateSavedActions([action({ attack: { v: 1, formula: '1d20 + 98d6' } })])).toBeNull();
    expect(validateSavedActions([action({ attack: { v: 1, formula: '1d20 + 99d6' } })])).toEqual({
      index: 0,
      field: 'attack',
      code: 'too-many-dice',
    });
  });

  it('dano com d20 é só um dado de dano', () => {
    expect(
      validateSavedActions([action({ damage: [{ v: 1, formula: '1d20', type: 'fire' }] })]),
    ).toBeNull();
  });
});

describe('Ataque Desarmado (#366)', () => {
  const punch = {
    id: '3e1c9b75-6f4a-4b8d-9a2e-8d0f1b4c7e63',
    name: 'Soco',
    attack: { v: 1 as const, formula: '1d20 + PROF + STR' },
  };

  it('a marca unarmed é aceita e volta igual', () => {
    const parsed = savedActionsSchema.parse([{ ...punch, unarmed: true }]);
    expect(parsed).toEqual([{ ...punch, unarmed: true }]);
  });

  it('só true: false ou outro valor é recusado', () => {
    expect(savedActionsSchema.safeParse([{ ...punch, unarmed: false }]).success).toBe(false);
    expect(savedActionsSchema.safeParse([{ ...punch, unarmed: 'yes' }]).success).toBe(false);
  });
});
