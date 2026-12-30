import { useLayoutEffect } from 'react';

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { SeededQuery } from '@frontend/components/providers/SeededQuery';
import { FileUploaderProvider } from '@frontend/context/FileUploaderContext';
import { PROFILE_QUERY_KEY } from '@frontend/lib/query-keys';

import ProfileForm from './ProfileForm';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn(), patch: vi.fn() },
}));

const api = vi.mocked(rpgWorldApi);
const t = messages.profileForm;

const PROFILE = { id: 'u1', username: 'thorin', fullName: 'Thorin' };

async function renderForm() {
  renderWithProviders(
    <FileUploaderProvider>
      <ProfileForm />
    </FileUploaderProvider>,
  );
  const username = await screen.findByLabelText(t.usernameLabel);
  await waitFor(() => expect(username).toHaveValue('thorin'));
  return { username, fullName: screen.getByLabelText(t.fullNameLabel, { exact: true }) };
}

describe('ProfileForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue(PROFILE);
    api.patch.mockResolvedValue(undefined);
  });

  it('carrega o perfil nos campos', async () => {
    const { fullName } = await renderForm();

    expect(fullName).toHaveValue('Thorin');
  });

  it('já nasce com o perfil que o layout entregou: vazio, o que se digita se juntaria a ele', () => {
    const first: Record<string, string> = {};
    // Runs with the fields on the page and before any effect of the form fills them
    function Reader() {
      useLayoutEffect(() => {
        first.username = screen.getByLabelText<HTMLInputElement>(t.usernameLabel).value;
        first.fullName = screen.getByLabelText<HTMLInputElement>(t.fullNameLabel).value;
      }, []);
      return null;
    }
    renderWithProviders(
      <SeededQuery queryKey={PROFILE_QUERY_KEY} data={PROFILE}>
        <FileUploaderProvider>
          <ProfileForm />
          <Reader />
        </FileUploaderProvider>
      </SeededQuery>,
    );

    expect(first).toEqual({ username: 'thorin', fullName: 'Thorin' });
  });

  it('salva nome e username', async () => {
    const user = userEvent.setup();
    const { username, fullName } = await renderForm();

    await user.clear(username);
    await user.type(username, 'dark_elf');
    await user.clear(fullName);
    await user.type(fullName, 'Drizzt');
    await user.click(screen.getByRole('button', { name: t.save }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/api/profile', {
        username: 'dark_elf',
        fullName: 'Drizzt',
      }),
    );
    expect(toast.success).toHaveBeenCalledWith(t.saveSuccess);
  });

  it('o que se digita enquanto o perfil salva fica no campo, ainda por salvar', async () => {
    const user = userEvent.setup();
    const { fullName } = await renderForm();
    let answer = () => {};
    api.patch.mockReturnValueOnce(new Promise<void>((resolve) => (answer = resolve)));

    await user.type(fullName, ' A');
    await user.click(screen.getByRole('button', { name: t.save }));
    await user.type(fullName, 'BC');
    answer();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(t.saveSuccess));

    expect(fullName).toHaveValue('Thorin ABC');
    // Still an edit: leaving asks, and the next save sends it
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);
    await user.click(screen.getByRole('button', { name: t.save }));
    await waitFor(() =>
      expect(api.patch).toHaveBeenLastCalledWith('/api/profile', {
        username: 'thorin',
        fullName: 'Thorin ABC',
      }),
    );
  });

  it('o nome salvo não traz de volta a foto antiga enquanto a nova ainda salva', async () => {
    const withAvatar = { ...PROFILE, avatarUrl: 'https://img.test/avatars/u1/a.webp' };
    api.get.mockResolvedValue(withAvatar);
    const user = userEvent.setup();
    const { fullName } = await renderForm();
    const removeLabel = messages.avatarUpload.remove;
    let saveName = () => {};
    api.patch
      .mockReturnValueOnce(new Promise<void>((resolve) => (saveName = resolve)))
      .mockReturnValueOnce(new Promise<void>(() => {}));

    await user.type(fullName, '!');
    await user.click(screen.getByRole('button', { name: t.save }));
    await user.click(screen.getByRole('button', { name: removeLabel }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: removeLabel }),
    );
    await waitFor(() =>
      expect(api.patch).toHaveBeenLastCalledWith('/api/profile', { avatarUrl: '' }),
    );
    // The name is saved and the profile read again, still with the picture being removed. The
    // username changed elsewhere, so the test sees when that answer reaches the form
    api.get.mockResolvedValue({ ...withAvatar, fullName: 'Thorin!', username: 'thorin2' });
    saveName();
    await waitFor(() => expect(screen.getByLabelText(t.usernameLabel)).toHaveValue('thorin2'));

    expect(screen.queryByRole('button', { name: removeLabel })).not.toBeInTheDocument();
  });

  it('apagar o nome manda o nome vazio, que apaga no servidor', async () => {
    const user = userEvent.setup();
    const { fullName } = await renderForm();

    await user.clear(fullName);
    await user.click(screen.getByRole('button', { name: t.save }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/api/profile', { username: 'thorin', fullName: '' }),
    );
  });

  it('a cor do tema saiu do perfil', async () => {
    await renderForm();

    expect(screen.queryByRole('button', { name: t.colors.default })).not.toBeInTheDocument();
  });

  it('sem conexão, diz que é a conexão e mantém o que foi digitado', async () => {
    api.patch.mockRejectedValue(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    const { fullName } = await renderForm();

    await user.clear(fullName);
    await user.type(fullName, 'Drizzt');
    await user.click(screen.getByRole('button', { name: t.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.common_error_network,
    );
    expect(fullName).toHaveValue('Drizzt');
  });

  it('com o nome alterado e não salvo, sair da página pede confirmação', async () => {
    const user = userEvent.setup();
    const { fullName } = await renderForm();
    const event = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e;
    };

    expect(event().defaultPrevented).toBe(false);
    await user.type(fullName, '!');
    expect(event().defaultPrevented).toBe(true);

    await user.click(screen.getByRole('button', { name: t.save }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    // Saved: nothing left to lose
    await waitFor(() => expect(event().defaultPrevented).toBe(false));
  });

  it('recusa username com caracteres inválidos sem chamar a API', async () => {
    const user = userEvent.setup();
    const { username } = await renderForm();

    await user.clear(username);
    await user.type(username, 'Dark Elf');
    await user.click(screen.getByRole('button', { name: t.save }));

    expect(await screen.findByText(t.validation.usernamePattern)).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('um username antigo fora do formato (playerChilli) continua salvando o perfil', async () => {
    api.get.mockResolvedValue({ ...PROFILE, username: 'playerChilli' });
    const user = userEvent.setup();
    renderWithProviders(
      <FileUploaderProvider>
        <ProfileForm />
      </FileUploaderProvider>,
    );
    const fullName = await screen.findByLabelText(t.fullNameLabel, { exact: true });
    await waitFor(() => expect(screen.getByLabelText(t.usernameLabel)).toHaveValue('playerChilli'));

    await user.clear(fullName);
    await user.type(fullName, 'Chilli');
    await user.click(screen.getByRole('button', { name: t.save }));

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/api/profile', {
        username: 'playerChilli',
        fullName: 'Chilli',
      }),
    );
    expect(screen.queryByText(t.validation.usernamePattern)).not.toBeInTheDocument();
  });

  it('mostra a mensagem traduzida quando o username já está em uso', async () => {
    api.patch.mockRejectedValue(new APIError('profile_error_username_taken', 400));
    const user = userEvent.setup();
    await renderForm();

    await user.click(screen.getByRole('button', { name: t.save }));

    // Under the username field, which gets the focus to be fixed
    expect(
      await screen.findByText(messages.common.errors.profile_error_username_taken),
    ).toBeInTheDocument();
    const username = screen.getByLabelText(t.usernameLabel);
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(username).toHaveFocus();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('outros erros ao salvar aparecem no formulário', async () => {
    api.patch.mockRejectedValue(new APIError('common_error_unexpected', 500));
    const user = userEvent.setup();
    await renderForm();

    await user.click(screen.getByRole('button', { name: t.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.common_error_unexpected,
    );
  });
});

describe('ProfileForm: o perfil não carrega', () => {
  beforeEach(() => vi.clearAllMocks());

  it('não mostra o formulário vazio, que salvando apagaria o nome', async () => {
    // A 401 is not retried by the hook, so the test doesn't wait for the backoff
    api.get.mockRejectedValue(new APIError('auth_error_user_not_found', 401));
    renderWithProviders(
      <FileUploaderProvider>
        <ProfileForm />
      </FileUploaderProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(t.loadError);
    expect(screen.queryByRole('button', { name: t.save })).not.toBeInTheDocument();

    api.get.mockResolvedValue(PROFILE);
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));

    expect(await screen.findByLabelText(t.usernameLabel)).toHaveValue('thorin');
  });
});
