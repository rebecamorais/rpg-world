import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SelectField } from './select-field';

const options = ['One', 'Two', 'Three', 'Four'].map((label) => ({ value: label, label }));

const field = () => (
  <SelectField aria-label="Pick" value="" onValueChange={vi.fn()} options={options} />
);

/** Opens with Enter and presses `keys` at once, before the list is placed and takes the focus. */
function openAndPress(...keys: string[]) {
  const trigger = screen.getByRole('combobox', { name: 'Pick' });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  expect(trigger).toHaveFocus();
  for (const key of keys) fireEvent.keyDown(trigger, { key });
}

describe('Select: tecla pressionada antes de a lista receber o foco', () => {
  it.each([
    [['End'], 'Four'],
    [['ArrowDown'], 'Two'],
    [['ArrowDown', 'ArrowDown'], 'Three'],
    [['End', 'ArrowUp'], 'Three'],
    [['End', 'Home'], 'One'],
  ])('%j leva à opção certa', async (keys, name) => {
    render(field());
    openAndPress(...keys);
    await waitFor(() => expect(screen.getByRole('option', { name })).toHaveFocus());
  });

  it('a tecla de uma abertura fechada antes da hora não vale para a próxima', async () => {
    render(field());
    openAndPress('End');
    fireEvent.keyDown(screen.getByRole('combobox', { hidden: true }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    openAndPress('ArrowDown');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Two' })).toHaveFocus());
  });
});
