import { flushSync } from 'react-dom';

/**
 * Shows the errors of a form that can't be saved and moves the focus to the first field that has
 * one: in a form taller than the screen, an error out of sight looks like a button that does
 * nothing. `show` sets the state that renders them; flushed, so the fields are already marked.
 */
export function showErrorsAndFocus(form: HTMLFormElement | null, show: () => void) {
  flushSync(show);
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}

/** The fields whose value differs between two versions of a form's draft. */
export function changedFields<Draft extends object>(before: Draft, after: Draft) {
  return (Object.keys(before) as (keyof Draft)[]).filter(
    (key) => comparable(before[key]) !== comparable(after[key]),
  );
}

/** A list (properties, classes) is the same in any order. */
const comparable = (value: unknown) =>
  JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
