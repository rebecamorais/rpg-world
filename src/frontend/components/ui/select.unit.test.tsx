import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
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

describe('Select: letra pressionada antes de a lista receber o foco', () => {
  it('leva à opção na lista, sem escolher às cegas', async () => {
    const onValueChange = vi.fn();
    render(
      <SelectField aria-label="Pick" value="" onValueChange={onValueChange} options={options} />,
    );
    openAndPress('t', 'h');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Three' })).toHaveFocus());
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('com a lista fechada, a letra continua escolhendo no próprio campo', () => {
    const onValueChange = vi.fn();
    render(
      <SelectField aria-label="Pick" value="" onValueChange={onValueChange} options={options} />,
    );
    const trigger = screen.getByRole('combobox', { name: 'Pick' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'f' });
    expect(onValueChange).toHaveBeenCalledWith('Four');
  });
});

/** Opens the list and waits for the first option to take the focus, as a keyboard user sees it. */
async function openList() {
  const trigger = screen.getByRole('combobox', { name: 'Pick' });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveFocus());
  return trigger;
}

describe('Select: teclado dentro da lista', () => {
  it('as setas, Home e End movem o foco entre as opções', async () => {
    render(field());
    await openList();
    const focused = () => document.activeElement as HTMLElement;
    fireEvent.keyDown(focused(), { key: 'End' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Four' })).toHaveFocus());
    fireEvent.keyDown(focused(), { key: 'ArrowUp' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Three' })).toHaveFocus());
    fireEvent.keyDown(focused(), { key: 'Home' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'One' })).toHaveFocus());
    fireEvent.keyDown(focused(), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Two' })).toHaveFocus());
  });

  it('digitar o começo de um nome leva à opção (typeahead)', async () => {
    render(field());
    await openList();
    fireEvent.keyDown(document.activeElement!, { key: 't' });
    fireEvent.keyDown(document.activeElement!, { key: 'h' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Three' })).toHaveFocus());
  });

  it('Enter escolhe a opção focada e devolve o foco ao campo', async () => {
    const onValueChange = vi.fn();
    render(
      <SelectField aria-label="Pick" value="" onValueChange={onValueChange} options={options} />,
    );
    const trigger = await openList();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Four' })).toHaveFocus());
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(onValueChange).toHaveBeenCalledWith('Four');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('Escape fecha sem escolher e devolve o foco ao campo', async () => {
    const onValueChange = vi.fn();
    render(
      <SelectField aria-label="Pick" value="" onValueChange={onValueChange} options={options} />,
    );
    const trigger = await openList();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });

  it('opção desativada é pulada pelas setas e não se escolhe', async () => {
    const onValueChange = vi.fn();
    render(
      <Select value="" onValueChange={onValueChange}>
        <SelectTrigger aria-label="Pick">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alpha</SelectItem>
          <SelectItem value="b" disabled>
            Beta
          </SelectItem>
          <SelectItem value="c">Gamma</SelectItem>
        </SelectContent>
      </Select>,
    );
    await openList();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Gamma' })).toHaveFocus());
    fireEvent.click(screen.getByRole('option', { name: 'Beta' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('o onKeyDown de quem usa o campo continua sendo chamado', () => {
    const onKeyDown = vi.fn();
    render(
      <Select value="" onValueChange={vi.fn()}>
        <SelectTrigger aria-label="Pick" onKeyDown={onKeyDown}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alpha</SelectItem>
        </SelectContent>
      </Select>,
    );
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Pick' }), { key: 'Enter' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });
});

describe('Select: opções que chegam com a lista aberta', () => {
  const ROW = 30;
  const realRect = Element.prototype.getBoundingClientRect;

  // jsdom has no layout: every option is 30px tall, stacked in the viewport and moved by its scrollTop
  function fakeLayout() {
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const viewport = this.closest('[data-radix-select-viewport]') as HTMLElement | null;
      if (!viewport) return realRect.call(this);
      const top =
        this === viewport
          ? 0
          : Array.from(viewport.querySelectorAll('[role="option"]')).indexOf(this) * ROW -
            viewport.scrollTop;
      return {
        top,
        bottom: top + ROW,
        left: 0,
        right: 0,
        width: 0,
        height: ROW,
        x: 0,
        y: top,
        toJSON() {},
      };
    };
  }

  it('a opção focada fica no mesmo lugar quando chegam opções antes dela', async () => {
    fakeLayout();
    try {
      const { rerender } = render(field());
      await openList();
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
      await waitFor(() => expect(screen.getByRole('option', { name: 'Two' })).toHaveFocus());
      const viewport = document.querySelector('[data-radix-select-viewport]') as HTMLElement;
      const before = screen.getByRole('option', { name: 'Two' }).getBoundingClientRect().top;

      const late = ['A', 'B', 'C'].map((label) => ({ value: label, label }));
      rerender(
        <SelectField
          aria-label="Pick"
          value=""
          onValueChange={vi.fn()}
          options={[...late, ...options]}
        />,
      );

      const two = screen.getByRole('option', { name: 'Two' });
      expect(two).toHaveFocus();
      expect(two.getBoundingClientRect().top).toBe(before);
      expect(viewport.scrollTop).toBe(3 * ROW);
    } finally {
      Element.prototype.getBoundingClientRect = realRect;
    }
  });

  it('opções que chegam depois da focada não rolam nada', async () => {
    fakeLayout();
    try {
      const { rerender } = render(field());
      await openList();
      const viewport = document.querySelector('[data-radix-select-viewport]') as HTMLElement;
      rerender(
        <SelectField
          aria-label="Pick"
          value=""
          onValueChange={vi.fn()}
          options={[...options, { value: 'Z', label: 'Z' }]}
        />,
      );
      expect(screen.getByRole('option', { name: 'One' })).toHaveFocus();
      expect(viewport.scrollTop).toBe(0);
    } finally {
      Element.prototype.getBoundingClientRect = realRect;
    }
  });
});

describe('Select: toque fora da lista', () => {
  /** What a phone sends for a tap: the click lands on whatever is there once the list has closed. */
  function touch(target: Element) {
    fireEvent.pointerDown(document.documentElement, { pointerType: 'touch' });
    fireEvent.pointerUp(document.documentElement, { pointerType: 'touch' });
    fireEvent.mouseDown(target);
    fireEvent.mouseUp(target);
    fireEvent.click(target);
  }

  it('só fecha a lista: o botão que estava embaixo não é acionado, e o próximo toque nele vale', async () => {
    const onClick = vi.fn();
    render(
      <>
        {field()}
        <button onClick={onClick}>Roll</button>
      </>,
    );
    await openList();
    // The layer starts listening for presses outside a tick after it opens
    await new Promise((resolve) => setTimeout(resolve));
    const button = screen.getByText('Roll');

    touch(button);
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onClick).not.toHaveBeenCalled();

    touch(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('a caneta também só fecha a lista', async () => {
    const onClick = vi.fn();
    render(
      <>
        {field()}
        <button onClick={onClick}>Roll</button>
      </>,
    );
    await openList();
    await new Promise((resolve) => setTimeout(resolve));
    fireEvent.pointerDown(document.documentElement, { pointerType: 'pen' });
    fireEvent.click(screen.getByText('Roll'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('um toque sem clique não engole o Enter seguinte num botão', async () => {
    const onClick = vi.fn();
    render(
      <>
        {field()}
        <button onClick={onClick}>Roll</button>
      </>,
    );
    await openList();
    await new Promise((resolve) => setTimeout(resolve));
    fireEvent.pointerDown(document.documentElement, { pointerType: 'touch' });
    fireEvent.keyDown(screen.getByText('Roll'), { key: 'Enter' });
    // What the browser sends for Enter on a button
    fireEvent.click(screen.getByText('Roll'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('um toque que não virou clique (arrastar) não engole o toque seguinte', async () => {
    const onClick = vi.fn();
    render(
      <>
        {field()}
        <button onClick={onClick}>Roll</button>
      </>,
    );
    await openList();
    await new Promise((resolve) => setTimeout(resolve));
    fireEvent.pointerDown(document.documentElement, { pointerType: 'touch' });
    fireEvent.pointerCancel(document.documentElement, { pointerType: 'touch' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    touch(screen.getByText('Roll'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Select: a opção com foco sai da lista aberta', () => {
  it('o foco vai para a opção que ficou no lugar, não para fora da lista', async () => {
    const { rerender } = render(field());
    await openList();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Two' })).toHaveFocus());
    const left = (names: string[]) => (
      <SelectField
        aria-label="Pick"
        value=""
        onValueChange={vi.fn()}
        options={options.filter((option) => names.includes(option.value))}
      />
    );

    rerender(left(['One', 'Three', 'Four']));
    expect(screen.getByRole('option', { name: 'Three' })).toHaveFocus();

    rerender(left(['One']));
    expect(screen.getByRole('option', { name: 'One' })).toHaveFocus();
  });

  it('também quando a que sai é a escolhida, que é a que tem foco ao abrir', async () => {
    const picked = (names: string[]) => (
      <SelectField
        aria-label="Pick"
        value="Two"
        onValueChange={vi.fn()}
        options={options.filter((option) => names.includes(option.value))}
      />
    );
    const { rerender } = render(picked(['One', 'Two', 'Three', 'Four']));
    openAndPress();
    await waitFor(() => expect(screen.getByRole('option', { name: 'Two' })).toHaveFocus());

    rerender(picked(['One', 'Three', 'Four']));
    // Radix answers a selected option that leaves by focusing the list itself, a moment later
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByRole('option', { name: 'Three' })).toHaveFocus();
  });
});
