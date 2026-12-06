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

const loaded = vi.hoisted(() => ({ classes: {} as Record<string, unknown> }));
vi.mock('@frontend/hooks/useClassResources', () => ({
  useClassResources: (edition: string | undefined, classId: string | null) => ({
    content: edition && classId ? (loaded.classes[`${edition}/${classId}`] ?? null) : null,
  }),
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

const group = (name: string) => within(screen.getByRole('region', { name }));
/** The tag of `label` in a group, with its origin (read by screen readers) inside. */
const tag = (name: string, label: string) => group(name).getByText(label).closest('li')!;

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
  });

  it('mostra o que a classe dá, com a origem, sem gravar nada', () => {
    const { draft } = renderSection({ class: 'fighter' });

    expect(tag('Armor', 'Heavy armor')).toHaveTextContent('(From the class)');
    expect(group('Weapons').getByText('Martial weapons')).toBeInTheDocument();
    expect(group('Languages').getByText('None yet')).toBeInTheDocument();
    expect(draft().proficiencies).toBeUndefined();
  });

  it('idioma da lista é salvo pelo id, nunca pelo nome; o próprio fica como digitado', async () => {
    const { draft } = renderSection({ class: 'fighter' });

    await addFromList('Languages', 'Elvish');
    await addOwn('Languages', 'Língua dos Corvos');

    expect(draft().proficiencies).toEqual({
      languages: { added: ['elvish'], own: ['Língua dos Corvos'] },
    });
    expect(tag('Languages', 'Elvish')).toHaveTextContent('(Added by you)');
    expect(tag('Languages', 'Língua dos Corvos')).toHaveTextContent('(Written by you)');
  });

  it('a lista de armas não oferece arma mágica', async () => {
    renderSection({ class: 'fighter' });
    await userEvent.click(screen.getByRole('button', { name: 'Add to Weapons' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'New in Weapons' }));
    expect(screen.getByRole('option', { name: 'Rapier' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Flame Tongue' })).not.toBeInTheDocument();
  });

  it('a lista de ferramentas não oferece instrumento mágico', async () => {
    renderSection({ class: 'fighter' });
    await userEvent.click(screen.getByRole('button', { name: 'Add to Tools' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'New in Tools' }));
    expect(screen.getByRole('option', { name: 'Lute' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Horn of Blasting' })).not.toBeInTheDocument();
  });

  it('desligar uma da classe e religar', async () => {
    const { draft } = renderSection({ class: 'fighter' });

    await userEvent.click(screen.getByRole('button', { name: 'Turn off Heavy armor' }));
    expect(draft().proficiencies).toEqual({ armor: { off: ['heavy'] } });
    expect(tag('Armor', 'Heavy armor')).toHaveTextContent('(From the class, Turned off)');

    await userEvent.click(screen.getByRole('button', { name: 'Turn Heavy armor back on' }));
    expect(draft().proficiencies).toEqual({});
    expect(screen.getByRole('button', { name: 'Turn off Heavy armor' })).toBeInTheDocument();
  });

  it('trocar de classe mantém as adicionadas e as próprias', () => {
    const proficiencies = {
      tools: { added: ['lute'], own: ['Kit de navegação estelar'] },
    };
    const { unmount } = renderSection({ class: 'fighter', proficiencies });
    expect(group('Tools').getByText('Lute')).toBeInTheDocument();
    unmount();

    renderSection({ class: 'wizard', proficiencies });
    const tools = group('Tools');
    expect(tools.getByText('Lute')).toBeInTheDocument();
    expect(tools.getByText('Kit de navegação estelar')).toBeInTheDocument();
    expect(group('Armor').getByText('None yet')).toBeInTheDocument();
  });

  it('Clérigo: armadura pesada só com o Domínio da Vida, com origem na subclasse', () => {
    const { unmount } = renderSection({ class: 'cleric' });
    expect(group('Armor').queryByText('Heavy armor')).not.toBeInTheDocument();
    unmount();

    renderSection({ class: 'cleric', subclass: 'Life Domain' });
    expect(tag('Armor', 'Heavy armor')).toHaveTextContent('(From the subclass: Life Domain)');
  });

  it('Druida nível 1 tem Druídico; Ladino nível 1 tem Gíria do Ladrão, pela característica', () => {
    const { unmount } = renderSection({ class: 'druid' });
    expect(tag('Languages', 'Druidic')).toHaveTextContent('(From the class feature Druidic)');
    unmount();

    renderSection({ class: 'rogue' });
    expect(tag('Languages', "Thieves' Cant")).toHaveTextContent(
      "(From the class feature Thieves' Cant)",
    );
  });

  it('Bardo: o alaúde escolhido na criação aparece; no Ladino some, e volta no Bardo', () => {
    const classChoices = { '2014/bard/tools': ['lute'] };
    const { unmount } = renderSection({ class: 'bard', classChoices });
    expect(tag('Tools', 'Lute')).toHaveTextContent('(Picked with the class)');
    unmount();

    const { unmount: unmountRogue } = renderSection({ class: 'rogue', classChoices });
    expect(group('Tools').queryByText('Lute')).not.toBeInTheDocument();
    unmountRogue();

    renderSection({ class: 'bard', classChoices });
    expect(group('Tools').getByText('Lute')).toBeInTheDocument();
  });

  it('desligar uma ferramenta escolhida não apaga a escolha, e religa', async () => {
    const classChoices = { '2014/bard/tools': ['lute'] };
    const { draft } = renderSection({ class: 'bard', classChoices });

    await userEvent.click(screen.getByRole('button', { name: 'Turn off Lute' }));
    expect(draft().proficiencies).toEqual({ tools: { off: ['lute'] } });
    expect(draft().classChoices).toEqual(classChoices);
    expect(tag('Tools', 'Lute')).toHaveTextContent('(Picked with the class, Turned off)');

    await userEvent.click(screen.getByRole('button', { name: 'Turn Lute back on' }));
    expect(draft().proficiencies).toEqual({});
    expect(tag('Tools', 'Lute')).toHaveTextContent('(Picked with the class)');
  });

  it('em 2024: o que a classe do SRD 5.2 dá, com as marciais de Acuidade ou Leve do Ladino', () => {
    renderSection({ class: 'rogue', edition: '2024' });

    expect(tag('Armor', 'Light armor')).toHaveTextContent('(From the class)');
    expect(tag('Weapons', 'Martial weapons with Finesse or Light')).toHaveTextContent(
      '(From the class)',
    );
    expect(group('Weapons').queryByText('Rapier')).not.toBeInTheDocument();
  });

  it('em 2024 o Druida não tem armadura média', () => {
    renderSection({ class: 'druid', edition: '2024' });

    expect(group('Armor').queryByText('Medium armor')).not.toBeInTheDocument();
    expect(group('Armor').getByText('Light armor')).toBeInTheDocument();
  });

  it('sem edição nada vem da classe', () => {
    renderSection({ class: 'fighter', edition: undefined });

    expect(group('Armor').getByText('None yet')).toBeInTheDocument();
  });
});
