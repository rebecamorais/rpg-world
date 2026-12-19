import { SESSION_USER, api, jsonRequest, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@backend/shared/domain/AppError';

import { DELETE, GET, PUT } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const ID = '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
const url = `/api/characters/${ID}`;

describe('/api/characters/[id]', () => {
  beforeEach(() => resetApi());

  it('GET busca o personagem pelo id em nome do usuário da sessão', async () => {
    api.charactersApi.getById.mockResolvedValue({ id: ID, name: 'Hero' });

    const res = await GET(jsonRequest(url), routeContext({ id: ID }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: ID, name: 'Hero' });
    expect(api.charactersApi.getById).toHaveBeenCalledWith(ID, SESSION_USER.id);
  });

  it('GET responde 400 quando o id não é um UUID', async () => {
    const res = await GET(jsonRequest('/api/characters/abc'), routeContext({ id: 'abc' }));

    expect(res.status).toBe(400);
    expect(api.charactersApi.getById).not.toHaveBeenCalled();
  });

  it('GET repassa o 403 quando o personagem é de outro usuário', async () => {
    api.charactersApi.getById.mockRejectedValue(
      new AppError('character_error_access_forbidden', 'forbidden'),
    );

    const res = await GET(jsonRequest(url), routeContext({ id: ID }));

    expect(res.status).toBe(403);
  });

  it('PUT atualiza só os campos validados, com o dono vindo da sessão', async () => {
    api.charactersApi.update.mockResolvedValue({ id: ID });

    const res = await PUT(
      jsonRequest(url, 'PUT', { updates: { name: 'Renamed', hpCurrent: 5, ownerUsername: 'x' } }),
      routeContext({ id: ID }),
    );

    expect(res.status).toBe(200);
    expect(api.charactersApi.update).toHaveBeenCalledWith({
      id: ID,
      ownerUsername: SESSION_USER.id,
      updates: { name: 'Renamed', hpCurrent: 5 },
    });
  });

  it('PUT responde 400 com update fora dos limites', async () => {
    const res = await PUT(
      jsonRequest(url, 'PUT', { updates: { level: 21 } }),
      routeContext({ id: ID }),
    );

    expect(res.status).toBe(400);
    expect(api.charactersApi.update).not.toHaveBeenCalled();
  });

  it('PUT passa as escolhas da classe e as dispensadas ao caso de uso', async () => {
    api.charactersApi.update.mockResolvedValue({ id: ID });
    const updates = {
      classChoices: { '2014/bard/skills': ['ARCANA', 'HISTORY', 'STEALTH'] },
      dismissedChoices: ['2014/bard/tools'],
    };

    const res = await PUT(jsonRequest(url, 'PUT', { updates }), routeContext({ id: ID }));

    expect(res.status).toBe(200);
    expect(api.charactersApi.update).toHaveBeenCalledWith({
      id: ID,
      ownerUsername: SESSION_USER.id,
      updates,
    });
  });

  it.each([
    ['identidade de escolha fora do formato', { classChoices: { bard: ['ARCANA'] } }],
    ['escolha que não é lista', { classChoices: { '2014/bard/skills': 'ARCANA' } }],
    ['dispensa fora do formato', { dismissedChoices: ['Bard skills'] }],
    ['dispensas que não são lista', { dismissedChoices: '2014/bard/skills' }],
  ])('PUT responde 400 com %s', async (_case, updates) => {
    const res = await PUT(jsonRequest(url, 'PUT', { updates }), routeContext({ id: ID }));

    expect(res.status).toBe(400);
    expect(api.charactersApi.update).not.toHaveBeenCalled();
  });

  it('PUT com a revisão vista repassa a revisão e devolve a nova', async () => {
    api.charactersApi.update.mockResolvedValue({ id: ID, revision: 8 });

    const res = await PUT(
      jsonRequest(url, 'PUT', { updates: { ac: 18 }, revision: 7 }),
      routeContext({ id: ID }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: ID, revision: 8 });
    expect(api.charactersApi.update).toHaveBeenCalledWith({
      id: ID,
      ownerUsername: SESSION_USER.id,
      updates: { ac: 18 },
      revision: 7,
    });
  });

  it('PUT de um toque de jogo repassa só os gastos', async () => {
    api.charactersApi.update.mockResolvedValue({ id: ID });
    const play = { spellSlotsUsed: { '1': 2 }, hitDiceSpent: 0 };

    const res = await PUT(jsonRequest(url, 'PUT', { updates: {}, play }), routeContext({ id: ID }));

    expect(res.status).toBe(200);
    expect(api.charactersApi.update).toHaveBeenCalledWith({
      id: ID,
      ownerUsername: SESSION_USER.id,
      updates: {},
      play,
    });
  });

  it.each([
    ['círculo fora de 1 a 9', { spellSlotsUsed: { '10': 1 } }],
    ['gasto negativo', { hitDiceSpent: -1 }],
    ['recurso fora do formato', { resourcesUsed: { rage: 1 } }],
    ['pontos quebrados', { spellPointsCurrent: 1.5 }],
  ])('PUT responde 400 a um toque com %s', async (_case, play) => {
    const res = await PUT(jsonRequest(url, 'PUT', { updates: {}, play }), routeContext({ id: ID }));

    expect(res.status).toBe(400);
    expect(api.charactersApi.update).not.toHaveBeenCalled();
  });

  it('PUT com revisão antiga responde 409 com code conflict e a revisão de agora', async () => {
    api.charactersApi.update.mockRejectedValue(
      new AppError('character_error_conflict', 'conflict', { code: 'conflict', revision: 9 }),
    );

    const res = await PUT(
      jsonRequest(url, 'PUT', { updates: { ac: 18 }, revision: 7 }),
      routeContext({ id: ID }),
    );

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: 'character_error_conflict',
      code: 'conflict',
      revision: 9,
    });
  });

  it('PUT recusa revisão que não é inteiro não negativo', async () => {
    const res = await PUT(
      jsonRequest(url, 'PUT', { updates: { ac: 18 }, revision: -1 }),
      routeContext({ id: ID }),
    );

    expect(res.status).toBe(400);
    expect(api.charactersApi.update).not.toHaveBeenCalled();
  });

  it('DELETE remove o personagem e responde 204', async () => {
    api.charactersApi.delete.mockResolvedValue({ deleted: true });

    const res = await DELETE(jsonRequest(url, 'DELETE'), routeContext({ id: ID }));

    expect(res.status).toBe(204);
    expect(api.charactersApi.delete).toHaveBeenCalledWith(ID, SESSION_USER.id);
  });
});
