import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollTargetNotices, RollTargetPicker } from './RollTargetPicker';

const A = { partyId: 'a', name: 'Table A', gm: false, combat: true, inCombat: true };
const B = { partyId: 'b', name: 'Table B', gm: false, combat: false, inCombat: false };

const renderPicker = (props: Partial<Parameters<typeof RollTargetPicker>[0]> = {}) => {
  const onChange = vi.fn();
  renderWithProviders(
    <RollTargetPicker
      targets={[A, B]}
      value="self"
      onChange={onChange}
      suggestion={null}
      {...props}
    />,
  );
  return { onChange };
};

describe('RollTargetPicker', () => {
  it('sem destinos: só diz "só para você", sem seletor', () => {
    renderPicker({ targets: [] });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Only for you')).toBeInTheDocument();
  });

  it('o destino em vigor fica sempre à vista', () => {
    renderPicker({ value: 'a' });
    expect(screen.getByRole('combobox', { name: 'Rolls go to' })).toHaveTextContent('Table A');
  });

  it('pelo teclado: abre, mostra cada mesa, e "última vez" é só uma sugestão', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker({ suggestion: 'b' });
    expect(screen.getByRole('combobox')).toHaveTextContent('Only me');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Only me',
      'Table A (in combat)',
      'Table B (last time)',
    ]);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('a');
  });
});

describe('RollTargetNotices', () => {
  it('canal caído só importa com destino de mesa', () => {
    const props = { live: false, removedFrom: null };
    const { rerender } = renderWithProviders(<RollTargetNotices toParty={false} {...props} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<RollTargetNotices toParty {...props} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'The connection to the table dropped; rolls may be missing.',
    );
  });

  it('tirado da mesa: avisa', () => {
    renderWithProviders(<RollTargetNotices toParty={false} live removedFrom="Table A" />);
    expect(screen.getByRole('status')).toHaveTextContent('You’re no longer at Table A.');
  });
});
