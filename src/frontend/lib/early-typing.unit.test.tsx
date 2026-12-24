import { act } from 'react';

import { fireEvent } from '@testing-library/react';
import { type Root, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { useForm } from 'react-hook-form';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Input } from '@frontend/components/ui/input';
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

  it('reaches react-hook-form, registered fields and passwords included', () => {
    let values: () => unknown = () => null;
    const forwarded = vi.fn();
    function Form() {
      const form = useForm({ defaultValues: { email: '', password: '' } });
      values = form.getValues;
      return (
        <form>
          <Input type="email" ref={forwarded} />
          <Input type="email" id="email" {...form.register('email')} />
          <Input type="password" id="password" {...form.register('password')} />
        </form>
      );
    }
    const field = serve(<Form />);
    type(field('#email'), 'a@example.com');

    hydrate(<Form />);

    expect(values()).toEqual({ email: 'a@example.com', password: '' });
    expect(field('#email').value).toBe('a@example.com');
    expect(forwarded).toHaveBeenCalledWith(expect.any(HTMLInputElement));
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
