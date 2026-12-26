import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { messages } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import CombatStatsSection from '../stats/CombatStatsSection';
import { LoreTab } from './LoreTab';
import { SaveBarSlotProvider } from './SaveControls';

vi.mock('next/navigation', () => ({
  useParams: () => ({}),
  usePathname: () => '/system/dnd5e/character/c1/lore',
  useRouter: () => ({ push: vi.fn() }),
}));

const updateLore = vi.hoisted(() => vi.fn(async () => {}));
const refetch = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => ({
  value: {} as {
    lore?: { age: string };
    error: Error | null;
    isFetching: boolean;
    isPaused?: boolean;
  },
}));
vi.mock('@frontend/hooks/useCharacterLore', () => ({
  useCharacterLore: () => ({ ...query.value, refetch, updateLore, isSaving: false }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const character = {
  ...createDnD5eCharacter('owner', 'Bilbo', { ac: 14 }),
  id: 'c1',
} as DnD5eCharacter;

const t = messages.common;

/** The Lore tab on the sheet, with a card from the Status tab to leave the character draft edited. */
function renderLore() {
  return renderWithCharacter(
    <SaveBarSlotProvider>
      <LoreTab />
      <CombatStatsSection />
    </SaveBarSlotProvider>,
    character,
  );
}

async function editLore() {
  const age = screen.getByLabelText(messages.characters.loreFields.age);
  await userEvent.clear(age);
  await userEvent.type(age, '31');
}

async function editSheet() {
  await userEvent.clear(screen.getByLabelText('AC'));
  await userEvent.type(screen.getByLabelText('AC'), '15');
}

describe('LoreTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.value = { lore: { age: '30' }, error: null, isFetching: false };
  });

  it('as proficiências vêm antes da narrativa', () => {
    renderLore();
    const section = screen.getByRole('heading', { name: messages.proficiencies.title });
    const age = screen.getByLabelText(messages.characters.loreFields.age);
    expect(section.compareDocumentPosition(age)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('a narrativa que não carrega diz isso e deixa tentar; as proficiências seguem editáveis', async () => {
    query.value = { error: new Error('down'), isFetching: false };
    renderLore();

    expect(screen.getByRole('alert')).toHaveTextContent(messages.characters.loreLoadError);
    expect(screen.queryByLabelText(messages.characters.loreFields.age)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.proficiencies.editTitle })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: messages.characters.loreRetry }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('sem conexão, a primeira visita diz que não carregou, em vez de carregar sem fim', () => {
    query.value = { error: null, isFetching: false, isPaused: true };
    renderLore();
    expect(screen.getByRole('alert')).toHaveTextContent(messages.characters.loreLoadError);
    expect(screen.getByRole('alert')).toHaveTextContent(t.errors.common_error_offline);
  });

  it('sem conexão com a narrativa já lida, ela fica', () => {
    query.value = { lore: { age: '30' }, error: null, isFetching: false, isPaused: true };
    renderLore();
    expect(screen.getByLabelText(messages.characters.loreFields.age)).toHaveValue('30');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('depois de "Tentar de novo"', () => {
    const FAILED = { error: new Error('down'), isFetching: false };
    /** The query's next state, with a render to show it. */
    const become = (update: (patch: object) => void, value: typeof query.value) => {
      query.value = value;
      act(() => update({ name: `Bilbo ${Math.random()}` }));
    };
    const retryButton = () => screen.getByRole('alert').querySelector('button')!;
    const age = () => screen.getByLabelText(messages.characters.loreFields.age);

    it('o botão fica enquanto carrega, sem pedir duas vezes, e a narrativa recebe o foco', async () => {
      query.value = FAILED;
      const { update } = renderLore();
      await userEvent.click(retryButton());
      // A retry clears the query's error while it runs
      become(update, { error: null, isFetching: true });
      expect(retryButton()).toHaveFocus();
      await userEvent.click(retryButton());
      expect(refetch).toHaveBeenCalledOnce();

      become(update, { lore: { age: '30' }, error: null, isFetching: false });
      expect(document.body).not.toHaveFocus();
      expect(document.activeElement).toContainElement(age());
    });

    it('se falhou de novo, a narrativa que chega depois sozinha não mexe no foco', async () => {
      query.value = FAILED;
      const { update } = renderLore();
      await userEvent.click(retryButton());
      become(update, { error: null, isFetching: true });
      become(update, FAILED);
      act(() => retryButton().blur());
      become(update, { lore: { age: '30' }, error: null, isFetching: false });
      expect(age()).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    });
  });

  it('se só atualizar a narrativa falha, a que já estava aberta fica', () => {
    query.value = { lore: { age: '30' }, error: new Error('down'), isFetching: false };
    renderLore();
    expect(screen.getByLabelText(messages.characters.loreFields.age)).toHaveValue('30');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('salvar a lore diz "História salva.", não "Personagem salvo"', async () => {
    renderLore();
    await editLore();

    await userEvent.click(screen.getByRole('button', { name: t.save }));

    expect(updateLore).toHaveBeenCalledWith(expect.objectContaining({ age: '31' }));
    expect(toast.success).toHaveBeenCalledWith(messages.characters.loreSaved);
    expect(toast.success).not.toHaveBeenCalledWith(messages.characters.saveSuccess);
  });

  it('salva só os campos editados: os outros podem ter mudado em outro aparelho', async () => {
    query.value = {
      lore: { age: '30', height: '1,10 m' } as { age: string },
      error: null,
      isFetching: false,
    };
    renderLore();
    await editLore();

    await userEvent.click(screen.getByRole('button', { name: t.save }));

    expect(updateLore).toHaveBeenCalledWith({ age: '31' });
  });

  it('escrever e apagar num campo vazio não é uma edição; apagar um texto é', async () => {
    query.value = {
      lore: { age: '30', height: null } as unknown as { age: string },
      error: null,
      isFetching: false,
    };
    renderLore();
    const fields = messages.characters.loreFields;
    // Absent from the server's answer, and null in it
    for (const name of [fields.weight, fields.height]) {
      const field = screen.getByLabelText(name);
      await userEvent.type(field, 'x');
      await userEvent.clear(field);
    }
    expect(screen.queryByRole('button', { name: t.save })).not.toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText(fields.age));
    await userEvent.click(screen.getByRole('button', { name: t.save }));

    expect(updateLore).toHaveBeenCalledWith({ age: '' });
  });

  it('com a lore e a ficha editadas, uma barra só salva as duas ("Salvar tudo")', async () => {
    const { save } = renderLore();
    await editSheet();
    await editLore();

    expect(screen.getByText(t.unsavedLoreAndSheet)).toBeInTheDocument();
    expect(screen.queryByText(t.unsavedSheet)).not.toBeInTheDocument();
    expect(screen.queryByText(t.unsavedLore)).not.toBeInTheDocument();
    // The header's button and the bar's
    const saveAll = screen.getAllByRole('button', { name: t.saveAll });
    expect(saveAll).toHaveLength(2);

    await userEvent.click(saveAll[1]);

    expect(save).toHaveBeenCalledOnce();
    expect(updateLore).toHaveBeenCalledOnce();
  });

  it('só a ficha editada: a barra da Lore salva a ficha', async () => {
    const { save } = renderLore();
    await editSheet();

    expect(screen.getByText(t.unsavedSheet)).toBeInTheDocument();
    expect(screen.getAllByText(t.unsavedSheet)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: t.save }));

    expect(save).toHaveBeenCalledOnce();
    expect(updateLore).not.toHaveBeenCalled();
  });

  it('um campo inválido na ficha não segura a lore: ela salva sozinha', async () => {
    const { save } = renderLore();
    await userEvent.clear(screen.getByLabelText('AC'));
    await userEvent.type(screen.getByLabelText('AC'), '5000');
    await editLore();

    await userEvent.click(screen.getAllByRole('button', { name: t.save }).at(-1)!);

    expect(updateLore).toHaveBeenCalledWith(expect.objectContaining({ age: '31' }));
    expect(save).not.toHaveBeenCalled();
  });
});
