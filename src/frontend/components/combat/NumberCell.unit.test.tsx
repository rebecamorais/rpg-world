import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { NumberCell } from './NumberCell';

const setup = (props: Partial<React.ComponentProps<typeof NumberCell>> = {}) => {
  const onCommit = vi.fn();
  renderWithProviders(
    <NumberCell label="HP" value={20} min={0} max={20} onCommit={onCommit} {...props} />,
  );
  return { onCommit, field: screen.getByRole('spinbutton', { name: 'HP' }) };
};

const typeAndLeave = async (field: HTMLElement, text: string) => {
  await userEvent.clear(field);
  if (text) await userEvent.type(field, text);
  await userEvent.tab();
};

describe('NumberCell', () => {
  it('salva o número ao sair do campo', async () => {
    const { onCommit, field } = setup();
    await typeAndLeave(field, '12');

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(12);
    expect(field).toHaveValue(12);
  });

  it('acima do máximo salva o máximo, e é ele que aparece', async () => {
    const { onCommit, field } = setup({ value: 7 });
    await typeAndLeave(field, '25');

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(20);
    expect(field).toHaveValue(20);
  });

  it('acima do máximo quando já está no máximo: nada a salvar, e o campo volta ao valor', async () => {
    const { onCommit, field } = setup();
    await typeAndLeave(field, '25');

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(20);
  });

  it('com o valor salvo acima do máximo, entrar e sair sem mexer não salva nada', async () => {
    const { onCommit, field } = setup({ value: 30 });
    await userEvent.click(field);
    await userEvent.tab();

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(30);
  });

  it('apagar um número que não pode faltar devolve o valor salvo', async () => {
    const { onCommit, field } = setup();
    await typeAndLeave(field, '');

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(20);
  });

  it('apagar um número que pode faltar salva "nenhum"', async () => {
    const { onCommit, field } = setup({ nullable: true });
    await typeAndLeave(field, '');

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(null);
    expect(field).toHaveValue(null);
  });

  it('um texto que não é número não vira "nenhum": o valor salvo fica', () => {
    const { onCommit, field } = setup({ nullable: true });
    // "1e" in a number field: the browser hands over an empty value and says the input is bad
    fireEvent.change(field, { target: { value: '' } });
    Object.defineProperty(field, 'validity', { value: { badInput: true } });
    fireEvent.blur(field);

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(20);
  });
});
