import { useState } from 'react';

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FileUploaderProvider } from '@frontend/context/FileUploaderContext';

import ImageUpload from './ImageUpload';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
// jsdom has no canvas: the crop itself is covered in crop-image.unit.test.ts
vi.mock('@frontend/lib/crop-image', () => ({
  cropImage: vi.fn(async () => new File(['small'], 'image.webp', { type: 'image/webp' })),
  fullImage: vi.fn(async () => new File(['whole'], 'full.webp', { type: 'image/webp' })),
}));

const fetchMock = vi.fn();
const png = () => new File(['img'], 'avatar.png', { type: 'image/png' });

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function renderUpload(props: Partial<React.ComponentProps<typeof ImageUpload>> = {}) {
  const onUploadSuccess = vi.fn();
  const onUploadError = vi.fn();
  renderWithProviders(
    <FileUploaderProvider>
      <ImageUpload
        target="profile"
        onUploadSuccess={onUploadSuccess}
        onUploadError={onUploadError}
        {...props}
      />
    </FileUploaderProvider>,
  );
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  return { onUploadSuccess, onUploadError, input };
}

async function pickAndSave(input: HTMLInputElement, file: File) {
  await userEvent.upload(input, file);
  await userEvent.click(await screen.findByRole('button', { name: messages.avatarUpload.save }));
}

