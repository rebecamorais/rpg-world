import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollResult, type ShownRoll } from './RollResult';

vi.mock('@frontend/hooks/useConditions', () => {
  const list = [{ key: 'dnd5e:srd-5.1:condition:poisoned', name: 'Poisoned' }];
  return {
    useConditions: () => ({ list, byKey: new Map(list.map((c) => [c.key, c])), isLoading: false }),
  };
});

const t = messages.rolls.result;

const stealth: ShownRoll = {
  mode: 'advantage',
  parts: [
    {
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [4, 15],
      subtotal: 15,
      principal: { kept: 1, natural: 15 },
    },
    { kind: 'tag', sign: 1, tag: 'DEX', label: 'attributes.DEX', value: 3 },
    { kind: 'number', sign: -1, value: 1 },
  ],
  markers: { natural20: false, natural1: false, critical: false },
  displayTotal: 17,
  warnings: [],
  published: true,
  local: false,
  partyId: 'p1',
};

const show = (roll: Partial<ShownRoll>) =>
  renderWithProviders(<RollResult title="Stealth" roll={{ ...stealth, ...roll }} />);

describe('RollResult', () => {
  it('o total, o modo e a soma sempre à vista, com cada parte traduzida', () => {
    show({});
    expect(screen.getByTestId('roll-total')).toHaveTextContent('17');
    expect(screen.getByRole('heading')).toHaveTextContent(`Stealth ${t.modes.advantage}`);
    const sum = screen.getByTestId('roll-sum');
    // Both d20s, the one that counts marked, the other struck through
    expect(within(sum).getByText('4')).toHaveClass('line-through');
    expect(sum).toHaveTextContent(`4 (${t.dropped}) 15 (${t.kept}) + 3 Dexterity − 1`);
  });

  it('dos dois d20, só o que vale é preenchido; sozinho, o d20 não tem de quem se destacar', () => {
    const filled = (container: HTMLElement) =>
      [...container.querySelectorAll('svg[viewBox="0 0 24 24"].fill-current\\/20')].map(
        (svg) => svg.parentElement!.textContent,
      );
    expect(filled(show({}).container)).toEqual(['15']);
    const [d20, ...rest] = stealth.parts;
    const alone = { ...d20, rolls: [15], principal: { kept: 0, natural: 15 } } as typeof d20;
    expect(filled(show({ mode: 'normal', parts: [alone, ...rest] }).container)).toEqual([]);
  });

  it('d20 elevado pelo Talento Confiável: 7→10 com o nome da regra', () => {
    show({
      mode: 'normal',
      parts: [
        {
          kind: 'dice',
          sign: 1,
          count: 1,
          faces: 20,
          rolls: [7],
          subtotal: 10,
          principal: {
            kept: 0,
            natural: 7,
            minimum: { from: 7, to: 10, reason: 'reliable-talent' },
          },
        },
      ],
    });
    expect(screen.getByTestId('roll-sum')).toHaveTextContent(
      `7→10 (${t.rules['reliable-talent']})`,
    );
  });

  it('20 e 1 naturais e o crítico são ditos em palavra, com cor de token', () => {
    const { unmount } = show({ markers: { natural20: true, natural1: false, critical: false } });
    expect(screen.getByText(t.natural20)).toHaveClass('text-success-flare');
    unmount();
    const second = show({ markers: { natural20: false, natural1: true, critical: false } });
    expect(screen.getByText(t.natural1)).toHaveClass('text-danger-flare');
    second.unmount();
    show({
      markers: { natural20: false, natural1: false, critical: true },
      critRange: { from: 19, rule: 'improved-critical' },
    });
    expect(screen.getByText(t.critical)).toBeInTheDocument();
    expect(screen.getByText('critical (19–20, Improved Critical)')).toBeInTheDocument();
  });

  it('cada aviso traduzido pelo código', () => {
    show({
      warnings: [
        {
          code: 'condition-not-applied',
          condition: 'dnd5e:srd-5.1:condition:poisoned',
          effect: 'disadvantage',
        },
        {
          code: 'condition-not-applied',
          condition: 'dnd5e:srd-5.2:condition:exhaustion',
          level: 2,
          effect: 'penalty',
          value: 4,
        },
        { code: 'weapon-not-proficient' },
        { code: 'weapon-property-not-applied', property: 'H' },
        { code: 'crit-range-not-applied', from: 19 },
        { code: 'remarkable-athlete-advantage' },
        { code: 'jack-of-all-trades-initiative' },
        { code: 'remarkable-athlete-initiative' },
        { code: 'something-new' },
      ],
    });
    const list = screen.getByRole('heading', { name: t.warnings }).nextElementSibling!;
    const items = within(list as HTMLElement)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toEqual([
      'Poisoned: disadvantage. Not applied.',
      'exhaustion (Level 2): −4 on the roll. Not applied.',
      messages.rolls.warnings['weapon-not-proficient'],
      'Heavy: may give disadvantage on this attack. Not applied.',
      'Your critical range (19–20) only counts for weapons and Unarmed Strike: this roll used 20.',
      messages.rolls.warnings['remarkable-athlete-advantage'],
      messages.rolls.warnings['jack-of-all-trades-initiative'],
      messages.rolls.warnings['remarkable-athlete-initiative'],
      messages.rolls.warnings.other,
    ]);
  });

  it('não chegou à mesa: diz e oferece copiar o texto', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show({ published: false });
    expect(screen.getByText(t.notPublished)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.copy }));
    expect(writeText).toHaveBeenCalledWith('Stealth: 17 = 1d20 (4, 15) + 3 - 1');
    expect(screen.getByRole('button', { name: t.copied })).toBeInTheDocument();
  });

  it('local: marca "local, não verificada"', () => {
    show({ local: true, published: undefined });
    expect(screen.getByText(t.local)).toBeInTheDocument();
    expect(screen.queryByText(t.notPublished)).not.toBeInTheDocument();
  });

  it('só para mim: nunca diz que não chegou à mesa', () => {
    show({ published: false, partyId: undefined });
    expect(screen.queryByText(t.notPublished)).not.toBeInTheDocument();
  });

  it('muitos dados: a soma sem cada face; um negativo entra subtraindo', () => {
    show({
      mode: 'normal',
      parts: [
        {
          kind: 'dice',
          sign: 1,
          count: 20,
          faces: 6,
          rolls: Array.from({ length: 20 }, () => 3),
          subtotal: 60,
        },
        { kind: 'tag', sign: 1, tag: 'STR', label: 'attributes.STR', value: -1 },
      ],
    });
    expect(screen.getByTestId('roll-sum')).toHaveTextContent('20d6 (60) − 1 Strength');
  });
});
