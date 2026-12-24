import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';

import { restoreEarlyTyping } from '@frontend/lib/early-typing';

/**
 * The ref of a text field that keeps what was typed before it hydrated (see `early-typing.ts`).
 * `forwarded` is the ref the field was given, which still receives the element.
 */
export function useEarlyTyping<T extends HTMLInputElement | HTMLTextAreaElement>(
  forwarded: Ref<T> | undefined,
) {
  const field = useRef<T>(null);
  useImperativeHandle(forwarded, () => field.current as T, []);
  useEffect(() => {
    if (field.current) restoreEarlyTyping(field.current);
  }, []);
  return field;
}
