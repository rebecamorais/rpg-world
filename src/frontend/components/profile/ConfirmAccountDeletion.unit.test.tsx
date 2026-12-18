import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { ConfirmAccountDeletion } from './ConfirmAccountDeletion';

const assign = vi.fn();
vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { post: vi.fn() },
}));

const api = vi.mocked(rpgWorldApi);
const t = messages.accountDeletion.confirm;

describe('ConfirmAccountDeletion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('location', { ...window.location, assign });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('mostra o username e o botão', () => {
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    expect(screen.getByRole('heading', { name: t.title })).toBeInTheDocument();
    expect(screen.getByText('thorin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.button })).toBeInTheDocument();
  });

  it('sem username escolhido, mostra o texto sem nome', () => {
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: null }} token="tok" signedIn />,
    );

    expect(screen.getByText(t.descriptionNoName)).toBeInTheDocument();
  });

  it('tem uma saída que não é o botão de excluir', () => {
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    expect(screen.getByRole('link', { name: t.keepAccount })).toHaveAttribute(
      'href',
      '/settings/profile',
    );
  });

  it('sem sessão, o link inválido diz que é preciso entrar para pedir outro', () => {
    renderWithProviders(<ConfirmAccountDeletion account={null} token="tok" signedIn={false} />);

    expect(screen.getByText(t.signInForNewLink)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.signIn })).toHaveAttribute(
      'href',
      '/login?next=%2Fsettings%2Fprofile',
    );
  });

  it('link inválido ou vencido (null) mostra o aviso e o caminho para pedir outro', () => {
    renderWithProviders(<ConfirmAccountDeletion account={null} token="tok" signedIn />);

    expect(screen.getByRole('heading', { name: t.invalidTitle })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.button })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.backToSettings })).toHaveAttribute(
      'href',
      '/settings/profile',
    );
  });

  it('o clique chama a rota e carrega a página inicial por inteiro com o aviso accountDeleted', async () => {
    api.post.mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    await user.click(screen.getByRole('button', { name: t.button }));

    expect(api.post).toHaveBeenCalledWith('/api/account/delete', { token: 'tok' });
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('/?accountDeleted=1'));
  });

  it('a conta excluída não deixa rolagens neste navegador, como ao sair', async () => {
    localStorage.setItem('rpgworld:rolls:u1', '[]');
    localStorage.setItem('rpgworld:roll-target:u1:c1', 'p1');
    localStorage.setItem('rpgworld:roll-hidden:u1', 'true');
    sessionStorage.setItem('rpgworld:roll-pending:u1:c1', '{}');
    localStorage.setItem('other', 'kept');
    api.post.mockResolvedValue({});
    const user = userEvent.setup();
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    await user.click(screen.getByRole('button', { name: t.button }));

    await vi.waitFor(() => expect(assign).toHaveBeenCalled());
    expect(localStorage.getItem('rpgworld:rolls:u1')).toBeNull();
    expect(localStorage.getItem('rpgworld:roll-target:u1:c1')).toBeNull();
    expect(localStorage.getItem('rpgworld:roll-hidden:u1')).toBeNull();
    expect(sessionStorage.getItem('rpgworld:roll-pending:u1:c1')).toBeNull();
    expect(localStorage.getItem('other')).toBe('kept');
    localStorage.clear();
  });

  it('se a exclusão falha, as rolagens ficam', async () => {
    localStorage.setItem('rpgworld:rolls:u1', '[]');
    api.post.mockRejectedValue(new APIError('account_deletion_error_link_invalid', 400));
    const user = userEvent.setup();
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    await user.click(screen.getByRole('button', { name: t.button }));

    await screen.findByRole('alert');
    expect(localStorage.getItem('rpgworld:rolls:u1')).toBe('[]');
    localStorage.clear();
  });

  it('link que valeu até abrir a página mas não vale mais: mostra o erro e não sai da página', async () => {
    api.post.mockRejectedValue(new APIError('account_deletion_error_link_invalid', 400));
    const user = userEvent.setup();
    renderWithProviders(
      <ConfirmAccountDeletion account={{ username: 'thorin' }} token="tok" signedIn />,
    );

    await user.click(screen.getByRole('button', { name: t.button }));

    expect(
      await screen.findByText(messages.common.errors.account_deletion_error_link_invalid),
    ).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });
});
