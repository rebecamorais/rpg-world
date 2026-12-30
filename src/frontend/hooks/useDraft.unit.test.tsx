import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mergeEdit, useDraft } from './useDraft';

type Hero = { name: string; stats: { str: number; dex: number }; hp: number };

const server: Hero = { name: 'Thor', stats: { str: 10, dex: 10 }, hp: 12 };

function renderDraft(initial: Hero | undefined) {
  return renderHook((props: { server: Hero | undefined }) => useDraft(props.server), {
    initialProps: { server: initial },
  });
}

describe('useDraft', () => {
  it('sem edições, o rascunho é o dado do servidor', () => {
    const { result } = renderDraft(server);

    expect(result.current.draft).toEqual(server);
    expect(result.current.isDirty).toBe(false);
  });

  it('aplica patches por cima do servidor sem alterá-lo', () => {
    const { result } = renderDraft(server);

    act(() => result.current.update({ name: 'Thor Odinson' }));

    expect(result.current.draft?.name).toBe('Thor Odinson');
    expect(result.current.isDirty).toBe(true);
    expect(server.name).toBe('Thor');
  });

  it('patches em função do rascunho não se perdem quando vêm juntos', () => {
    const { result } = renderDraft(server);

    act(() => {
      result.current.update((d) => ({ stats: { ...d.stats, str: 18 } }));
      result.current.update((d) => ({ stats: { ...d.stats, dex: 14 } }));
    });

    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 14 });
  });

  it('um refetch atualiza o que não foi editado e mantém o que foi', () => {
    const { result, rerender } = renderDraft(server);

    act(() => result.current.update({ name: 'Local edit' }));
    rerender({ server: { ...server, name: 'From server', hp: 30 } });

    expect(result.current.draft).toMatchObject({ name: 'Local edit', hp: 30 });
  });

  it('um toque calado depois de um refetch ainda não desenhado parte da ficha de agora e mantém a mudança do outro aparelho', async () => {
    const fresh = { ...server, stats: { str: 10, dex: 14 }, hp: 12 };
    let now: Hero = server;
    const { result, rerender } = renderHook(
      (props: { server: Hero }) => useDraft(props.server, () => now),
      { initialProps: { server } },
    );
    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    // The other device saved dex; the refetch landed but the render hasn't shown it yet
    now = fresh;
    let based: Hero | undefined;
    await act(() =>
      result.current.saveFields(
        (d) => ({ hp: d.hp - 1 }),
        async (saved, _fields, base) => {
          based = base;
          expect(saved).toMatchObject({ hp: 11, stats: { dex: 14 } });
        },
      ),
    );
    expect(based).toBe(fresh);
    rerender({ server: { ...fresh, hp: 11 } });
    // The tap is saved, my own edit is still pending, and the other device's change is kept
    expect(result.current.draft).toMatchObject({ hp: 11, stats: { str: 18, dex: 14 } });
    expect(result.current.isDirty).toBe(true);
  });

  it('commit salva o rascunho e volta a acompanhar o servidor', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update({ name: 'Saved' }));
    let persisted: Hero | undefined;

    await act(() =>
      result.current.commit(async (draft) => {
        persisted = draft;
      }),
    );
    rerender({ server: { ...server, name: 'Saved' } });

    expect(persisted?.name).toBe('Saved');
    expect(result.current.isDirty).toBe(false);
    expect(result.current.draft?.name).toBe('Saved');
  });

  it('commit entrega ao persist, além do rascunho, só as edições', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ name: 'Edited' }));
    let changes: Partial<Hero> | undefined;

    await act(() =>
      result.current.commit(async (_draft, edits) => {
        changes = edits;
      }),
    );

    expect(changes).toEqual({ name: 'Edited' });
  });

  it('mantém o que foi digitado enquanto o salvamento estava em andamento', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ name: 'First' }));
    let finish!: () => void;

    let saving!: Promise<void>;
    act(() => {
      saving = result.current.commit(() => new Promise<void>((resolve) => (finish = resolve)));
    });
    act(() => result.current.update({ hp: 5 }));
    await act(async () => {
      finish();
      await saving;
    });

    expect(result.current.isDirty).toBe(true);
    expect(result.current.draft?.hp).toBe(5);
  });

  it('um salvamento em segundo plano que termina durante o commit não deixa o rascunho sujo', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ name: 'Saved' }));
    let finish!: () => void;

    let saving!: Promise<void>;
    act(() => {
      saving = result.current.commit(() => new Promise<void>((resolve) => (finish = resolve)));
    });
    // An HP tap lands while the Save waits: it rebuilds the edits with the same content
    await act(() => result.current.saveFields({ hp: 7 }, async () => {}));
    await act(async () => {
      finish();
      await saving;
    });

    expect(result.current.isDirty).toBe(false);
  });

  it('não salva se o persist falhar', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ name: 'Unsaved' }));

    await act(async () => {
      await result.current.commit(() => Promise.reject(new Error('boom'))).catch(() => {});
    });

    expect(result.current.isDirty).toBe(true);
  });

  it('ignora edições antes de o servidor responder e permite descartar', () => {
    const { result, rerender } = renderDraft(undefined);

    act(() => result.current.update({ name: 'Too early' }));
    expect(result.current.draft).toBeNull();

    rerender({ server });
    act(() => result.current.update({ name: 'Edited' }));
    act(() => result.current.discard());

    expect(result.current.draft).toEqual(server);
  });

  it('saveFields salva só os campos dados, sobre o servidor, e mantém as outras edições', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ name: 'Pending', hp: 9 }));
    let saved: Hero | undefined;
    let fields: Partial<Hero> | undefined;

    await act(() =>
      result.current.saveFields({ hp: 4 }, async (whole, patch) => {
        saved = whole;
        fields = patch;
      }),
    );

    // The pending name is not saved; the saved hp no longer counts as an edit
    expect(saved).toEqual({ ...server, hp: 4 });
    expect(fields).toEqual({ hp: 4 });
    expect(result.current.isDirty).toBe(true);
    expect(result.current.draft).toMatchObject({ name: 'Pending', hp: 12 });
  });

  it('saveFields sem outras edições deixa o rascunho limpo', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ hp: 9 }));

    await act(() => result.current.saveFields({ hp: 4 }, async () => {}));

    expect(result.current.isDirty).toBe(false);
  });

  it('saveFields que falha não mexe nas edições', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ hp: 9 }));

    await act(async () => {
      await result.current
        .saveFields({ hp: 4 }, () => Promise.reject(new Error('boom')))
        .catch(() => {});
    });

    expect(result.current.draft?.hp).toBe(9);
  });

  it('saveFields com patch em função lê o servidor e mantém o resto da edição do mesmo campo', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update({ stats: { str: 18, dex: 10 } }));
    let fields: Partial<Hero> | undefined;
    let base: Hero | undefined;

    await act(() =>
      result.current.saveFields(
        (hero) => ({ stats: { ...hero.stats, dex: 14 } }),
        async (_whole, patch, from) => {
          fields = patch;
          base = from;
          // As the query cache does before the save resolves
          rerender({ server: { ...server, ...patch } });
        },
      ),
    );

    // Saved on top of the server copy: the pending STR does not go along
    expect(base).toEqual(server);
    expect(fields).toEqual({ stats: { str: 10, dex: 14 } });
    // ...and stays pending, with the saved DEX under it
    expect(result.current.isDirty).toBe(true);
    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 14 });
  });

  it.each([
    ['não devolve o campo', () => ({})],
    ['devolve o campo sem a parte editada', (hero: Hero) => ({ stats: { ...hero.stats } })],
  ])(
    'um patch que no rascunho %s mantém a edição e traz o que foi salvo',
    async (_case, onDraft) => {
      const { result, rerender } = renderDraft(server);
      act(() => result.current.update({ stats: { str: 18, dex: 10 } }));

      // As the Undo of a rest: it changes only what still holds the value it looks for
      await act(() =>
        result.current.saveFields(
          (hero): Partial<Hero> =>
            hero.stats.str === 10 ? { stats: { ...hero.stats, dex: 14 } } : onDraft(hero),
          async (_whole, patch) => rerender({ server: { ...server, ...patch } }),
        ),
      );

      expect(result.current.draft?.stats).toEqual({ str: 18, dex: 14 });
      expect(result.current.isDirty).toBe(true);
    },
  );

  it('um patch que calcula pelo valor editado não vira edição: vale o que foi salvo', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update({ stats: { str: 18, dex: 10 } }));

    // As a rest: the points come back up to the maximum, which has an unsaved edit
    await act(() =>
      result.current.saveFields(
        (hero) => ({ stats: { ...hero.stats, dex: hero.stats.str + 1 } }),
        async (_whole, patch) => rerender({ server: { ...server, ...patch } }),
      ),
    );

    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 11 });
  });

  it('com outra edição pendente no mesmo mapa, o segundo toque aparece antes de o servidor responder', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update({ stats: { str: 18, dex: 10 } }));
    const tap = (dex: number, persist: () => Promise<void>) =>
      result.current.saveFields((hero) => ({ stats: { ...hero.stats, dex } }), persist);

    // The cache takes a tap at once, before the request lands (see QuietSaver)
    await act(() =>
      tap(11, async () => rerender({ server: { ...server, stats: { str: 10, dex: 11 } } })),
    );
    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 11 });

    let land!: () => void;
    let second!: Promise<void>;
    act(() => {
      second = tap(12, () => new Promise((resolve) => (land = resolve)));
    });
    rerender({ server: { ...server, stats: { str: 10, dex: 12 } } });
    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 12 });

    await act(async () => {
      land();
      await second;
    });
    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 12 });
    expect(result.current.isDirty).toBe(true);
  });

  it('voltar ao valor salvo não deixa nada para salvar, e o refetch seguinte aparece', () => {
    const { result, rerender } = renderDraft(server);

    act(() => result.current.update({ hp: 3, name: 'Loki' }));
    act(() => result.current.update({ hp: 12 }));
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.update({ name: 'Thor' }));
    expect(result.current.isDirty).toBe(false);

    rerender({ server: { ...server, hp: 30 } });
    expect(result.current.draft?.hp).toBe(30);
    expect(result.current.isDirty).toBe(false);
  });

  it('voltar o campo de um mapa ao valor salvo também', () => {
    const { result } = renderDraft(server);

    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 10 } })));

    expect(result.current.isDirty).toBe(false);
  });

  it('voltar ao valor antigo durante o salvamento continua sendo uma edição', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update({ hp: 3 }));

    await act(() =>
      result.current.commit(async () => {
        act(() => result.current.update({ hp: 12 }));
      }),
    );
    rerender({ server: { ...server, hp: 3 } });

    expect(result.current.draft?.hp).toBe(12);
    expect(result.current.isDirty).toBe(true);
  });

  it('salvamento que falha não deixa o rascunho preso ao modo de envio', async () => {
    const { result } = renderDraft(server);
    act(() => result.current.update({ hp: 3 }));

    await act(() =>
      result.current.commit(() => Promise.reject(new Error('offline'))).catch(() => undefined),
    );
    act(() => result.current.update({ hp: 12 }));

    expect(result.current.isDirty).toBe(false);
  });

  it('update, commit e discard mantêm a identidade entre renders', () => {
    const { result } = renderDraft(server);
    const before = result.current;

    act(() => result.current.update({ hp: 1 }));

    expect(result.current.update).toBe(before.update);
    expect(result.current.commit).toBe(before.commit);
    expect(result.current.discard).toBe(before.discard);
  });

  it('um refetch depois de editar um mapa traz o que o outro aparelho mudou nele', () => {
    const { result, rerender } = renderDraft(server);

    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 10, dex: 16 } } });

    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 16 });
  });

  it('o commit depois do refetch não manda de volta o valor antigo do outro aparelho', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 10, dex: 16 } } });
    let sent: Partial<Hero> | undefined;

    await act(() =>
      result.current.commit(async (_draft, edits) => {
        sent = edits;
      }),
    );

    expect(sent).toEqual({ stats: { str: 18, dex: 16 } });
  });

  it('depois do refetch, o commit limpa o rascunho e guarda só o digitado durante o envio', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 10, dex: 16 } } });

    await act(() => result.current.commit(async () => {}));
    rerender({ server: { ...server, stats: { str: 18, dex: 16 } } });

    expect(result.current.isDirty).toBe(false);
    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 16 });
  });

  it('depois do refetch, um toque salvo na hora não leva de volta o resto do mapa', async () => {
    const { result, rerender } = renderDraft(server);
    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 10, dex: 16 } } });

    await act(() =>
      result.current.saveFields(
        (d) => ({ stats: { ...d.stats, dex: 15 } }),
        async () => {},
      ),
    );
    rerender({ server: { ...server, stats: { str: 10, dex: 15 } } });

    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 15 });
  });

  it('na mesma chave mudada nos dois lados, vale a edição pendente', () => {
    const { result, rerender } = renderDraft(server);

    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 8, dex: 10 } } });

    expect(result.current.draft?.stats).toEqual({ str: 18, dex: 10 });
  });

  it('continua certo com outra edição e outro refetch depois do primeiro', () => {
    const { result, rerender } = renderDraft(server);

    act(() => result.current.update((d) => ({ stats: { ...d.stats, str: 18 } })));
    rerender({ server: { ...server, stats: { str: 10, dex: 16 } } });
    act(() => result.current.update({ hp: 5 }));
    rerender({ server: { ...server, stats: { str: 10, dex: 17 } } });

    expect(result.current.draft).toMatchObject({ stats: { str: 18, dex: 17 }, hp: 5 });
  });
});

