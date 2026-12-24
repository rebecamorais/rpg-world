import { act, useState } from 'react';

import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages } from '@tests/helpers/render';
import { NextIntlClientProvider } from 'next-intl';
import { type Root, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { useForm } from 'react-hook-form';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Form, FormControl, FormField, FormItem } from '@frontend/components/ui/form';
import { Input } from '@frontend/components/ui/input';
import { NumberInput } from '@frontend/components/ui/number-input';
import { Textarea } from '@frontend/components/ui/textarea';

import { EARLY_TYPING_SCRIPT } from './early-typing';

/* The server's HTML, typed in before React hydrates it: the app's own order of events */

let root: Root | undefined;
let container: HTMLElement;

// The document keeps the listener, as the page does
beforeAll(() => {
  new Function(EARLY_TYPING_SCRIPT)();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(() => {
  act(() => root?.unmount());
  container.remove();
});

function serve(element: React.ReactElement) {
  container = document.createElement('div');
  container.innerHTML = renderToString(element);
  document.body.append(container);
  return <T extends Element = HTMLInputElement>(selector: string) =>
    container.querySelector(selector) as unknown as T;
}

function hydrate(element: React.ReactElement) {
  const errors = vi.fn();
  act(() => {
    root = hydrateRoot(container, element, { onRecoverableError: errors });
  });
  return errors;
}

const type = (field: Element, value: string) => fireEvent.input(field, { target: { value } });

describe('early typing', () => {
  it.each([
    ['an empty field', '', '15'],
    ['a field with a value', '10', '15'],
    ['a field cleared by the person', '10', ''],
  ])('reaches a controlled input: %s', (_, served, typed) => {
    const onChange = vi.fn();
    const element = <Input value={served} onChange={(e) => onChange(e.target.value)} />;
    const field = serve(element);
    type(field('input'), typed);

    const errors = hydrate(element);

    expect(onChange).toHaveBeenCalledExactlyOnceWith(typed);
    expect(errors).not.toHaveBeenCalled();
  });

  it('reaches a controlled textarea, which hydration itself overwrites', () => {
    const onChange = vi.fn();
    const element = <Textarea value="old" onChange={(e) => onChange(e.target.value)} />;
    const field = serve(element);
    type(field('textarea'), 'typed early');

    hydrate(element);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('typed early');
  });

  it('reaches react-hook-form through FormField, a typed password included', async () => {
    let values: () => unknown = () => null;
    function LoginLike() {
      const form = useForm({ defaultValues: { email: '', password: '' } });
      values = form.getValues;
      return (
        <Form {...form}>
          {(['email', 'password'] as const).map((name) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input type={name} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
          ))}
        </Form>
      );
    }
    const field = serve(<LoginLike />);
    await userEvent.type(field('[type="email"]'), 'a@example.com');
    await userEvent.type(field('[type="password"]'), 'secret');

    hydrate(<LoginLike />);

    expect(values()).toEqual({ email: 'a@example.com', password: 'secret' });
    expect(field('[type="email"]').value).toBe('a@example.com');
    expect(field('[type="password"]').value).toBe('secret');
  });

  it('reaches a registered field and still gives the element to the given ref', () => {
    let values: () => unknown = () => null;
    const forwarded = vi.fn();
    function Registered() {
      const form = useForm({ defaultValues: { name: '' } });
      values = form.getValues;
      return (
        <form>
          <Input ref={forwarded} />
          <Input id="name" {...form.register('name')} />
        </form>
      );
    }
    const field = serve(<Registered />);
    type(field('#name'), 'Ana');

    hydrate(<Registered />);

    expect(values()).toEqual({ name: 'Ana' });
    expect(field('#name').value).toBe('Ana');
    expect(forwarded).toHaveBeenCalledWith(expect.any(HTMLInputElement));
  });

  // "1,000" is what the server shows; a backspace leaves "1,00", which reads as 1
  it('does not turn an early edit of a grouped number into another number', () => {
    const onValueChange = vi.fn();
    const element = (
      <NextIntlClientProvider locale="en" messages={messages}>
        <NumberInput grouped value={1000} onValueChange={onValueChange} />
      </NextIntlClientProvider>
    );
    const field = serve(element);
    expect(field('input').value).toBe('1,000');
    type(field('input'), '1,00');

    hydrate(element);

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each(['input', 'textarea'] as const)('keeps the caret of the focused %s', async (tag) => {
    const Field = tag === 'input' ? Input : Textarea;
    function Controlled() {
      const [value, setValue] = useState('');
      return <Field value={value} onChange={(e) => setValue(e.target.value)} />;
    }
    const field = serve(<Controlled />);
    const element = field<HTMLInputElement>(tag);
    element.focus();
    type(element, 'Gandalf');
    element.setSelectionRange(2, 4);

    hydrate(<Controlled />);
    await act(async () => {});

    expect(element.value).toBe('Gandalf');
    expect([element.selectionStart, element.selectionEnd]).toEqual([2, 4]);
  });

  it('never copies a password, and still gives it to the form', () => {
    const onChange = vi.fn();
    const element = <Input type="password" value="" onChange={(e) => onChange(e.target.value)} />;
    const field = serve(element);
    type(field('input'), 'secret');
    expect(field('input')).toHaveProperty('__earlyTyping', null);

    hydrate(element);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('secret');
  });

  it('keeps nothing once the field has mounted', () => {
    const element = <Input defaultValue="" />;
    const field = serve(element);
    type(field('input'), 'early');

    hydrate(element);
    type(field('input'), 'later');

    expect(field('input')).toHaveProperty('__earlyTyping', false);
  });

  it('leaves alone what the person did not type in, even if the browser changed it', () => {
    const onChange = vi.fn();
    const element = <Input value="10" onChange={onChange} />;
    const field = serve(element);
    field('input').value = 'restored by the browser';

    hydrate(element);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores fields that are not the shared ones', () => {
    const field = serve(<input defaultValue="" />);
    type(field('input'), 'early');

    expect(field('input')).not.toHaveProperty('__earlyTyping');
  });
});
