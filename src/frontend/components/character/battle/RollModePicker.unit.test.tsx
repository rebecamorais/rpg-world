import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollModePicker } from './RollModePicker';

const t = messages.rolls.battle;

describe('RollModePicker', () => {
  it('três opções, a marcada é a do valor; escolher avisa', async () => {
    const onChange = vi.fn();
    renderWithProviders(<RollModePicker value="normal" onChange={onChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: t.modes.normal })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: t.modes.advantage }));
    expect(onChange).toHaveBeenCalledWith('advantage');
  });

  it('sem d20, desabilitado com o motivo', () => {
    renderWithProviders(
      <RollModePicker value="normal" onChange={vi.fn()} disabledReason={t.modeNeedsD20} />,
    );
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.getByRole('group', { name: t.modeLegend })).toHaveAccessibleDescription(
      t.modeNeedsD20,
    );
  });
});
