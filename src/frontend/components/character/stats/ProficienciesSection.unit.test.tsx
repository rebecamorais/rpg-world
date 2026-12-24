import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ClassData } from '@shared/systems/dnd5e/content/class.schema';
import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import ProficienciesSection from './ProficienciesSection';

const book = (source: string) =>
  JSON.parse(
    readFileSync(join(process.cwd(), `content/dnd5e/${source}/classes.json`), 'utf8'),
  ) as ClassData[];
const BOOKS: Record<string, ClassData[]> = { '2014': book('srd-5.1'), '2024': book('srd-5.2') };

/** The class as the content API sends it (English names), with what the section reads. */
const contentOf = (classId: string, edition = '2014') => {
  const data = BOOKS[edition].find((c) => c.id === classId)!;
  const [subclass] = data.subclasses;
  const named = (features: { id: string; level: number }[]) =>
    features.map((f) => ({ ...f, name: NAMES[f.id] ?? f.id }));
  return {
    classId,
    edition,
    hitDie: data.hitDie,
    proficiencies: data.proficiencies,
    spellcasting: data.spellcasting,
    features: named(data.features),
    subclassFeatures: named(subclass.features),
    subclass: {
      id: subclass.id,
      names: [SUBCLASS_NAMES[subclass.id] ?? subclass.id],
      resources: [],
    },
    resources: [],
    tables: [],
    choices: [],
  };
};
const NAMES: Record<string, string> = {
  druidic: 'Druidic',
  'thieves-cant': "Thieves' Cant",
  'life-domain': 'Life Domain',
};
const SUBCLASS_NAMES: Record<string, string> = { life: 'Life Domain' };

const loaded = vi.hoisted(() => ({
  classes: {} as Record<string, unknown>,
  loading: false,
  failed: false,
}));
vi.mock('@frontend/hooks/useClassResources', async () =>
  (await import('@tests/helpers/class-hooks')).classHooks((edition: string, classId) => ({
    loading: loaded.loading,
    failed: loaded.failed,
    content: edition && classId ? (loaded.classes[`${edition}/${classId}`] ?? null) : null,
  })),
);

const source = vi.hoisted(() => ({ readOnly: false }));
vi.mock('@frontend/hooks/useSheetSource', () => ({
  useSheetSource: () => ({ ...source, apiPath: '/api/characters/c1', pagesPath: '' }),
}));

vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({
    list: [
      { id: 'lute', edition: '2014', category: 'instrument', name: 'Lute' },
      { id: 'herbalism-kit', edition: '2014', category: 'tool', name: 'Herbalism Kit' },
      { id: 'rapier', edition: '2014', category: 'weapon', name: 'Rapier', magic: false },
      // Magic weapons (#280) aren't a proficiency: the base weapon is
      {
        id: 'flame-tongue',
        edition: '2014',
        category: 'weapon',
        name: 'Flame Tongue',
        magic: true,
      },
      // Magic instruments (#280, part 4) aren't a proficiency either
      {
        id: 'horn-of-blasting',
        edition: '2014',
        category: 'instrument',
        name: 'Horn of Blasting',
        magic: true,
      },
    ],
    byKey: new Map(),
    isLoading: false,
  }),
}));

const base = createDnD5eCharacter('o', 'x');

function renderSection(extra: Partial<DnD5eCharacter> = {}) {
  return renderWithCharacter(<ProficienciesSection />, {
    ...base,
    id: 'c1',
    level: 1,
    edition: '2014',
    ...extra,
  } as DnD5eCharacter);
}

/** A kind's group, on the card or, with the dialog open (the card is then hidden), in the dialog. */
const group = (name: string) => within(screen.getByRole('region', { name }));
const noGroup = (name: string) =>
  expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
/** The row of `label` in the dialog, with its origin inside. */
const row = (name: string, label: string) => group(name).getByText(label).closest('li')!;

const edit = () =>
  userEvent.click(screen.getByRole('button', { name: 'Edit proficiencies and languages' }));
const done = () => userEvent.click(screen.getByRole('button', { name: 'Done' }));

/** What a tag of the card opens. */
async function details(name: string, label: string) {
  await userEvent.click(group(name).getByRole('button', { name: label }));
  return screen.getByRole('dialog', { name: label });
}

