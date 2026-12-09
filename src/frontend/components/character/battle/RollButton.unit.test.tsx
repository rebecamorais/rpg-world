import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { RollButton } from './RollButton';

describe('RollButton', () => {
  it('só o quê, no padrão; com o modo e a mesa quando não são o padrão', () => {
    const { rerender } = renderWithProviders(<RollButton what="Stealth" onRoll={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Roll Stealth' })).toBeInTheDocument();
    rerender(<RollButton what="Stealth" mode="advantage" party="Table X" onRoll={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: 'Roll Stealth with advantage for Table X' }),
    ).toBeInTheDocument();
  });

  it('alvo de 44 px (size-11)', () => {
    renderWithProviders(<RollButton what="Stealth" onRoll={vi.fn()} />);
    expect(screen.getByRole('button')).toHaveClass('size-11');
  });

  it('ocupado enquanto espera: aria-busy e não dispara de novo', async () => {
    const onRoll = vi.fn();
    const { rerender } = renderWithProviders(<RollButton what="Stealth" onRoll={onRoll} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onRoll).toHaveBeenCalledTimes(1);
    expect(onRoll.mock.calls[0][0]).toBe(screen.getByRole('button'));
    rerender(<RollButton what="Stealth" busy onRoll={onRoll} />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(screen.getByRole('button'));
    expect(onRoll).toHaveBeenCalledTimes(1);
  });
});
