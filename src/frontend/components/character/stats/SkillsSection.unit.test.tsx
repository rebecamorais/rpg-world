import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { describe, expect, it } from 'vitest';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { CharacterSkill, DnD5eCharacter } from '@shared/systems/dnd5e/types';

import SkillsSection from './SkillsSection';

const base = createDnD5eCharacter('o', 'x');

function renderSkills(acrobatics?: CharacterSkill) {
  const character = {
    ...base,
    id: 'c1',
    level: 5,
    attributes: { ...base.attributes, DEX: 14 },
    skills: acrobatics ? { ACROBATICS: acrobatics } : {},
  } as DnD5eCharacter;
  const result = renderWithCharacter(<SkillsSection />, character);
  const row = () => screen.getByTestId('skill-ACROBATICS');
  return { ...result, row };
}

const openEditor = () =>
  userEvent.click(screen.getByRole('button', { name: 'Edit skill proficiencies' }));

describe('SkillsSection', () => {
  it('consultar não altera a ficha: tocar na perícia não muda nada', async () => {
    const { row, isDirty } = renderSkills({ isProficient: true });

    expect(within(row()).queryByRole('button', { name: /Proficient/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Acrobatics'));

    expect(isDirty()).toBe(false);
    // The dot alone says it on screen; in words for screen readers
    expect(row()).toHaveTextContent('Proficient in Acrobatics');
  });

  it('a legenda explica as bolinhas, ao tocar no ícone de ajuda', async () => {
    renderSkills();

    await userEvent.click(screen.getByRole('button', { name: 'What is Legend?' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('None');
    expect(tooltip).toHaveTextContent('Proficient');
    expect(tooltip).toHaveTextContent('Expertise');
    expect(tooltip).toHaveTextContent("use this card's settings");
  });

  it('o atributo da perícia explica o que ela cobre, ao tocar', async () => {
    renderSkills();

    await userEvent.click(screen.getByRole('button', { name: 'What is Acrobatics?' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Keep your balance');
    expect(tooltip).toHaveTextContent('Uses Dexterity.');
  });

  it('soma o modificador do atributo da perícia (DES 14 → +2)', () => {
    const { row } = renderSkills();

    expect(row()).toHaveTextContent('(DEX)+2');
  });

  it('soma a proficiência (nível 5 → +3)', () => {
    expect(renderSkills({ isProficient: true }).row()).toHaveTextContent('+5');
  });

  it('a especialização dobra o bônus de proficiência', () => {
    expect(renderSkills({ isProficient: true, expertise: true }).row()).toHaveTextContent('+8');
  });

  it.each([
    [undefined, 'No proficiency in Acrobatics', { isProficient: true, expertise: false }],
    [{ isProficient: true }, 'Proficient in Acrobatics', { isProficient: true, expertise: true }],
    [
      { isProficient: true, expertise: true },
      'Expertise in Acrobatics',
      { isProficient: false, expertise: false },
    ],
  ])('alterna nenhuma → proficiente → especialista → nenhuma', async (skill, name, next) => {
    const { draft, isDirty } = renderSkills(skill);
    await openEditor();

    await userEvent.click(screen.getByRole('button', { name }));

    expect(draft().skills.ACROBATICS).toEqual(next);
    expect(isDirty()).toBe(true);
  });

  it('lista todas as 18 perícias em ordem alfabética', async () => {
    renderSkills();
    await openEditor();

    const names = screen
      .getAllByRole('button', { name: /^No proficiency in / })
      .map((b) => b.getAttribute('aria-label')!.replace('No proficiency in ', ''));
    expect(names).toHaveLength(18);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
});
