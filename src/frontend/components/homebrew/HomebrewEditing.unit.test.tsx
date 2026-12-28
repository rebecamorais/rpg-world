import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { HomebrewItemsSection } from './dnd5e/HomebrewItemsSection';
import { HomebrewSpellsSection } from './dnd5e/HomebrewSpellsSection';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@client', () => ({
  rpgWorldApi: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const api = vi.mocked(rpgWorldApi);
const t = messages.homebrew;

const ID = '00000000-0000-4000-8000-000000000001';
const blade = {
  key: `dnd5e:homebrew:item:${ID}`,
  id: ID,
  edition: '2024',
  category: 'weapon',
  name: 'Moonblade',
  description: 'Glows.',
  weight: 3,
  damage: { dice: '1d8', type: 'radiant' },
  versatile: null,
  properties: ['F'],
  range: null,
  weaponCategory: 'martial',
  homebrew: { updatedAt: 'v1', archived: false },
};
const spell = {
  id: `dnd5e:homebrew:spell:${ID}`,
  edition: '2024',
  name: 'Moonlit Bolt',
  level: 1,
  school: 'evocation',
  classes: [],
  components: ['V'],
  castingTime: 'action',
  castingValue: 1,
  rangeUnit: 'feet',
  rangeValue: 60,
  durationUnit: 'instantaneous',
  description: 'A bolt.',
  homebrew: { updatedAt: 'v1', archived: false },
};

const refused = (code: string) => Promise.reject(new Error(code));
const putBody = (call = -1) => api.put.mock.calls.at(call)![1] as Record<string, unknown>;

async function editBlade() {
  renderWithProviders(<HomebrewItemsSection query="" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonblade' }));
  const dialog = within(screen.getByRole('dialog', { name: t.form.editTitle }));
  const notes = dialog.getByLabelText(t.form.notes);
  await userEvent.clear(notes);
  await userEvent.type(notes, 'My own words.');
  return { dialog, save: () => userEvent.click(dialog.getByText(t.form.saveChanges)) };
}

const { discardConfirmTitle, discard: discardLabel, cancel } = messages.common;
/** The question asked before a form with something typed goes away. */
const question = () => screen.findByRole('alertdialog', { name: discardConfirmTitle });
const discard = async () =>
  userEvent.click(within(await question()).getByRole('button', { name: discardLabel }));

beforeEach(() => {
  vi.resetAllMocks();
  api.get.mockResolvedValue([blade]);
});

describe('fechar o formulário com algo escrito', () => {
  it.each([
    ['Cancelar', (cancelButton: HTMLElement) => userEvent.click(cancelButton)],
    ['Esc', () => userEvent.keyboard('{Escape}')],
  ])('%s pergunta: ficar guarda o texto, descartar fecha', async (_, close) => {
    const { dialog } = await editBlade();
    await close(dialog.getByText(t.form.cancel));
    await userEvent.click(within(await question()).getByRole('button', { name: cancel }));
    expect(dialog.getByLabelText(t.form.notes)).toHaveValue('My own words.');

    await close(dialog.getByText(t.form.cancel));
    await discard();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.put).not.toHaveBeenCalled();
  });

  it('sem mudança, ou com a mudança desfeita, fecha direto', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonblade' }));
    const name = screen.getByLabelText(t.form.name);
    await userEvent.type(name, 's');
    await userEvent.type(name, '{Backspace}');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('a magia nova também pergunta', async () => {
    api.get.mockResolvedValue([]);
    renderWithProviders(<HomebrewSpellsSection query="" />);
    await userEvent.click((await screen.findAllByRole('button', { name: t.spells.new }))[0]);
    const dialog = within(screen.getByRole('dialog', { name: t.spellForm.createTitle }));
    await userEvent.type(dialog.getByLabelText(t.form.name), 'Bolt');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(await question()).getByRole('button', { name: cancel }));
    expect(dialog.getByLabelText(t.form.name)).toHaveValue('Bolt');
  });

  it('sair da página com algo escrito pede confirmação do navegador; depois de fechar, não', async () => {
    const leaving = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const { dialog } = await editBlade();
    expect(leaving()).toBe(true);
    await userEvent.click(dialog.getByText(t.form.cancel));
    await discard();
    await waitFor(() => expect(leaving()).toBe(false));
  });
});

