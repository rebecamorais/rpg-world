import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { getItemCatalog } from '@backend/contexts/items';

import type { Database } from '@database-types';

import { type ArmorClassRow, sheetArmorClasses } from './sheet-armor-classes';

const CHAIN_MAIL = 'dnd5e:srd-5.1:item:chain-mail';
const SHIELD = 'dnd5e:srd-5.1:item:shield';

const row = (id: string, system_data: Record<string, unknown>): ArmorClassRow =>
  ({ id, kind: 'pc', level: 1, attributes: { DEX: 14 }, system_data }) as ArmorClassRow;

/** A reader whose database answers with these containers, or with an error. */
function reader(answer: { data: unknown; error: unknown }, failsFor: string[] = []) {
  const query = { select: vi.fn(), in: vi.fn(), eq: vi.fn(async () => answer) };
  query.select.mockReturnValue(query);
  query.in.mockReturnValue(query);
  const from = vi.fn(() => query);
  const read = sheetArmorClasses({ from } as unknown as SupabaseClient<Database>, {
    classes: getClassCatalog(),
    items: {
      onCharacter: (id) => ({
        findByKeys: async (keys) => {
          if (failsFor.includes(id)) throw new Error('homebrew down');
          return getItemCatalog().findByKeys(keys);
        },
      }),
    },
  });
  return { read, from, query };
}
const container = (character_id: string, ...refs: string[]) => ({
  character_id,
  inventory_items: refs.map((item_ref) => ({ item_ref })),
});

describe('CA das fichas no combate', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a ficha manual usa o número salvo, sem ler a mochila', async () => {
    const { read, from } = reader({ data: [], error: null });
    const acs = await read([
      row('old', { ac: 17 }),
      row('zero', { ac: 0 }),
      row('bare', {}),
      { ...row('empty', {}), system_data: null as never },
    ]);
    expect([...acs]).toEqual([
      ['old', 17],
      // 0 is "no AC typed": 10, as the sheet itself shows it
      ['zero', 10],
      ['bare', 10],
      ['empty', 10],
    ]);
    expect(from).not.toHaveBeenCalled();
  });

  it('a automática soma o que está equipado em todos os lugares dela, e só dela', async () => {
    const { read, query } = reader({
      data: [container('a', CHAIN_MAIL), container('a', SHIELD), container('b')],
      error: null,
    });
    const automatic = { ac: 30, acAutomatic: true };
    const acs = await read([row('a', automatic), row('b', automatic), row('old', { ac: 17 })]);
    expect([...acs]).toEqual([
      ['a', 18],
      ['b', 12],
      ['old', 17],
    ]);
    expect(query.in).toHaveBeenCalledWith('character_id', ['a', 'b']);
  });

  it('sem conseguir ler a mochila a automática fica sem número, e a manual não muda', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { read } = reader({ data: null, error: { message: 'down' } });
    const acs = await read([row('a', { ac: 30, acAutomatic: true }), row('old', { ac: 17 })]);
    expect([...acs]).toEqual([
      ['a', null],
      ['old', 17],
    ]);
    expect(error).toHaveBeenCalled();
  });

  it('a busca dos itens de um personagem falhando não apaga a CA dos outros', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { read } = reader(
      { data: [container('a', CHAIN_MAIL), container('b', CHAIN_MAIL)], error: null },
      ['a'],
    );
    const automatic = { acAutomatic: true };
    expect([...(await read([row('a', automatic), row('b', automatic)]))]).toEqual([
      ['a', null],
      ['b', 16],
    ]);
    expect(error).toHaveBeenCalledOnce();
  });

  it('uma ficha estragada não derruba as outras', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { read } = reader({ data: [container('bad'), container('ok')], error: null });
    const acs = await read([
      row('bad', { acAutomatic: true, class: 42 }),
      row('ok', { acAutomatic: true }),
    ]);
    expect([...acs]).toEqual([
      ['bad', null],
      ['ok', 12],
    ]);
  });
});
