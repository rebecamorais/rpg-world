/*
 * What a person types in a field before React hydrates it is lost: the form never hears of it, and
 * its next draw writes the old value back (#441). An inline script notes the typing on the field
 * itself; when the shared Input and Textarea mount, they hand it to React as an ordinary change.
 */

/** The attribute of the fields that restore early typing; only they are noted. */
export const EARLY_TYPING_ATTRIBUTE = 'data-early-typing';

/** On the field: the text typed (`null`: a password, never copied), or `false` once it mounted. */
const NOTE = '__earlyTyping';

type TextField = (HTMLInputElement | HTMLTextAreaElement) & { [NOTE]?: string | null | false };

/** Runs in the page before React, so it can't use anything from this file. */
export const EARLY_TYPING_SCRIPT = `document.addEventListener('input',function(e){var t=e.target;if(t.hasAttribute('${EARLY_TYPING_ATTRIBUTE}')&&t.${NOTE}!==false&&!/^(checkbox|radio|file|range)$/.test(t.type))t.${NOTE}=t.type==='password'?null:t.value},true)`;

/**
 * Gives React what was typed in the field before it was there to listen, and forgets the note. Call
 * it once the field has mounted. A field nobody typed in is left alone.
 */
export function restoreEarlyTyping(field: TextField): void {
  const typed = field[NOTE];
  field[NOTE] = false;
  if (typed === undefined || typed === false) return;

  const value = typed ?? field.value;
  // Hydration leaves the server's value here: typing that ended where it started changes nothing
  if (value === field.defaultValue) return;

  // React skips an `input` event when the value is the one it last saw, and it has seen the typed
  // one. Writing through the field's own setter (React's) makes it see the old value; writing
  // through the browser's doesn't tell it, so the event is a change.
  const native = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!;
  // Writing moves the caret to the end. E-mail and number fields have none to read (`null`)
  const { selectionStart, selectionEnd, selectionDirection } = field;
  const focused = field === document.activeElement;
  field.value = field.defaultValue;
  native.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  if (focused && selectionStart !== null) {
    // Later: React writes the field again after the event, once it has drawn the new state
    queueMicrotask(() =>
      field.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined),
    );
  }
}
