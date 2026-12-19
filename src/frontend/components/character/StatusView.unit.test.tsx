import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { messages } from '@tests/helpers/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SaveCharacterButton } from '@frontend/components/character/sheet/SaveControls';
import { useCharacterActions } from '@frontend/context/CharacterContext';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';

import StatusView from './StatusView';

const params = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/navigation', () => ({
  useParams: () => params.value,
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
}));

// jsdom has no canvas: the crop itself is covered in crop-image.unit.test.ts
vi.mock('@frontend/lib/crop-image', () => ({
  cropImage: vi.fn(async () => new File(['small'], 'image.webp', { type: 'image/webp' })),
}));

vi.mock('@frontend/hooks/useClassResources', async () => ({
  ...(await import('@tests/helpers/class-hooks')).classHooks(() => ({
    content: null,
    isLoading: false,
  })),
}));

// The AC reads what is equipped; the image tests stub fetch
vi.mock('@frontend/hooks/useInventory', () => ({
  useInventory: () => ({ inventory: { containers: [], items: [] }, failed: false }),
}));
// The proficiencies card names weapons and tools from the items; the image tests stub fetch
vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({ list: [], byKey: new Map(), isLoading: false }),
}));

const character = { ...createDnD5eCharacter('owner', 'Thor'), id: 'c1' };
const SAVED_AVATAR = 'https://img.test/avatars/u/a.webp';
const NEW_AVATAR = 'https://img.test/avatars/u/b.webp';
const tImage = messages.avatarUpload;

function renderStatus(sheet = character) {
  return renderWithCharacter(
    <>
      <SaveCharacterButton />
      <StatusView />
    </>,
    sheet,
  );
}

