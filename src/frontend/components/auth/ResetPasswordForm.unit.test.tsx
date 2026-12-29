import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ResetPasswordForm from './ResetPasswordForm';

const resetPassword = vi.fn();
const replace = vi.fn();

vi.mock('@frontend/hooks/useAuth', () => ({ useAuth: () => ({ resetPassword }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const t = messages.resetPassword;

/** The shape the API client throws for an error answer: the code is the message. */
function apiError(code: string, status: number) {
  return Object.assign(new Error(code), { status, code });
}

async function submit(password = 'new-password', confirm = password) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(t.newPasswordLabel), password);
  await user.type(screen.getByLabelText(t.confirmPasswordLabel), confirm);
  await user.click(screen.getByRole('button', { name: t.submit }));
}

describe('ResetPasswordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/reset-password');
    resetPassword.mockResolvedValue(undefined);
  });

  // As on sign-up: the rule up front, not only as an error after sending
  it('mostra a regra da senha como ajuda do campo, com os campos no estilo padrão', async () => {
    renderWithProviders(<ResetPasswordForm />);

    const password = await screen.findByLabelText(t.newPasswordLabel);
    expect(password).toHaveAccessibleDescription(t.passwordHint.replace('{min}', '8'));
    expect(password).not.toHaveClass('bg-muted/50');
    expect(screen.getByLabelText(t.confirmPasswordLabel)).not.toHaveClass('bg-muted/50');
  });

  it('diz de qual conta é a senha', () => {
    renderWithProviders(<ResetPasswordForm email="c***@email.com" />);

    expect(
      screen.getByText(t.subtitleForEmail.replace('{email}', 'c***@email.com')),
    ).toBeInTheDocument();
  });

  it('atualiza a senha e abre o app com o aviso "Senha alterada"', async () => {
    renderWithProviders(<ResetPasswordForm />);

    await submit();

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/characters'));
    expect(resetPassword).toHaveBeenCalledWith('new-password');
    expect(toast.success).toHaveBeenCalledWith(t.changed);
    // No card telling someone already signed in to "log in"
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('explica o erro quando as senhas não conferem, sem enviar', async () => {
    renderWithProviders(<ResetPasswordForm />);

    await submit('new-password', 'different');

    expect(await screen.findByText(messages.common.passwordsDoNotMatch)).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('explica o tamanho mínimo da senha, sem enviar', async () => {
    renderWithProviders(<ResetPasswordForm />);

    await submit('short');

    expect(await screen.findByText('Password must be at least 8 characters.')).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('avisa quando o link terminou enquanto o form estava aberto', async () => {
    resetPassword.mockRejectedValue(apiError('auth_error_link_expired', 400));
    renderWithProviders(<ResetPasswordForm />);

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.auth_error_link_expired,
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ['fraca (Supabase)', 'auth_error_update_password_weak'],
    ['que já vazou', 'auth_error_password_leaked'],
  ] as const)('mostra no campo o erro de senha %s', async (_name, code) => {
    resetPassword.mockRejectedValue(apiError(code, 400));
    renderWithProviders(<ResetPasswordForm />);

    await submit();

    // Shown under the new password field, which gets focus
    const field = screen.getByLabelText(t.newPasswordLabel);
    expect(await screen.findByText(messages.common.errors[code])).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(replace).not.toHaveBeenCalled();
  });

  it('sem conexão, diz que é a conexão, não "erro desconhecido"', async () => {
    // What fetch rejects with when the request never reaches the server
    resetPassword.mockRejectedValue(new TypeError('Failed to fetch'));
    renderWithProviders(<ResetPasswordForm />);

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.common_error_network,
    );
    expect(replace).not.toHaveBeenCalled();
  });
});
