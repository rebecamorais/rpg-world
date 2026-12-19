import { useState } from 'react';

import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { NumberInput } from './number-input';

/** A NumberInput wired to state, like a draft field, plus a second field to blur into. */
function Harness(props: Partial<React.ComponentProps<typeof NumberInput>> & { initial?: number }) {
  const { initial = 30, onValueChange, ...rest } = props;
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberInput
        aria-label="Speed"
        value={value}
        onValueChange={(v) => {
          setValue(v);
          onValueChange?.(v);
        }}
        {...rest}
      />
      <button onClick={() => setValue((v) => v + 1)}>Outside +1</button>
      <output>{value}</output>
    </>
  );
}

const field = () => screen.getByRole('textbox', { name: 'Speed' });

describe('NumberInput', () => {
  it.each(['+5', '+-5'])('sem signed, "%s" não é um número: nunca troca o valor', async (typed) => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderWithProviders(<Harness initial={15} onValueChange={onValueChange} />);

    await user.clear(field());
    await user.type(field(), typed);
    await user.tab();

    expect(onValueChange).not.toHaveBeenCalled();
    expect(field()).toBeInvalid();
  });

  it('signed: chegar com Tab seleciona o número, e digitar troca em vez de emendar', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(<Harness signed initial={6} onValueChange={onValueChange} />);

    await userEvent.tab();
    const field = screen.getByRole<HTMLInputElement>('textbox');
    expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['6', 0, 1]);
    await userEvent.keyboard('9');

    expect(onValueChange).toHaveBeenLastCalledWith(9);
  });

  describe('campo vazio esperando o número (a CA automática)', () => {
    function Late({ onValueChange }: { onValueChange: (value: number) => void }) {
      const [value, setValue] = useState<number | null>(null);
      return (
        <>
          <NumberInput
            aria-label="Speed"
            value={value}
            onValueChange={(v) => {
              setValue(v);
              onValueChange(v);
            }}
          />
          <button onClick={() => setValue(10)}>Load</button>
        </>
      );
    }

    it('o número que chega com o campo em foco é trocado pelo que se digita', async () => {
      const onValueChange = vi.fn();
      renderWithProviders(<Late onValueChange={onValueChange} />);

      await userEvent.click(field());
      fireEvent.click(screen.getByRole('button', { name: 'Load' }));
      expect(field()).toHaveValue('10');
      await userEvent.keyboard('15');

      expect(field()).toHaveValue('15');
      expect(onValueChange).toHaveBeenLastCalledWith(15);
    });

    it('o que se digita no campo vazio não é selecionado no meio', async () => {
      const onValueChange = vi.fn();
      renderWithProviders(<Late onValueChange={onValueChange} />);

      await userEvent.click(field());
      await userEvent.keyboard('15');

      expect(field()).toHaveValue('15');
      expect(onValueChange).toHaveBeenLastCalledWith(15);
    });

    it('o número que chega sem foco não leva o foco para o campo', () => {
      renderWithProviders(<Late onValueChange={vi.fn()} />);

      fireEvent.click(screen.getByRole('button', { name: 'Load' }));

      expect(field()).toHaveValue('10');
      expect(field()).not.toHaveFocus();
    });
  });

  it('voltar à janela não seleciona o que já estava sendo digitado', async () => {
    renderWithProviders(<Harness initial={6} onValueChange={vi.fn()} />);
    const field = screen.getByRole<HTMLInputElement>('textbox');
    await userEvent.clear(field);
    await userEvent.type(field, '1');

    // The window loses the focus and gets it back: the field stays the active element
    fireEvent.blur(field);
    fireEvent.focus(field);

    expect([field.selectionStart, field.selectionEnd]).toEqual([1, 1]);
  });

  it('signed: voltar à janela com tudo selecionado continua trocando o número', async () => {
    const onValueChange = vi.fn();
    renderWithProviders(<Harness signed initial={6} onValueChange={onValueChange} />);
    await userEvent.tab();

    fireEvent.blur(field());
    fireEvent.focus(field());
    await userEvent.keyboard('9');

    expect(onValueChange).toHaveBeenLastCalledWith(9);
  });

  it('sem número ainda: sair vazio não é erro, nem ao voltar e começar um negativo', async () => {
    renderWithProviders(<NumberInput aria-label="Speed" value={null} onValueChange={vi.fn()} />);
    await userEvent.click(field());
    fireEvent.blur(field());
    fireEvent.focus(field());
    await userEvent.keyboard('-');
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('um clique deixa o cursor onde caiu, sem selecionar', async () => {
    renderWithProviders(<Harness initial={30} />);
    await userEvent.click(field());
    const { selectionStart, selectionEnd } = field() as HTMLInputElement;
    expect(selectionStart).toBe(selectionEnd);
  });

  it('signed: "+2" em repouso e o número puro ao digitar', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderWithProviders(<Harness signed initial={2} onValueChange={onValueChange} />);
    expect(field()).toHaveValue('+2');

    await user.click(field());
    expect(field()).toHaveValue('2');
    await user.clear(field());
    await user.type(field(), '-1');
    await user.tab();

    expect(onValueChange).toHaveBeenLastCalledWith(-1);
    expect(field()).toHaveValue('-1');

    await user.clear(field());
    await user.type(field(), '+3');
    await user.tab();
    expect(onValueChange).toHaveBeenLastCalledWith(3);
    expect(field()).toHaveValue('+3');
    expect(field()).not.toBeInvalid();
  });

  it('decimal em repouso usa a vírgula ou o ponto do idioma', () => {
    renderWithProviders(
      <NextIntlClientProvider locale="pt" messages={messages}>
        <Harness decimal initial={10.5} />
      </NextIntlClientProvider>,
    );
    expect(field()).toHaveValue('10,5');
  });

  it('apagar deixa o campo vazio, sem voltar ao valor anterior nem a 0', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    renderWithProviders(<Harness onValueChange={onValueChange} />);

    await user.clear(field());

    expect(field()).toHaveValue('');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('cada número válido vai para o valor enquanto digita', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />);

    await user.clear(field());
    await user.type(field(), '45');

    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('45');
  });

  it('o erro só aparece depois de sair do campo, e some quando o valor fica válido', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness min={0} max={100} />);

    await user.clear(field());
    expect(screen.queryByText('Enter a number')).not.toBeInTheDocument();

    await user.tab();
    expect(screen.getByText('Enter a number')).toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAccessibleDescription('Enter a number');
    // The last valid value is kept
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('30');

    await user.type(field(), '250');
    expect(screen.getByText('Between 0 and 100')).toBeInTheDocument();

    await user.clear(field());
    await user.type(field(), '25');
    expect(screen.queryByText(/Between/)).not.toBeInTheDocument();
    expect(field()).not.toHaveAttribute('aria-invalid');
  });

  it('decimais com vírgula ou ponto quando permitidos; senão, pede inteiro', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<Harness decimal />);

    await user.clear(field());
    await user.type(field(), '7,5');
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('7.5');
    unmount();

    renderWithProviders(<Harness />);
    await user.clear(field());
    await user.type(field(), '7.5');
    await user.tab();
    expect(screen.getByText('Whole numbers only')).toBeInTheDocument();
  });

  it('uma mudança de fora (botão +/-) substitui o texto em edição', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />);

    await user.clear(field());
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Outside +1' }));

    expect(field()).toHaveValue('31');
    expect(screen.queryByText('Enter a number')).not.toBeInTheDocument();
  });

  it('avisa a validade, para um diálogo segurar o botão de salvar', async () => {
    const user = userEvent.setup();
    const onValidityChange = vi.fn();
    renderWithProviders(<Harness onValidityChange={onValidityChange} />);

    await user.clear(field());
    expect(onValidityChange).toHaveBeenLastCalledWith(false);
    await user.type(field(), '9');
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });

  it('grouped: separador de milhar fora do foco, número cru ao digitar', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness grouped initial={6500} />);

    expect(field()).toHaveValue('6,500');
    await user.click(field());
    expect(field()).toHaveValue('6500');
    await user.clear(field());
    await user.type(field(), '14000');
    await user.tab();

    expect(field()).toHaveValue('14,000');
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('14000');
  });

  it('sem grouped, o número fica cru mesmo fora do foco', () => {
    renderWithProviders(<Harness initial={6500} />);

    expect(field()).toHaveValue('6500');
  });
});