async function addFromList(kind: string, option: string) {
  await userEvent.click(screen.getByRole('button', { name: `Add to ${kind}` }));
  await userEvent.click(screen.getByRole('combobox', { name: `New in ${kind}` }));
  await userEvent.click(screen.getByRole('option', { name: option }));
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
}

async function addOwn(kind: string, text: string) {
  await userEvent.click(screen.getByRole('button', { name: `Add to ${kind}` }));
  await userEvent.click(screen.getByRole('combobox', { name: `New in ${kind}` }));
  await userEvent.click(screen.getByRole('option', { name: 'Other…' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Write it as you want it' }), text);
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
}

/** Everything the 2014 druid of level 1 gets, turned off. */
const ALL_OFF = {
  armor: { off: ['light', 'medium', 'shield'] },
  weapons: {
    off: BOOKS['2014'].find((c) => c.id === 'druid')!.proficiencies.weapons.map(String),
  },
  tools: { off: ['herbalism-kit'] },
  languages: { off: ['druidic'] },
};

describe('ProficienciesSection', () => {
  beforeEach(() => {
    loaded.classes = Object.fromEntries(
      ['2014', '2024'].flatMap((edition) =>
        ['fighter', 'wizard', 'cleric', 'druid', 'rogue', 'bard', 'monk'].map((id) => [
          `${edition}/${id}`,
          contentOf(id, edition),
        ]),
      ),
    );
    Object.assign(loaded, { loading: false, failed: false });
    source.readOnly = false;
  });

  it('mostra só os grupos com algo ativo, e o toque abre a origem, sem gravar nada', async () => {
    const { draft } = renderSection({ class: 'fighter' });

    expect(group('Weapons').getByText('Martial weapons')).toBeInTheDocument();
    noGroup('Languages');
    const opened = await details('Armor', 'Heavy armor');
    expect(opened).toHaveTextContent('Armor · Active');
    expect(opened).toHaveTextContent('From the class');

    await userEvent.keyboard('{Escape}');
    expect(group('Armor').getByRole('button', { name: 'Heavy armor' })).toHaveFocus();
    expect(draft().proficiencies).toBeUndefined();
  });

  it('no card não há botão que mude a ficha', () => {
    renderSection({ class: 'fighter', proficiencies: { languages: { own: ['Corvo'] } } });
    expect(screen.queryByRole('button', { name: /^(Add|Remove|Turn off|Restore)/ })).toBeNull();
  });

  it('desativar a última de um grupo tira o grupo do card; restaurar traz de volta', async () => {
    const { draft } = renderSection({ class: 'druid' });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off Druidic' }));
    await done();
    noGroup('Languages');

    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Restore Druidic' }));
    await done();
    expect(group('Languages').getAllByRole('button')).toHaveLength(1);
    expect(draft().proficiencies).toEqual({});
  });

  it('sem nada, a edição mostra os quatro grupos', async () => {
    renderSection();
    expect(screen.getByText(/No proficiencies or languages yet/)).toBeInTheDocument();
    await edit();
    expect(screen.getAllByRole('button', { name: /^Add to/ })).toHaveLength(4);
  });

  it('com tudo desativado, diz isso e não lista os valores', () => {
    renderSection({ class: 'druid', proficiencies: ALL_OFF });
    expect(screen.getByText(/All proficiencies and languages are turned off/)).toBeInTheDocument();
    expect(screen.queryByText('Druidic')).not.toBeInTheDocument();
  });

  it('só leitura: abre os detalhes, sem Editar nem convite para editar', async () => {
    source.readOnly = true;
    const { unmount } = renderSection({ class: 'fighter' });
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
    expect(await details('Armor', 'Heavy armor')).toHaveTextContent('From the class');
    unmount();

    const empty = renderSection();
    expect(screen.getByText('No proficiencies or languages.')).toBeInTheDocument();
    empty.unmount();

    renderSection({ class: 'druid', proficiencies: ALL_OFF });
    expect(screen.getByText('No active proficiencies or languages.')).toBeInTheDocument();
  });

  it('enquanto a classe carrega, ou se ela falha, não diz que a ficha está vazia', async () => {
    Object.assign(loaded, { classes: {}, loading: true });
    const { unmount } = renderSection({ class: 'fighter' });
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByText(/No proficiencies/)).not.toBeInTheDocument();
    unmount();

    Object.assign(loaded, { loading: false, failed: true });
    renderSection({ class: 'fighter', proficiencies: { languages: { added: ['elvish'] } } });
    expect(screen.getByText(/What the class gives couldn’t be loaded/)).toBeInTheDocument();
    expect(group('Languages').getByText('Elvish')).toBeInTheDocument();
    await edit();
    expect(screen.getByRole('dialog')).toHaveTextContent('What the class gives couldn’t be loaded');
    expect(screen.queryByText('None yet')).not.toBeInTheDocument();
  });

  it('cancelar a inclusão não muda a ficha e devolve o foco ao botão', async () => {
    const { draft } = renderSection({ class: 'fighter' });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Add to Languages' }));
    expect(screen.getByRole('combobox', { name: 'New in Languages' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Add to Languages' })).toHaveFocus();
    expect(draft().proficiencies).toBeUndefined();
  });

  it('remover a única com o formulário do grupo aberto deixa o foco no formulário', async () => {
    renderSection({ proficiencies: { languages: { own: ['Corvo'] } } });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Add to Languages' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Corvo' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('remover leva o foco à vizinha e, sem nenhuma, ao Adicionar', async () => {
    const { draft } = renderSection({ proficiencies: { languages: { own: ['Corvo', 'Lobo'] } } });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Corvo' }));
    expect(screen.getByRole('button', { name: 'Remove Lobo' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Lobo' }));
    expect(screen.getByRole('button', { name: 'Add to Languages' })).toHaveFocus();
    expect(draft().proficiencies).toEqual({});
  });

  it('idioma da lista é salvo pelo id, nunca pelo nome; o próprio fica como digitado', async () => {
    const { draft } = renderSection({ class: 'fighter' });
    await edit();

    await addFromList('Languages', 'Elvish');
    await addOwn('Languages', 'Língua dos Corvos');

    expect(draft().proficiencies).toEqual({
      languages: { added: ['elvish'], own: ['Língua dos Corvos'] },
    });
    expect(row('Languages', 'Elvish')).toHaveTextContent('Added by you');
    expect(row('Languages', 'Língua dos Corvos')).toHaveTextContent('Written by you');
  });

  it('a lista de armas não oferece arma mágica', async () => {
    renderSection({ class: 'fighter' });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Add to Weapons' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'New in Weapons' }));
    expect(screen.getByRole('option', { name: 'Rapier' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Flame Tongue' })).not.toBeInTheDocument();
  });

  it('a lista de ferramentas não oferece instrumento mágico', async () => {
    renderSection({ class: 'fighter' });
    await edit();
    await userEvent.click(screen.getByRole('button', { name: 'Add to Tools' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'New in Tools' }));
    expect(screen.getByRole('option', { name: 'Lute' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Horn of Blasting' })).not.toBeInTheDocument();
  });

  it('desligar uma da classe e religar', async () => {
    const { draft } = renderSection({ class: 'fighter' });
    await edit();

    await userEvent.click(screen.getByRole('button', { name: 'Turn off Heavy armor' }));
    expect(draft().proficiencies).toEqual({ armor: { off: ['heavy'] } });
    expect(row('Armor', 'Heavy armor')).toHaveTextContent('From the class · Turned off');

    await userEvent.click(screen.getByRole('button', { name: 'Restore Heavy armor' }));
    expect(draft().proficiencies).toEqual({});
    expect(screen.getByRole('button', { name: 'Turn off Heavy armor' })).toBeInTheDocument();
  });

  it('trocar de classe mantém as adicionadas e as próprias', async () => {
    const proficiencies = {
      tools: { added: ['lute'], own: ['Kit de navegação estelar'] },
    };
    const { unmount } = renderSection({ class: 'fighter', proficiencies });
    await edit();
    expect(group('Tools').getByText('Lute')).toBeInTheDocument();
    unmount();

    renderSection({ class: 'wizard', proficiencies });
    await edit();
    const tools = group('Tools');
    expect(tools.getByText('Lute')).toBeInTheDocument();
    expect(tools.getByText('Kit de navegação estelar')).toBeInTheDocument();
    expect(group('Armor').getByText('None yet')).toBeInTheDocument();
  });

  it('Clérigo: armadura pesada só com o Domínio da Vida, com origem na subclasse', async () => {
    const { unmount } = renderSection({ class: 'cleric' });
    await edit();
    expect(group('Armor').queryByText('Heavy armor')).not.toBeInTheDocument();
    unmount();

    renderSection({ class: 'cleric', subclass: 'Life Domain' });
    await edit();
    expect(row('Armor', 'Heavy armor')).toHaveTextContent('From the subclass: Life Domain');
  });

  it('com as classes separadas, a segunda soma só o que a multiclasse dá', () => {
    loaded.classes = {
      '2014/wizard': contentOf('wizard'),
      '2014/cleric': contentOf('cleric'),
    };
    renderSection({
      class: 'Mago / Clérigo',
      level: 6,
      classLevels: [
        { classId: 'wizard', name: 'Mago', level: 5 },
        { classId: 'cleric', name: 'Clérigo', level: 1, subclass: 'Life Domain' },
      ],
    } as unknown as Partial<DnD5eCharacter>);
    expect(group('Armor').getByText('Light armor')).toBeInTheDocument();
    // The Life Domain's, as with the Cleric alone
    expect(group('Armor').getByText('Heavy armor')).toBeInTheDocument();
    // The Cleric's simple weapons are only the initial class's to give
    expect(group('Weapons').queryByText('Simple weapons')).not.toBeInTheDocument();
  });

  it('Druida nível 1 tem Druídico; Ladino nível 1 tem Gíria do Ladrão, pela característica', async () => {
    const { unmount } = renderSection({ class: 'druid' });
    await edit();
    expect(row('Languages', 'Druidic')).toHaveTextContent('From the class feature Druidic');
    unmount();

    renderSection({ class: 'rogue' });
    await edit();
    expect(row('Languages', "Thieves' Cant")).toHaveTextContent(
      "From the class feature Thieves' Cant",
    );
  });

  it('Bardo: o alaúde escolhido na criação aparece; no Ladino some, e volta no Bardo', async () => {
    const classChoices = { '2014/bard/tools': ['lute'] };
    const { unmount } = renderSection({ class: 'bard', classChoices });
    await edit();
    expect(row('Tools', 'Lute')).toHaveTextContent('Picked with the class');
    unmount();

    const { unmount: unmountRogue } = renderSection({ class: 'rogue', classChoices });
    await edit();
    expect(group('Tools').queryByText('Lute')).not.toBeInTheDocument();
    unmountRogue();

    renderSection({ class: 'bard', classChoices });
    await edit();
    expect(group('Tools').getByText('Lute')).toBeInTheDocument();
  });

  it('desligar uma ferramenta escolhida não apaga a escolha, e religa', async () => {
    const classChoices = { '2014/bard/tools': ['lute'] };
    const { draft } = renderSection({ class: 'bard', classChoices });
    await edit();

    await userEvent.click(screen.getByRole('button', { name: 'Turn off Lute' }));
    expect(draft().proficiencies).toEqual({ tools: { off: ['lute'] } });
    expect(draft().classChoices).toEqual(classChoices);
    expect(row('Tools', 'Lute')).toHaveTextContent('Picked with the class · Turned off');

    await userEvent.click(screen.getByRole('button', { name: 'Restore Lute' }));
    expect(draft().proficiencies).toEqual({});
    expect(row('Tools', 'Lute')).toHaveTextContent('Picked with the class');
  });

  it('em 2024: o que a classe do SRD 5.2 dá, com as marciais de Acuidade ou Leve do Ladino', async () => {
    renderSection({ class: 'rogue', edition: '2024' });
    await edit();

    expect(row('Armor', 'Light armor')).toHaveTextContent('From the class');
    expect(row('Weapons', 'Martial weapons with Finesse or Light')).toHaveTextContent(
      'From the class',
    );
    expect(group('Weapons').queryByText('Rapier')).not.toBeInTheDocument();
  });

  it('em 2024 o Druida não tem armadura média', async () => {
    renderSection({ class: 'druid', edition: '2024' });
    await edit();

    expect(group('Armor').queryByText('Medium armor')).not.toBeInTheDocument();
    expect(group('Armor').getByText('Light armor')).toBeInTheDocument();
  });

  it('sem edição nada vem da classe', async () => {
    renderSection({ class: 'fighter', edition: undefined });
    await edit();

    expect(group('Armor').getByText('None yet')).toBeInTheDocument();
  });
});
