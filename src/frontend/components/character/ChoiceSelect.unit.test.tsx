import { useState } from 'react';

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { ChoiceSelect } from './ChoiceSelect';

const OPTIONS = [
  { value: 'elf', label: 'Elf', icon: 'woman-elf-face' },
  { value: 'human', label: 'Human', icon: 'person' },
];
// A stand-in for useCharacterChoices().raceOf
const matchOf = (text: string) =>
  OPTIONS.find((o) => o.value === text || o.label.toLowerCase() === text.toLowerCase())?.value ??
  null;

/** The field with its value kept, as the sheet does. */
function Field({
  initial = '',
  onChange = vi.fn(),
  loading,
  options = OPTIONS,
}: {
  initial?: string;
  loading?: boolean;
  options?: typeof OPTIONS;
  onChange?: (v: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <ChoiceSelect
      id="race"
      label="Race"
      value={value}
      matched={matchOf(value)}
      options={options}
      loading={loading}
      placeholder="Pick a race"
      otherLabel="Other…"
      otherPlaceholder="Race name"
      maxLength={100}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('ChoiceSelect', () => {
  it('uma raça da lista é salva pelo id', async () => {
    const onChange = vi.fn();
    renderWithProviders(<Field onChange={onChange} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Race' }));
    await userEvent.click(screen.getByRole('option', { name: 'Elf' }));

    expect(onChange).toHaveBeenLastCalledWith('elf');
    expect(screen.getByRole('combobox', { name: 'Race' })).toHaveTextContent('Elf');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('"Outro…" abre um campo para o nome do jogador, vazio, e salva o que ele digita', async () => {
    const onChange = vi.fn();
    renderWithProviders(<Field initial="elf" onChange={onChange} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Race' }));
    await userEvent.click(screen.getByRole('option', { name: 'Other…' }));
    const own = screen.getByRole('textbox', { name: 'Race name' });
    expect(own).toHaveValue('');
    // Typing right away goes into it, not back to the list's button
    expect(own).toHaveFocus();

    await userEvent.type(own, 'Aasimar');
    expect(onChange).toHaveBeenLastCalledWith('Aasimar');
    expect(screen.getByRole('combobox', { name: 'Race' })).toHaveTextContent('Other…');
  });

  it('um nome próprio já salvo abre em "Outro…" com o texto', () => {
    renderWithProviders(<Field initial="Aasimar" />);
    expect(screen.getByRole('textbox', { name: 'Race name' })).toHaveValue('Aasimar');
  });

  it('o texto livre de antes da lista ainda aparece escolhido', () => {
    renderWithProviders(<Field initial="Human" />);
    expect(screen.getByRole('combobox', { name: 'Race' })).toHaveTextContent('Human');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('aberta antes de as opções chegarem, diz que carrega; depois o foco vai à primeira', async () => {
    const { rerender } = renderWithProviders(<Field loading options={[]} />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Race' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Loading…']);

    rerender(<Field loading={false} />);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Elf',
      'Human',
      'Other…',
    ]);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Elf' })).toHaveFocus());
  });

  it('um pedido que não responde não segura "Outro…" para sempre', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithProviders(<Field loading options={[]} />);
      await user.click(screen.getByRole('combobox', { name: 'Race' }));
      expect(screen.getByRole('option')).toHaveTextContent('Loading…');

      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(screen.getByRole('option')).toHaveTextContent('Other…');
    } finally {
      vi.useRealTimers();
    }
  });

  it('depois de esperar uma vez o pedido que não responde, reabrir mostra "Outro…" na hora', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithProviders(<Field loading options={[]} />);
      await user.click(screen.getByRole('combobox', { name: 'Race' }));
      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(screen.getByRole('option')).toHaveTextContent('Other…');

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('option')).not.toBeInTheDocument();
      await user.click(screen.getByRole('combobox', { name: 'Race' }));
      expect(screen.getByRole('option')).toHaveTextContent('Other…');
    } finally {
      vi.useRealTimers();
    }
  });

  it('fechar a lista antes de 3 s e reabrir não recomeça a espera', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderWithProviders(<Field loading options={[]} />);
      await user.click(screen.getByRole('combobox', { name: 'Race' }));
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(screen.getByRole('option')).toHaveTextContent('Loading');

      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('combobox', { name: 'Race' }));
      expect(screen.getByRole('option')).toHaveTextContent('Loading');
      // 3 s after the first opening, not after this one
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(screen.getByRole('option')).toHaveTextContent('Other…');
    } finally {
      vi.useRealTimers();
    }
  });

  it('as opções já à vista não somem quando a lista carrega de novo', async () => {
    const { rerender } = renderWithProviders(<Field />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Race' }));
    await userEvent.keyboard('{End}');
    const other = screen.getByRole('option', { name: 'Other…' });
    await waitFor(() => expect(other).toHaveFocus());

    rerender(<Field loading />);
    expect(other).toBeInTheDocument();
    expect(other).toHaveFocus();
  });

  it('com uma escolha feita, o campo não fica vazio enquanto a lista carrega', async () => {
    renderWithProviders(<Field initial="elf" loading />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Race' }));
    expect(screen.getByRole('option', { name: 'Elf' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { hidden: true })).toHaveTextContent('Elf');
  });
});