describe('ImageUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    fetchMock.mockImplementation(async () => json({ url: 'https://img.test/a.png' }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('ver imagem e ajustar reabre o recorte com a imagem atual', async () => {
    fetchMock.mockImplementation(
      async () => new Response(new Blob(['img']), { headers: { 'Content-Type': 'image/webp' } }),
    );
    renderUpload({ currentUrl: 'https://img.test/avatars/u/a.webp' });

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.view }));
    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.adjust }));

    expect(fetchMock).toHaveBeenCalledWith('/api/images/avatars/u/a.webp');
    expect(
      await screen.findByRole('button', { name: messages.avatarUpload.save }),
    ).toBeInTheDocument();
  });

  it('uma foto que o app não guardou (a do Google) só se vê: não há o que ajustar', async () => {
    renderUpload({ currentUrl: 'https://lh3.googleusercontent.com/a/photo=s96-c' });

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.view }));

    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: messages.avatarUpload.adjust }),
    ).not.toBeInTheDocument();
  });

  it('com keepFullImage o formulário leva o campo full', async () => {
    const { input } = renderUpload({
      target: 'character',
      targetId: 'c1',
      keepFullImage: true,
    });

    await pickAndSave(input, png());

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect((body.get('full') as File).name).toBe('full.webp');
  });

  it('sem keepFullImage o formulário não leva o campo full', async () => {
    const { input } = renderUpload();

    await pickAndSave(input, png());

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0][1].body as FormData).has('full')).toBe(false);
  });

  it('envia o arquivo para o endpoint do perfil e devolve a URL', async () => {
    const { input, onUploadSuccess } = renderUpload();

    await pickAndSave(input, png());

    await waitFor(() => expect(onUploadSuccess).toHaveBeenCalledWith('https://img.test/a.png'));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/profile/avatar');
    expect(((init.body as FormData).get('file') as File).type).toBe('image/webp');
  });

  it('não envia nada quando o recorte é cancelado', async () => {
    const { input } = renderUpload();

    await userEvent.upload(input, png());
    await userEvent.click(await screen.findByRole('button', { name: messages.common.cancel }));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('abre a imagem atual em tela cheia', async () => {
    renderUpload({ currentUrl: 'https://img.test/old.png' });

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.view }));

    expect(await screen.findByRole('dialog')).toContainElement(
      screen.getAllByAltText(messages.avatarUpload.currentAlt).at(-1)!,
    );
  });

  it('usa o endpoint do personagem quando o alvo é um personagem', async () => {
    const { input } = renderUpload({ target: 'character', targetId: 'c1' });

    await pickAndSave(input, png());

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/characters/c1/avatar');
  });

  it('aceita o mesmo arquivo de novo (ex.: tentar outra vez depois de uma falha)', async () => {
    const { input, onUploadSuccess } = renderUpload();
    const file = png();

    await pickAndSave(input, file);
    await waitFor(() => expect(onUploadSuccess).toHaveBeenCalledTimes(1));
    await pickAndSave(input, file);

    await waitFor(() => expect(onUploadSuccess).toHaveBeenCalledTimes(2));
  });

  it('mostra o erro traduzido e descarta a prévia quando o envio falha', async () => {
    fetchMock.mockResolvedValue(json({ error: 'storage_error_upload_avatar_size_limit' }, 400));
    const { input, onUploadError, onUploadSuccess } = renderUpload({
      currentUrl: 'https://img.test/old.png',
    });

    await pickAndSave(input, png());

    await waitFor(() => expect(onUploadError).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith(
      messages.common.errors.storage_error_upload_avatar_size_limit,
    );
    expect(onUploadSuccess).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('diz o que faz em texto visível, também no toque: Enviar sem imagem, Trocar com', async () => {
    const { rerender } = renderWithProviders(
      <FileUploaderProvider>
        <ImageUpload target="profile" onUploadSuccess={vi.fn()} />
      </FileUploaderProvider>,
    );
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const pick = vi.spyOn(input, 'click');

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.add }));
    expect(pick).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: messages.avatarUpload.view })).toBeNull();

    rerender(
      <FileUploaderProvider>
        <ImageUpload
          target="profile"
          currentUrl="https://img.test/a.png"
          onUploadSuccess={vi.fn()}
        />
      </FileUploaderProvider>,
    );
    expect(screen.getByRole('button', { name: messages.avatarUpload.button })).toBeVisible();
    expect(screen.getByRole('button', { name: messages.avatarUpload.view })).toBeVisible();
  });

  it('remover só aparece com imagem e só chama depois de confirmar', async () => {
    const onRemove = vi.fn();
    renderUpload({ currentUrl: 'https://img.test/a.png', onRemove });

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.remove }));
    expect(onRemove).not.toHaveBeenCalled();
    const confirm = await screen.findByRole('alertdialog', {
      name: messages.avatarUpload.removeConfirmTitle,
    });
    await userEvent.click(
      within(confirm).getByRole('button', { name: messages.avatarUpload.remove }),
    );

    await waitFor(() => expect(onRemove).toHaveBeenCalledOnce());
  });

  it('remover leva o foco ao botão de adicionar, não ao topo da página', async () => {
    // As the profile does: the image goes at once, while the save is on its way
    function Removable() {
      const [url, setUrl] = useState<string | undefined>('https://img.test/a.png');
      return (
        <ImageUpload
          target="profile"
          currentUrl={url}
          onUploadSuccess={vi.fn()}
          onRemove={() => setUrl(undefined)}
        />
      );
    }
    renderWithProviders(
      <FileUploaderProvider>
        <Removable />
      </FileUploaderProvider>,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: messages.avatarUpload.remove }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: messages.avatarUpload.remove,
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole('button', { name: messages.avatarUpload.add })).toHaveFocus(),
    );
  });

  it('sem imagem não oferece remover', () => {
    renderUpload({ onRemove: vi.fn() });

    expect(screen.queryByRole('button', { name: messages.avatarUpload.remove })).toBeNull();
  });

  it('o texto alternativo diz de quem é a imagem', async () => {
    renderUpload({ currentUrl: 'https://img.test/a.png', name: 'Arani' });
    const alt = messages.avatarUpload.imageOf.replace('{name}', 'Arani');

    await userEvent.click(screen.getByRole('button', { name: messages.avatarUpload.view }));

    expect(within(await screen.findByRole('dialog')).getByAltText(alt)).toBeInTheDocument();
  });
});
