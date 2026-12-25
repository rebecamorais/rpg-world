import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { RECEIPT_TTL_MS, RollReceipts, parseReceiptKeys } from './roll-receipt';

const SECRET_A = 'a'.repeat(32);
const SECRET_B = 'b'.repeat(40);
const NOW = 1_800_000_000_000;

const receipts = (keys: string, now = () => NOW) => new RollReceipts(parseReceiptKeys(keys), now);
const rolled = {
  rollId: 'roll-1',
  actorId: 'gm',
  partyId: 'party-x',
  characterId: null,
  total: 17,
};
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const readAs = (token: string) => {
  try {
    return receipts(`a:${SECRET_A}`).read(token);
  } catch (error) {
    return (error as { code: string }).code;
  }
};

describe('RollReceipts', () => {
  it('assina e lê de volta o que foi rolado, por 12 horas', () => {
    const service = receipts(`a:${SECRET_A}`);
    const { token, until } = service.issue(rolled)!;
    expect(until).toBe(NOW + 12 * 60 * 60 * 1000);
    expect(service.read(token)).toEqual({
      v: 1,
      kid: 'a',
      visibility: 'hidden',
      iat: NOW,
      exp: until,
      ...rolled,
    });
  });

  it('vale até o último instante e vence nele', () => {
    const { token } = receipts(`a:${SECRET_A}`).issue(rolled)!;
    const at = (now: number) => () => receipts(`a:${SECRET_A}`, () => now).read(token);
    expect(at(NOW + RECEIPT_TTL_MS - 1)).not.toThrow();
    expect(at(NOW + RECEIPT_TTL_MS)).toThrow('roll_error_receipt_expired');
  });

  it('rotação: a primeira chave assina, todas conferem, e a retirada deixa de valer', () => {
    const old = receipts(`a:${SECRET_A}`).issue(rolled)!.token;
    const both = receipts(`b:${SECRET_B},a:${SECRET_A}`);
    expect(both.read(old).kid).toBe('a');
    expect(both.read(both.issue(rolled)!.token).kid).toBe('b');
    expect(() => receipts(`b:${SECRET_B}`).read(old)).toThrow('roll_error_receipt_invalid');
  });

  it('um total, uma pessoa ou um prazo trocados não passam', () => {
    const { token } = receipts(`a:${SECRET_A}`).issue(rolled)!;
    const [body, signature] = token.split('.');
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as object;
    for (const forged of [{ total: 30 }, { actorId: 'x' }, { exp: NOW * 2 }, { partyId: 'y' }]) {
      expect(readAs(`${encode({ ...payload, ...forged })}.${signature}`)).toBe(
        'roll_error_receipt_invalid',
      );
    }
  });

  it('assinado com a chave certa, mas com outra forma: recusado', () => {
    const sign = (payload: unknown) => {
      const body = encode(payload);
      return `${body}.${createHmac('sha256', SECRET_A).update(body).digest('base64url')}`;
    };
    const good = { v: 1, kid: 'a', visibility: 'hidden', iat: NOW, exp: NOW + 1, ...rolled };
    expect(readAs(sign(good))).toEqual(good);
    expect(readAs(sign({ ...good, v: 2 }))).toBe('roll_error_receipt_invalid');
    expect(readAs(sign({ ...good, visibility: 'public' }))).toBe('roll_error_receipt_invalid');
    expect(readAs(sign({ ...good, total: '17' }))).toBe('roll_error_receipt_invalid');
  });

  it.each(['', '.', 'x', 'x.y', 'bnVsbA.x', `${encode({ kid: 'a' })}.`, `${encode([])}.a.b`])(
    'texto que não é recibo (%j): recusado, sem estourar',
    (token) => expect(readAs(token)).toBe('roll_error_receipt_invalid'),
  );

  it('um recibo verdadeiro com um pedaço a mais é recusado', () => {
    const { token } = receipts(`a:${SECRET_A}`).issue(rolled)!;
    expect(readAs(token)).toMatchObject({ rollId: 'roll-1' });
    expect(readAs(`${token}.extra`)).toBe('roll_error_receipt_invalid');
    expect(readAs(`${token}.`)).toBe('roll_error_receipt_invalid');
  });

  it('a known kid with a signature of the wrong length is invalid, not a crypto error', () => {
    expect(readAs(`${encode({ kid: 'a' })}.abc`)).toBe('roll_error_receipt_invalid');
  });

  it('avisa quando uma escondida sai sem recibo, e só então', () => {
    const onKeyless = vi.fn();
    const none = new RollReceipts([], Date.now, onKeyless);
    expect(onKeyless).not.toHaveBeenCalled();
    none.issue(rolled);
    expect(onKeyless).toHaveBeenCalledOnce();
  });

  it('sem chave: não há recibo, e nenhum é aceito', () => {
    const { token } = receipts(`a:${SECRET_A}`).issue(rolled)!;
    const none = receipts('');
    expect(none.issue(rolled)).toBeNull();
    expect(() => none.read(token)).toThrow('roll_error_receipt_invalid');
  });
});

describe('parseReceiptKeys', () => {
  it('lê a lista na ordem, com espaços; o segredo pode ter dois-pontos', () => {
    expect(parseReceiptKeys(` b:${SECRET_B} , a:${SECRET_A}: `)).toEqual([
      { kid: 'b', secret: SECRET_B },
      { kid: 'a', secret: `${SECRET_A}:` },
    ]);
    expect(parseReceiptKeys(undefined)).toEqual([]);
    expect(parseReceiptKeys('')).toEqual([]);
    // A variable left with only spaces or a line break is no key, not a broken one
    expect(parseReceiptKeys('  \n')).toEqual([]);
  });

  it.each([
    ['segredo curto', 'a:curto'],
    ['sem kid', `:${SECRET_A}`],
    ['sem dois-pontos', SECRET_A],
    ['kid repetido', `a:${SECRET_A},a:${SECRET_B}`],
  ])('%s: recusada, sem repetir o segredo no erro', (_, keys) => {
    expect(() => parseReceiptKeys(keys)).toThrow(/ROLL_RECEIPT_KEYS/);
    try {
      parseReceiptKeys(keys);
    } catch (error) {
      expect((error as Error).message).not.toMatch(/curto|aaaa|bbbb/);
    }
  });
});
