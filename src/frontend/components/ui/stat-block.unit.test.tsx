import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it } from 'vitest';

import { StatBlock } from './stat-block';

describe('StatBlock', () => {
  it('o nome do número fica sempre à vista, e o ícone abre a explicação', () => {
    renderWithProviders(
      <StatBlock icon="stopwatch" label="Initiative">
        2
      </StatBlock>,
    );

    expect(screen.getByText('Initiative')).not.toHaveClass('sr-only');
    expect(screen.getByRole('button', { name: 'What is Initiative?' })).toBeInTheDocument();
  });

  it('com nome curto, a tela mostra o curto e o leitor de tela ouve o inteiro', () => {
    renderWithProviders(
      <StatBlock icon="boot-prints" label="Deslocamento" shortLabel="Desloc.">
        9
      </StatBlock>,
    );

    expect(screen.getByText('Desloc.')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Deslocamento')).toHaveClass('sr-only');
  });

  it('o ícone abre o nome e a explicação ao tocar', async () => {
    renderWithProviders(
      <StatBlock icon="stopwatch" label="Initiative" hint="Added to the d20.">
        2
      </StatBlock>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'What is Initiative?' }));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Initiative');
    expect(tooltip).toHaveTextContent('Added to the d20.');
  });

  it('sem explicação, o balão mostra só o nome', async () => {
    renderWithProviders(
      <StatBlock icon="boot-prints" label="Speed" unit="m">
        9
      </StatBlock>,
    );

    await userEvent.hover(screen.getByRole('button', { name: 'What is Speed?' }));

    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Speed$/);
  });
});