describe('mergeEdit', () => {
  it('junta os campos de uma mesma entrada (máximo editado aqui, gasto lá)', () => {
    expect(
      mergeEdit(
        { 1: { max: 4, used: 0 } },
        { 1: { max: 3, used: 0 } },
        { 1: { max: 4, used: 2 }, 2: { max: 2, used: 0 } },
      ),
    ).toEqual({ 1: { max: 3, used: 2 }, 2: { max: 2, used: 0 } });
  });

  it('a chave tirada na edição continua fora, e a tirada no servidor sai', () => {
    expect(mergeEdit({ STR: true, DEX: true }, { DEX: true }, { STR: true })).toEqual({});
  });

  it('a chave criada na edição fica', () => {
    expect(mergeEdit(undefined, { STR: true }, { DEX: true })).toEqual({ STR: true, DEX: true });
  });

  it('listas e valores simples não se juntam: vale a edição', () => {
    expect(mergeEdit(['a'], ['a', 'b'], ['c'])).toEqual(['a', 'b']);
    expect(mergeEdit(1, 2, 3)).toBe(2);
  });

  it('dentro de uma entrada, um objeto não se mistura', () => {
    expect(
      mergeEdit(
        { a: { custom: { name: 'x', max: 1 } } },
        { a: { custom: { name: 'y', max: 1 } } },
        { a: { custom: { name: 'x', max: 9 } } },
      ),
    ).toEqual({ a: { custom: { name: 'y', max: 1 } } });
  });
});