const isBefore = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('StatusView', () => {
  it('sem imagem, o avatar não abre o ver ampliado', () => {
    params.value = { id: 'c1' };
    renderStatus();

    expect(screen.queryByRole('button', { name: tImage.view })).not.toBeInTheDocument();
  });

  it('na ficha do dono os campos são editáveis e há botão salvar', () => {
    params.value = { id: 'c1' };
    renderStatus();

    expect(screen.getByLabelText('AC')).toBeEnabled();
    expect(screen.getByRole('button', { name: messages.common.saveChanges })).toBeInTheDocument();
  });

  it('em modo só leitura não tem campo editável habilitado nem botão salvar', () => {
    params.value = { partyId: 'p1', id: 'c1' };
    renderStatus();

    const fields = [...screen.queryAllByRole('textbox'), ...screen.queryAllByRole('spinbutton')];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: messages.common.saveChanges }),
    ).not.toBeInTheDocument();
  });

  it('fechar a identidade com um campo inválido não prende o salvar da ficha', async () => {
    params.value = { id: 'c1' };
    renderStatus({ ...character, class: 'wizard', level: 4 });
    await userEvent.click(
      screen.getByRole('button', { name: messages.characterHeader.editIdentity }),
    );
    await userEvent.clear(screen.getByLabelText(messages.characterHeader.xp));
    await userEvent.click(
      screen.getByRole('button', { name: messages.characterHeader.closeIdentity }),
    );

    await userEvent.clear(screen.getByLabelText('AC'));
    await userEvent.type(screen.getByLabelText('AC'), '17');

    for (const save of screen.getAllByRole('button', { name: /^Save/ })) expect(save).toBeEnabled();
  });

  it('configurar a magia pela primeira vez devolve o foco à engrenagem do card', async () => {
    params.value = { id: 'c1' };
    renderStatus();
    await userEvent.click(screen.getByRole('button', { name: messages.magicSystem.setUp }));
    await userEvent.click(screen.getByRole('tab', { name: 'Spell points' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Configure magic system' })).toHaveFocus(),
    );
  });

  describe('testes contra a morte', () => {
    it('com 0 PV vêm antes de tudo, já abertos', () => {
      params.value = { id: 'c1' };
      renderStatus({ ...character, hpCurrent: 0 });

      const mark = screen.getByRole('button', { name: 'Death save success 1' });
      expect(isBefore(mark, document.getElementById('char-identity')!)).toBe(true);
      expect(isBefore(mark, document.getElementById('sheet-hp')!)).toBe(true);
    });

    it('com PV ficam recolhidos e continuam acessíveis', () => {
      params.value = { id: 'c1' };
      renderStatus({ ...character, hpCurrent: 5 });

      expect(
        screen.queryByRole('button', { name: 'Death save success 1' }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show death saves' })).toBeInTheDocument();
    });
  });

  describe('a ordem na página é a ordem na tela, para o teclado e o leitor de tela', () => {
    const CASTER = {
      ...character,
      hpCurrent: 5,
      class: 'Monk',
      spellcastingSystem: 'slots' as const,
      spellSlots: { '1': { max: 4, used: 1 } },
    };
    const MARKS: Record<string, () => Element> = {
      numbers: () => screen.getByTestId('combat-stats'),
      hp: () => document.getElementById('sheet-hp')!,
      magic: () => document.getElementById('sheet-spell-slots')!,
      resources: () => screen.getByText(messages.classResources.newTitle),
      deathSaves: () => screen.getByText(messages.savingThrows.deathSaves),
      saves: () => screen.getByTestId('save-STR'),
      skills: () => screen.getByTestId('skill-STEALTH'),
    };
    const pageOrder = () =>
      Object.entries(MARKS)
        .map(([name, find]) => ({ name, element: find() }))
        .sort((a, b) =>
          a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
        )
        .map(({ name }) => name);
    const screenWidth = (desktop: boolean) =>
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (media) =>
          ({
            matches: desktop,
            media,
            addEventListener: () => {},
            removeEventListener: () => {},
          }) as unknown as MediaQueryList,
      );
    afterEach(() => vi.restoreAllMocks());

    it('no celular e no tablet: recursos, magia, PV e números, depois o resto', () => {
      params.value = { id: 'c1' };
      screenWidth(false);
      renderStatus(CASTER);

      expect(pageOrder()).toEqual([
        'resources',
        'magic',
        'hp',
        'numbers',
        'deathSaves',
        'saves',
        'skills',
      ]);
    });

    it('no desktop: a coluna lateral, depois números, PV, magia e recursos', () => {
      params.value = { id: 'c1' };
      screenWidth(true);
      renderStatus(CASTER);

      expect(pageOrder()).toEqual([
        'deathSaves',
        'saves',
        'numbers',
        'hp',
        'magic',
        'resources',
        'skills',
      ]);
    });

    it('curar de 0 PV numa coluna só: o card fica aberto no lugar até a pessoa recolher', async () => {
      params.value = { id: 'c1' };
      screenWidth(false);
      // The harness saves nothing by itself: the heal goes to its draft
      function Heal() {
        const { update } = useCharacterActions();
        return <button onClick={() => update({ hpCurrent: 1 })}>heal</button>;
      }
      renderWithCharacter(
        <>
          <Heal />
          <StatusView />
        </>,
        { ...character, hpCurrent: 0, hpMax: 10 },
      );
      const mark = screen.getByRole('button', { name: 'Death save success 1' });

      await userEvent.click(screen.getByRole('button', { name: 'heal' }));

      const hide = await screen.findByRole('button', { name: 'Hide death saves' });
      expect(mark).toBeVisible();
      expect(isBefore(mark, document.getElementById('char-identity')!)).toBe(true);

      await userEvent.click(hide);
      expect(mark).not.toBeVisible();
      expect(screen.getByRole('button', { name: 'Show death saves' })).toHaveFocus();
    });

    it('no desktop os testes contra a morte com 0 PV abrem a coluna lateral', () => {
      params.value = { id: 'c1' };
      screenWidth(true);
      renderStatus({ ...character, hpCurrent: 0 });

      expect(
        screen.getByRole('button', { name: 'Death save success 1' }).closest('[data-group]'),
      ).toHaveAttribute('data-group', 'side');
    });
  });

  describe('magia que não se aplica', () => {
    it('sem nada salvo, não há pontos de magia zerados, só o caminho para configurar', () => {
      params.value = { id: 'c1' };
      renderStatus();

      expect(screen.queryByLabelText('Spell points')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: messages.magicSystem.setUp })).toBeInTheDocument();
    });

    it('na ficha só de leitura não aparece nada', () => {
      params.value = { partyId: 'p1', id: 'c1' };
      renderStatus();

      expect(document.getElementById('sheet-spell-slots')).toBeNull();
    });

    it('espaços salvos sem o sistema escolhido aparecem', () => {
      params.value = { id: 'c1' };
      renderStatus({ ...character, spellSlots: { '1': { max: 2, used: 1 } } });

      expect(screen.getByRole('button', { name: 'Level 1 slot 1, available' })).toBeInTheDocument();
    });
  });

  describe('ajustar a imagem', () => {
    const withAvatar = { ...character, avatarUrl: SAVED_AVATAR };

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:source');
      URL.revokeObjectURL = vi.fn();
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: string) =>
          input.startsWith('/api/images/')
            ? new Response(new Blob(['img']), { headers: { 'Content-Type': 'image/webp' } })
            : new Response(JSON.stringify({ url: NEW_AVATAR })),
        ),
      );
    });

    afterEach(() => vi.unstubAllGlobals());

    it('o dono ajusta pelo cabeçalho: a imagem grava na hora, e o nome editado fica no rascunho', async () => {
      params.value = { id: 'c1' };
      const { draft, save, saveNow, sentNow } = renderStatus(withAvatar);
      await userEvent.type(screen.getByLabelText(messages.characterHeader.name), ' II');

      await userEvent.click(screen.getByRole('button', { name: tImage.view }));
      await userEvent.click(screen.getByRole('button', { name: tImage.adjust }));
      await userEvent.click(await screen.findByRole('button', { name: tImage.save }));

      await waitFor(() => expect(saveNow).toHaveBeenCalled());
      expect(sentNow()).toEqual({ avatarUrl: NEW_AVATAR });
      expect(draft().name).toBe('Thor II');
      expect(save).not.toHaveBeenCalled();
    });

    it('mostra que está atualizando enquanto envia a imagem ajustada', async () => {
      params.value = { id: 'c1' };
      let finishUpload = () => {};
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: string) => {
          if (input.startsWith('/api/images/')) {
            return new Response(new Blob(['img']), { headers: { 'Content-Type': 'image/webp' } });
          }
          await new Promise<void>((resolve) => (finishUpload = resolve));
          return new Response(JSON.stringify({ url: NEW_AVATAR }));
        }),
      );
      const { saveNow } = renderStatus(withAvatar);

      await userEvent.click(screen.getByRole('button', { name: tImage.view }));
      await userEvent.click(screen.getByRole('button', { name: tImage.adjust }));
      await userEvent.click(await screen.findByRole('button', { name: tImage.save }));

      expect(await screen.findByText(tImage.adjusting)).toBeInTheDocument();

      finishUpload();
      await waitFor(() => expect(saveNow).toHaveBeenCalled());
      expect(screen.queryByText(tImage.adjusting)).not.toBeInTheDocument();
    });

    it('cancelar o recorte devolve o foco ao botão de ver imagem', async () => {
      params.value = { id: 'c1' };
      renderStatus(withAvatar);
      const view = screen.getByRole('button', { name: tImage.view });

      await userEvent.click(view);
      await userEvent.click(screen.getByRole('button', { name: tImage.adjust }));
      await userEvent.click(await screen.findByRole('button', { name: messages.common.cancel }));

      await waitFor(() => expect(view).toHaveFocus());
    });

    it('o mestre vê a imagem, mas não pode ajustar', async () => {
      params.value = { partyId: 'p1', id: 'c1' };
      renderStatus(withAvatar);

      await userEvent.click(screen.getByRole('button', { name: tImage.view }));

      expect(screen.getByRole('button', { name: tImage.zoomIn })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: tImage.adjust })).not.toBeInTheDocument();
    });
  });
});