describe('a entrada mudou em outro lugar', () => {
  const newer = {
    ...blade,
    weight: 5,
    damage: { dice: '2d6', type: 'radiant' },
    homebrew: { updatedAt: 'v2', archived: false },
  };

  it('avisa, diz o que mudou e guarda o que foi escrito', async () => {
    const { dialog, save } = await editBlade();
    api.get.mockResolvedValue([newer]);
    api.put.mockImplementation(() => refused('homebrew_error_stale'));
    await save();

    const alert = (await dialog.findByText(t.conflict.title)).closest('[role="alert"]')!;
    expect(alert).toHaveTextContent('Changed meanwhile: Weight (lb), Damage.');
    expect(alert).toHaveFocus();
    expect(dialog.getByLabelText(t.form.notes)).toHaveValue('My own words.');
    expect(dialog.getByText(t.form.saveChanges)).toBeDisabled();
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('carregar a versão salva troca o formulário, e a próxima gravação parte dela', async () => {
    const { dialog, save } = await editBlade();
    api.get.mockResolvedValue([newer]);
    api.put.mockImplementationOnce(() => refused('homebrew_error_stale'));
    await save();
    await userEvent.click(await dialog.findByText(t.conflict.loadLatest));

    expect(dialog.queryByText(t.conflict.title)).not.toBeInTheDocument();
    expect(dialog.getByLabelText(t.form.notes)).toHaveValue('Glows.');
    expect(dialog.getByLabelText(t.form.damage)).toHaveValue('2d6');
    expect(dialog.getByLabelText(t.form.name)).toHaveFocus();
    expect(api.put).toHaveBeenCalledTimes(1);

    api.put.mockResolvedValueOnce(newer);
    await save();
    expect(putBody()).toMatchObject({ updatedAt: 'v2', description: 'Glows.', weight: 5 });
  });

  it('trocar pela minha grava só sobre a versão mostrada; se mudou de novo, pergunta de novo', async () => {
    const { dialog, save } = await editBlade();
    api.get.mockResolvedValue([newer]);
    api.put.mockImplementationOnce(() => refused('homebrew_error_stale'));
    await save();
    const keep = await dialog.findByText(t.conflict.keepMine);

    const newest = { ...newer, name: 'Sunblade', homebrew: { updatedAt: 'v3', archived: false } };
    api.get.mockResolvedValue([newest]);
    api.put.mockImplementationOnce(() => refused('homebrew_error_stale'));
    await userEvent.click(keep);
    expect(putBody()).toMatchObject({ updatedAt: 'v2', description: 'My own words.' });
    // Against what the person was last shown, not against the first version
    expect(await dialog.findByText('Changed meanwhile: Name.')).toBeInTheDocument();

    api.put.mockResolvedValueOnce(blade);
    await userEvent.click(dialog.getByText(t.conflict.keepMine));
    expect(putBody()).toMatchObject({ updatedAt: 'v3', name: 'Moonblade' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each(['homebrew_error_stale', 'homebrew_error_not_found'])(
    'excluída em outro lugar (%s): dá para salvar como nova',
    async (code) => {
      const { dialog, save } = await editBlade();
      api.get.mockResolvedValue([]);
      api.put.mockImplementationOnce(() => refused(code));
      await save();
      expect(await dialog.findByText(t.conflict.goneTitle)).toBeInTheDocument();
      expect(dialog.queryByText(t.conflict.loadLatest)).not.toBeInTheDocument();

      api.post.mockResolvedValueOnce(blade);
      await userEvent.click(dialog.getByText(t.conflict.saveAsNew));
      const [path, body] = api.post.mock.calls[0];
      expect(path).toBe('/api/homebrew/items');
      expect(body).toMatchObject({ name: 'Moonblade', description: 'My own words.' });
      expect(body).not.toHaveProperty('updatedAt');
    },
  );

  it('sem conseguir ler a versão nova, fica a mensagem e o que foi escrito', async () => {
    const { dialog, save } = await editBlade();
    api.get.mockImplementation(() => refused('common_error_network'));
    api.put.mockImplementation(() => refused('homebrew_error_stale'));
    await save();
    expect(
      await dialog.findByText(messages.common.errors.homebrew_error_stale),
    ).toBeInTheDocument();
    expect(dialog.getByLabelText(t.form.notes)).toHaveValue('My own words.');
    expect(dialog.getByText(t.form.saveChanges)).toBeEnabled();
  });

  it('a resposta de um formulário já fechado não mexe no seguinte', async () => {
    const { dialog, save } = await editBlade();
    let answer!: (error: Error) => void;
    api.put.mockImplementationOnce(() => new Promise((_, reject) => (answer = reject)));
    await save();
    await userEvent.click(dialog.getByText(t.form.cancel));
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    answer(new Error('homebrew_error_stale'));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(1));
    const next = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    expect(next.queryByRole('alert')).not.toBeInTheDocument();
    // Nothing else would say that the closed form was not saved
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      messages.common.errors.homebrew_error_stale,
    );
  });

  it('a gravação que termina depois de fechar não fecha o formulário seguinte', async () => {
    const { dialog, save } = await editBlade();
    let answer!: (saved: object) => void;
    api.put.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await save();
    await userEvent.click(dialog.getByText(t.form.cancel));
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    answer(blade);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(screen.getByRole('dialog', { name: t.form.createTitle })).toBeInTheDocument();
  });

  it('a versão nova que chega depois de fechar não aparece no formulário seguinte', async () => {
    const { dialog, save } = await editBlade();
    api.put.mockImplementation(() => refused('homebrew_error_stale'));
    const answers: ((list: object[]) => void)[] = [];
    api.get.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    await save();
    await dialog.findByText(messages.common.errors.homebrew_error_stale);
    await userEvent.click(dialog.getByText(t.form.cancel));
    await discard();
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    await act(async () => answers.forEach((give) => give([{ ...blade, name: 'Sunblade' }])));
    await screen.findByText('Sunblade');
    const next = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    expect(next.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('vale para as magias também', async () => {
    api.get.mockResolvedValue([spell]);
    renderWithProviders(<HomebrewSpellsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonlit Bolt' }));
    const dialog = within(screen.getByRole('dialog', { name: t.spellForm.editTitle }));
    await userEvent.type(dialog.getByLabelText(t.spellForm.text), ' Mine.');
    const newer = {
      ...spell,
      rangeUnit: 'mile',
      rangeValue: 2,
      homebrew: { updatedAt: 'v2', archived: false },
    };
    api.get.mockResolvedValue([newer]);
    api.put.mockImplementationOnce(() => refused('homebrew_error_stale'));
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    expect(await dialog.findByText('Changed meanwhile: Range.')).toBeInTheDocument();
    api.put.mockResolvedValueOnce(newer);
    await userEvent.click(dialog.getByText(t.conflict.keepMine));
    expect(api.put.mock.calls.at(-1)![0]).toBe(`/api/homebrew/spells/${ID}`);
    expect(putBody()).toMatchObject({ updatedAt: 'v2', description: 'A bolt. Mine.' });
  });

  it('magia com o nível ilegível: a versão carregada pede o nível antes de gravar', async () => {
    const broken = { ...spell, level: 0, homebrew: { ...spell.homebrew, levelUnknown: true } };
    api.get.mockResolvedValue([broken]);
    renderWithProviders(<HomebrewSpellsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonlit Bolt' }));
    const dialog = within(screen.getByRole('dialog', { name: t.spellForm.editTitle }));
    const pickLevel = async (name: string) => {
      await userEvent.click(dialog.getByRole('combobox', { name: t.spellForm.level }));
      await userEvent.click(await screen.findByRole('option', { name }));
    };
    await pickLevel('Level 3');

    // An edit made elsewhere arrives, and its level can't be read either
    api.get.mockResolvedValue([
      { ...broken, name: 'Sunlit Bolt', homebrew: { ...broken.homebrew, updatedAt: 'v2' } },
    ]);
    api.put.mockImplementationOnce(() => refused('homebrew_error_stale'));
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    await userEvent.click(await dialog.findByText(t.conflict.loadLatest));
    expect(dialog.getByLabelText(t.form.name)).toHaveValue('Sunlit Bolt');

    // The version loaded has no level: saving asks for it, and never sends a cantrip
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    expect(dialog.getByText(t.spellForm.errors.level)).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledTimes(1);

    await pickLevel('Level 2');
    api.put.mockResolvedValueOnce(broken);
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    expect(putBody()).toMatchObject({ updatedAt: 'v2', name: 'Sunlit Bolt', level: 2 });
  });
});

const choose = async (dialog: ReturnType<typeof within>, kind: string) => {
  await userEvent.click(dialog.getByRole('combobox', { name: t.form.weaponKind }));
  await userEvent.click(screen.getByRole('option', { name: kind }));
};

describe('arma salva antes da escolha entre corpo a corpo e à distância', () => {
  const edit = async (item: object) => {
    api.get.mockResolvedValue([{ ...blade, ...item }]);
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonblade' }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.editTitle }));
    return { dialog, kind: dialog.getByRole('combobox', { name: t.form.weaponKind }) };
  };
  const assumed = (kind: string) => t.form.weaponKindAssumed.replace('{kind}', kind);

  it('diz o que o app assume, e só grava quando a pessoa salva', async () => {
    const { dialog, kind } = await edit({});
    expect(kind).toHaveTextContent('Melee');
    expect(kind).toHaveAccessibleDescription(assumed('Melee'));
    expect(api.put).not.toHaveBeenCalled();
    api.put.mockResolvedValueOnce(blade);
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    expect(putBody()).toMatchObject({ weapon: { weaponKind: 'melee' } });
  });

  it('de Arremesso sem Munição: diz que é um palpite, e a pessoa escolhe', async () => {
    const { dialog, kind } = await edit({ properties: ['F', 'T'], range: '20/60' });
    expect(kind).toHaveTextContent('Melee');
    expect(kind).toHaveAccessibleDescription(t.form.weaponKindGuess);
    await choose(dialog, 'Ranged');
    expect(kind).toHaveAccessibleDescription(t.form.weaponKindHint);
    api.put.mockResolvedValueOnce(blade);
    await userEvent.click(dialog.getByText(t.form.saveChanges));
    expect(putBody()).toMatchObject({ weapon: { weaponKind: 'ranged', properties: ['F', 'T'] } });
  });

  it.each([
    ['de Arremesso sem a escolha', { properties: ['F', 'T'] }, true],
    ['de Arremesso com a escolha', { properties: ['F', 'T'], weaponKind: 'ranged' }, false],
    ['sem dúvida do que é', { properties: ['F'] }, false],
  ])('na lista, a arma %s: marca que falta escolher (%s)', async (_, item, marked) => {
    api.get.mockResolvedValue([{ ...blade, ...item }]);
    renderWithProviders(<HomebrewItemsSection query="" />);
    const row = (await screen.findByText('Moonblade')).closest('li')!;
    expect(row.textContent!.includes(t.weaponKindUnset)).toBe(marked);
  });

  it('sem escolher, o assumido acompanha a Munição, como sempre foi', async () => {
    const { dialog, kind } = await edit({});
    await userEvent.click(dialog.getByLabelText('Ammunition'));
    expect(kind).toHaveTextContent('Ranged');
    expect(kind).toHaveAccessibleDescription(assumed('Ranged'));
  });

  it('a que já diz mostra a própria escolha', async () => {
    const { kind } = await edit({ weaponKind: 'ranged', properties: ['T'], range: '20/60' });
    expect(kind).toHaveTextContent('Ranged');
    expect(kind).toHaveAccessibleDescription(t.form.weaponKindHint);
  });

  it('item comum que vira arma começa como uma arma nova, sem nada assumido', async () => {
    api.get.mockResolvedValue([
      { ...blade, category: 'gear', damage: null, properties: [], weaponCategory: undefined },
    ]);
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Moonblade' }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.editTitle }));
    await userEvent.click(dialog.getByRole('combobox', { name: t.form.category }));
    await userEvent.click(screen.getByRole('option', { name: t.form.categories.weapon }));
    const kind = dialog.getByRole('combobox', { name: t.form.weaponKind });
    expect(kind).toHaveAccessibleDescription(t.form.weaponKindHint);
  });
});

describe('erros do formulário', () => {
  it('o foco vai para o primeiro campo com erro, e o erro o descreve', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    const dice = dialog.getByLabelText(t.form.damage);
    await userEvent.clear(dice);
    await userEvent.click(dialog.getByText(t.form.create));
    const name = dialog.getByLabelText(t.form.name);
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription('Write a name of up to 80 characters.');
    // Two errors, and not an alert for each
    expect(dice).toBeInvalid();
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.type(name, 'Star bow');
    await userEvent.click(dialog.getByText(t.form.create));
    expect(dice).toHaveFocus();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Enter no próprio campo errado: o foco não sai, então o erro é anunciado, a cada vez', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    const name = dialog.getByLabelText(t.form.name);
    const nameError = 'Write a name of up to 80 characters.';
    await userEvent.click(name);
    await userEvent.keyboard('{Enter}');
    const first = dialog.getByRole('alert');
    expect(first).toHaveTextContent(nameError);

    // A new element: the same text in the same one would not be read again
    await userEvent.keyboard('{Enter}');
    expect(dialog.getByRole('alert')).toHaveTextContent(nameError);
    expect(dialog.getByRole('alert')).not.toBe(first);

    await userEvent.type(name, 'Star bow');
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('propriedades que não combinam: diz quais, marca as caixas e não grava', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    await userEvent.type(dialog.getByLabelText(t.form.name), 'Odd blade');
    const heavy = dialog.getByLabelText('Heavy');
    const light = dialog.getByLabelText('Light');
    await userEvent.click(heavy);
    await userEvent.click(light);
    await userEvent.click(dialog.getByText(t.form.create));

    expect(light).toHaveFocus();
    expect(heavy).toBeInvalid();
    expect(light).toHaveAccessibleDescription(t.form.propertyConflicts['heavy-light']);
    expect(api.post).not.toHaveBeenCalled();

    await userEvent.click(heavy);
    expect(light).toBeValid();
    api.post.mockResolvedValueOnce(blade);
    await userEvent.click(dialog.getByText(t.form.create));
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('aceita o dado e o alcance como as pessoas escrevem', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    await userEvent.type(dialog.getByLabelText(t.form.name), 'Star bow');
    const dice = dialog.getByLabelText(t.form.damage);
    await userEvent.clear(dice);
    await userEvent.type(dice, '2 D6');
    await userEvent.click(dialog.getByLabelText('Ammunition'));
    await userEvent.type(dialog.getByLabelText(t.form.range), '80 / 320');
    await choose(dialog, 'Ranged');
    api.post.mockResolvedValueOnce(blade);
    await userEvent.click(dialog.getByText(t.form.create));
    expect(api.post.mock.calls[0][1]).toMatchObject({
      weapon: { damage: { dice: '2d6' }, range: '80/320', weaponKind: 'ranged' },
    });
  });

  it('Munição numa arma corpo a corpo: o erro fica no tipo, e escolher À distância resolve', async () => {
    renderWithProviders(<HomebrewItemsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.form.createTitle }));
    await userEvent.type(dialog.getByLabelText(t.form.name), 'Star bow');
    await userEvent.click(dialog.getByLabelText('Ammunition'));
    await userEvent.type(dialog.getByLabelText(t.form.range), '80/320');
    await userEvent.click(dialog.getByText(t.form.create));
    const error = t.form.propertyConflicts['melee-ammunition'];
    const kind = dialog.getByRole('combobox', { name: t.form.weaponKind });
    expect(kind).toHaveFocus();
    expect(kind).toBeInvalid();
    expect(kind).toHaveAccessibleDescription(`${t.form.weaponKindHint} ${error}`);
    expect(dialog.getByLabelText('Ammunition')).toHaveAccessibleDescription(error);
    expect(dialog.getAllByText(error)).toHaveLength(1);
    expect(api.post).not.toHaveBeenCalled();

    await choose(dialog, 'Ranged');
    expect(kind).toBeValid();
    expect(dialog.getByLabelText('Ammunition')).toBeValid();
  });

  it('a magia também leva o foco ao primeiro erro', async () => {
    api.get.mockResolvedValue([]);
    renderWithProviders(<HomebrewSpellsSection query="" />);
    await userEvent.click(await screen.findByRole('button', { name: t.spells.new }));
    const dialog = within(screen.getByRole('dialog', { name: t.spellForm.createTitle }));
    await userEvent.type(dialog.getByLabelText(t.form.name), 'Moonlit Bolt');
    await userEvent.clear(dialog.getByLabelText(t.spellForm.rangeValue));
    await userEvent.click(dialog.getByText(t.spellForm.create));
    expect(dialog.getByLabelText(t.spellForm.rangeValue)).toHaveFocus();
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a lista do homebrew', () => {
  const section = () => renderWithProviders(<HomebrewItemsSection query="" />);

  it('anuncia que está carregando', () => {
    api.get.mockImplementation(() => new Promise(() => {}));
    section();

    expect(screen.getByRole('status')).toHaveTextContent(t.loading);
  });

  it('a falha é um alerta com "Tentar de novo"', async () => {
    api.get.mockRejectedValue(new Error('down'));
    section();
    expect(await screen.findByRole('alert')).toHaveTextContent(t.loadError);

    api.get.mockResolvedValue([blade]);
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));

    expect(await screen.findByRole('button', { name: 'Edit Moonblade' })).toBeInTheDocument();
  });

  it('uma atualização em segundo plano que falha mantém a lista', async () => {
    const { queryClient } = section();
    await screen.findByRole('button', { name: 'Edit Moonblade' });

    api.get.mockRejectedValue(new Error('down'));
    await act(() => queryClient.refetchQueries());
    // React Query tells the component a tick later
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));

    expect(screen.getByRole('button', { name: 'Edit Moonblade' })).toBeInTheDocument();
    expect(screen.queryByText(t.loadError)).not.toBeInTheDocument();
  });
});
