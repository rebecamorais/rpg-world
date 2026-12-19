import { describe, expect, it } from 'vitest';

import { assertNothing, assertRefused } from './policy-refusal';

const policy = [
  [
    'Storage',
    { status: 400, statusCode: '403', message: 'new row violates row-level security policy' },
  ],
  ['API de dados', { code: '42501', message: 'permission denied for table characters' }],
] as const;
const outage = [
  ['tempo esgotado', new DOMException('The operation was aborted due to timeout', 'TimeoutError')],
  ['erro 500', { status: 500, statusCode: '500', message: 'Internal Server Error' }],
  ['limite de pedidos', { status: 429, message: 'Too many requests' }],
  ['chave recusada', { status: 401, message: 'Invalid API key' }],
  ['tempo esgotado na API de dados', { code: '', message: 'TimeoutError: aborted' }],
] as const;

describe('assertRefused', () => {
  it.each(policy)('aceita a recusa da política (%s)', (_, error) => {
    expect(() => assertRefused({ data: null, error }, 'entrou')).not.toThrow();
  });
  it.each(outage)('não aceita outra falha: %s', (_, error) => {
    expect(() => assertRefused({ data: null, error }, 'entrou')).toThrow(/not because of a policy/);
  });
  it('falha se o pedido passou', () => {
    expect(() => assertRefused({ data: {}, error: null }, 'entrou')).toThrow('entrou');
  });
});

describe('assertNothing', () => {
  it('aceita uma lista vazia', () => {
    expect(() => assertNothing({ data: [], error: null }, 'leu')).not.toThrow();
  });
  it.each(policy)('aceita a recusa da política (%s)', (_, error) => {
    expect(() => assertNothing({ data: null, error }, 'leu')).not.toThrow();
  });
  it.each(outage)('não aceita outra falha: %s', (_, error) => {
    expect(() => assertNothing({ data: null, error }, 'leu')).toThrow(/not because of a policy/);
  });
  it.each([[[{ name: 'x' }]], [null]])('falha com %j sem erro', (data) => {
    expect(() => assertNothing({ data, error: null }, 'leu')).toThrow('leu');
  });
});
