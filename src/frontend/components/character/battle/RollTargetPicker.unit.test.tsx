import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollTargetPicker } from './RollTargetPicker';

const A = { partyId: 'a', name: 'Table A', combat: true, inCombat: true };
const B = { partyId: 'b', name: 'Table B', combat: false, inCombat: false };

const renderPicker = (props: Partial<Parameters<typeof RollTargetPicker>[0]> = {}) => {
  const onChange = vi.fn();
  renderWithProviders(
    <RollTargetPicker
      targets={[A, B]}
      value="self"
      onChange={onChange}
      suggestion={null}
      live
      removedFrom={null}
      {...props}
    />,
  );
  return { onChange };
};

describe('RollTargetPicker', () => {
  it('sem destinos: só diz "só para você", sem seletor', () => {
    renderPicker({ targets: [] });
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByText('Only for you')).toBeInTheDocument();
  });

  it('com destinos: só para mim e cada mesa; o marcado é dito ao lado', () => {
    renderPicker({ value: 'a' });
    expect(screen.getByRole('radio', { name: 'Only me' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Table A/ })).toBeChecked();
    expect(screen.getByText('To: Table A')).toBeInTheDocument();
  });

  it('"última vez" mostra a mesa sem marcar', () => {
    renderPicker({ suggestion: 'b' });
    expect(screen.getByText('Last time: Table B')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Table B/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Only me' })).toBeChecked();
  });

  it('navegável por teclado: as setas trocam o destino', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker();
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Only me' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('canal caído com destino de mesa: avisa que rolagens podem faltar', () => {
    renderPicker({ value: 'a', live: false });
    expect(screen.getByRole('status')).toHaveTextContent(
      'The connection to the table dropped; rolls may be missing.',
    );
  });

  it('tirado da mesa: avisa e volta a só para você', () => {
    renderPicker({ targets: [B], removedFrom: 'Table A' });
    expect(screen.getByRole('status')).toHaveTextContent('You’re no longer at Table A.');
    expect(screen.getByText('Only for you')).toBeInTheDocument();
  });
});
