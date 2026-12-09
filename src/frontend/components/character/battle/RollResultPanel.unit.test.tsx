import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollResultPanel, type ShownRoll } from './RollResultPanel';

vi.mock('@frontend/hooks/useConditions', () => {
  const list = [{ key: 'dnd5e:srd-5.1:condition:poisoned', name: 'Poisoned' }];
  return {
    useConditions: () => ({ list, byKey: new Map(list.map((c) => [c.key, c])), isLoading: false }),
  };
});

const t = messages.rolls.result;

const stealth: ShownRoll = {
  what: 'skill:stealth',
  type: 'check',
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
  total: 17,
  displayTotal: 17,
  warnings: [],
  published: true,
  local: false,
};

const show = (roll: Partial<ShownRoll>, onRollLocally?: () => void) =>
  renderWithProviders(
    <RollResultPanel
      title="Stealth"
      outcome={{ kind: 'roll', roll: { ...stealth, ...roll } }}
      onRollLocally={onRollLocally}
    />,
  );

describe('RollResultPanel', () => {
  it('o total grande, o modo e a soma com cada parte traduzida', async () => {
    show({});
    expect(screen.getByTestId('roll-total')).toHaveTextContent('17');
    expect(screen.getByText(t.modes.advantage)).toBeInTheDocument();
    await userEvent.click(screen.getByText(t.showSum));
    const sum = screen.getByTestId('roll-sum');
    // Both d20s, the one that counts marked, the other struck through
    expect(within(sum).getByText('4')).toHaveClass('line-through');
    expect(within(sum).getByText('15', { exact: false })).toHaveTextContent(`15 (${t.kept})`);
    expect(within(sum).getByText('Dexterity')).toBeInTheDocument();
    expect(within(sum).getByText(t.fromFormula)).toBeInTheDocument();
    expect(sum).toHaveTextContent('− 1');
  });

  it('d20 elevado pelo Talento Confiável: 7→10 com o nome da regra', async () => {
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
    await userEvent.click(screen.getByText(t.showSum));
    expect(screen.getByTestId('roll-sum')).toHaveTextContent(`7→10(${t.rules['reliable-talent']})`);
  });

  it('20 e 1 naturais e o crítico são ditos em palavra, com cor de token', () => {
    const { unmount } = show({ markers: { natural20: true, natural1: false, critical: false } });
    expect(screen.getByText(t.natural20)).toHaveClass('text-success-flare');
    unmount();
    const second = show({ markers: { natural20: false, natural1: true, critical: false } });
    expect(screen.getByText(t.natural1)).toHaveClass('text-danger-flare');
    second.unmount();
    show({
      type: 'attack',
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

  it('falha: oferece rolar localmente, e só rola no toque', async () => {
    const onRollLocally = vi.fn();
    renderWithProviders(
      <RollResultPanel
        title="Stealth"
        outcome={{ kind: 'failed' }}
        onRollLocally={onRollLocally}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(t.failed);
    expect(onRollLocally).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: t.rollLocally }));
    expect(onRollLocally).toHaveBeenCalledTimes(1);
  });

  it('tempo esgotado: pode ter chegado à mesa', () => {
    renderWithProviders(
      <RollResultPanel title="Stealth" outcome={{ kind: 'unknown' }} onRollLocally={vi.fn()} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(t.unknown);
  });

  it('recusa (4xx): a mensagem do código, sem a opção local', () => {
    renderWithProviders(
      <RollResultPanel
        title="Stealth"
        outcome={{ kind: 'refused', code: 'roll_error_rate_limited', retryAfter: 3 }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      messages.common.errors.roll_error_rate_limited,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Try again in 3 s.');
    expect(screen.queryByRole('button', { name: t.rollLocally })).not.toBeInTheDocument();
  });
});
