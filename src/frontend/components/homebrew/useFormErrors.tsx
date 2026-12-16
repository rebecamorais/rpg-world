import { useRef, useState } from 'react';

import { flushSync } from 'react-dom';

/**
 * What a homebrew form does when it can't be saved: shows the errors and moves the focus to the
 * first field that has one (in a form taller than the screen, an error out of sight looks like a
 * button that does nothing). The field is described by its error, so the focus reads it.
 *
 * Enter in the field that is wrong doesn't move the focus, and nothing would be read: only then
 * `announcement` says that field's error, again on each try.
 */
export function useFormErrors() {
  const formRef = useRef<HTMLFormElement>(null);
  const [said, setSaid] = useState({ text: '', attempt: 0 });

  /** `show` sets the state that renders the errors; flushed, so the fields are already marked. */
  const showErrors = (show: () => void) => {
    flushSync(show);
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const stayed = !!first && first === document.activeElement;
    // The error comes last in the description, after the field's hint
    const errorId = first?.getAttribute('aria-describedby')?.split(' ').at(-1);
    const text = (stayed && errorId && document.getElementById(errorId)?.textContent) || '';
    setSaid(({ attempt }) => ({ text, attempt: attempt + 1 }));
    first?.focus();
  };

  const announcement = said.text ? (
    // A new element each time: the same text in the same one is not read again
    <p key={said.attempt} role="alert" className="sr-only">
      {said.text}
    </p>
  ) : null;

  /** Once the person types, what was said may no longer be true. */
  const clearAnnouncement = () => {
    if (said.text) setSaid((current) => ({ ...current, text: '' }));
  };

  return { formRef, showErrors, announcement, clearAnnouncement };
}