describe('StatusView no celular', () => {
  it('a identidade vira uma linha e os campos abrem por um botão', async () => {
    params.value = { id: 'c1' };
    renderStatus({ ...character, class: 'wizard', level: 4 });
    const toggle = screen.getByRole('button', { name: messages.characterHeader.editIdentity });

    expect(screen.getByText('Wizard 4')).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById('char-identity')).not.toBeVisible();

    await userEvent.click(toggle);

    expect(
      screen.getByRole('button', { name: messages.characterHeader.closeIdentity }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('char-identity')).toBeVisible();
  });
});

describe('StatusView e os recursos de classe', () => {
  const group = (text: string) => screen.getByText(text).closest('[data-group]');

  it('as mortes ficam na coluna lateral e o cartão da edição com o que muda em jogo', () => {
    params.value = { id: 'c1' };
    renderStatus({ ...character, class: 'Monk' });

    expect(group(messages.classResources.newTitle)).toHaveAttribute('data-group', 'play');
    expect(group(messages.savingThrows.deathSaves)).toHaveAttribute('data-group', 'side');
  });

  it('com edição e sem caixas, as mortes continuam na coluna lateral', () => {
    params.value = { id: 'c1' };
    renderStatus({ ...character, edition: '2014', class: 'Artífice' });

    expect(screen.queryByText(messages.classResources.newTitle)).not.toBeInTheDocument();
    expect(group(messages.savingThrows.deathSaves)).toHaveAttribute('data-group', 'side');
  });
});
