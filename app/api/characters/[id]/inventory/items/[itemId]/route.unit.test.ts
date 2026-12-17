import { SESSION_USER, api, jsonRequest, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE, PATCH } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const ID = '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
const ITEM = '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30';
const url = `/api/characters/${ID}/inventory/items/${ITEM}`;
const MAIL = 'dnd5e:srd-5.1:item:chain-mail';
const context = () => routeContext({ id: ID, itemId: ITEM });

describe('/api/characters/[id]/inventory/items/[itemId]', () => {
  beforeEach(() => resetApi());

  it('PATCH grava a quantidade absoluta e responde 204', async () => {
    const res = await PATCH(jsonRequest(url, 'PATCH', { quantity: 7 }), context());

    expect(res.status).toBe(204);
    expect(api.charactersApi.setItemQuantity).toHaveBeenCalledWith(ID, SESSION_USER.id, ITEM, 7);
  });

  it.each([0, 10_000, 2.5, '3'])('PATCH responde 400 com quantidade %s', async (quantity) => {
    const res = await PATCH(jsonRequest(url, 'PATCH', { quantity }), context());
    expect(res.status).toBe(400);
    expect(api.charactersApi.setItemQuantity).not.toHaveBeenCalled();
  });

  it('PATCH com delta e chave soma no banco e devolve a quantidade nova', async () => {
    const key = '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a';
    api.charactersApi.changeItemQuantity.mockResolvedValue({ quantity: 3 });

    const res = await PATCH(jsonRequest(url, 'PATCH', { delta: 1, key }), context());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ quantity: 3 });
    expect(api.charactersApi.changeItemQuantity).toHaveBeenCalledWith(ID, SESSION_USER.id, ITEM, {
      delta: 1,
      key,
    });
  });

  it('PATCH com equipped marca a pilha e devolve o estado', async () => {
    api.charactersApi.setItemEquipped.mockResolvedValue({ equipped: true });

    const res = await PATCH(jsonRequest(url, 'PATCH', { equipped: true }), context());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ equipped: true });
    expect(api.charactersApi.setItemEquipped).toHaveBeenCalledWith(ID, SESSION_USER.id, ITEM, true);
  });

  it('PATCH com armorBase e chave escolhe a armadura e devolve a entrada nova', async () => {
    const key = '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a';
    api.charactersApi.setItemArmorBase.mockResolvedValue({ id: 'new', base: MAIL });

    const res = await PATCH(
      jsonRequest(`${url}?locale=pt`, 'PATCH', { armorBase: MAIL, key }),
      context(),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'new', base: MAIL });
    expect(api.charactersApi.setItemArmorBase).toHaveBeenCalledWith(
      ID,
      SESSION_USER.id,
      ITEM,
      { base: MAIL, key },
      'pt',
    );
  });

  it.each([
    { armorBase: MAIL },
    { armorBase: 'chain-mail', key: '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a' },
    { armorBase: `${MAIL}@x`, key: '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a' },
    { armorBase: 'Chain Mail', key: '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a' },
    { armorBase: '../x', key: '3d2c1b0a-9f8e-4d7c-8b6a-5f4e3d2c1b0a' },
  ])('PATCH com armadura malformada ou sem chave responde 400 (%o)', async (body) => {
    const res = await PATCH(jsonRequest(url, 'PATCH', body), context());
    expect(res.status).toBe(400);
    expect(api.charactersApi.setItemArmorBase).not.toHaveBeenCalled();
  });

  it('PATCH com equipped que não é booleano responde 400', async () => {
    const res = await PATCH(jsonRequest(url, 'PATCH', { equipped: 'yes' }), context());
    expect(res.status).toBe(400);
    expect(api.charactersApi.setItemEquipped).not.toHaveBeenCalled();
  });

  it('PATCH com delta sem chave responde 400', async () => {
    const res = await PATCH(jsonRequest(url, 'PATCH', { delta: 1 }), context());
    expect(res.status).toBe(400);
    expect(api.charactersApi.changeItemQuantity).not.toHaveBeenCalled();
  });

  it('PATCH responde 400 com itemId que não é uuid', async () => {
    const res = await PATCH(
      jsonRequest(url, 'PATCH', { quantity: 1 }),
      routeContext({ id: ID, itemId: 'x' }),
    );
    expect(res.status).toBe(400);
  });

  it('DELETE remove a entrada e responde 204', async () => {
    const res = await DELETE(jsonRequest(url, 'DELETE'), context());

    expect(res.status).toBe(204);
    expect(api.charactersApi.removeItem).toHaveBeenCalledWith(ID, SESSION_USER.id, ITEM);
  });

  it('DELETE responde 400 com itemId que não é uuid', async () => {
    const res = await DELETE(jsonRequest(url, 'DELETE'), routeContext({ id: ID, itemId: 'x' }));
    expect(res.status).toBe(400);
    expect(api.charactersApi.removeItem).not.toHaveBeenCalled();
  });
});
