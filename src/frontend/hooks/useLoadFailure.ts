import { useEffect, useRef, useState } from 'react';

import { focusIsLost } from '@frontend/hooks/useFocusAfterRemove';

interface Load {
  /** Nothing to show and nothing on its way. */
  failed: boolean;
  /** There is an answer to show. */
  loaded: boolean;
  isFetching: boolean;
  refetch?: () => unknown;
  /** Takes the focus after a retry, which removed the button that had it. */
  onRecover?: () => void;
}

/** The page's h1: where the focus goes when a retry replaced the whole page. */
function focusHeading() {
  // An open dialog keeps the focus inside on its own
  if (document.querySelector('[role="dialog"]')) return;
  const heading = document.querySelector<HTMLElement>('main h1') ?? document.querySelector('h1');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** A load that failed, and its "Try again". A failure with data on screen keeps the data. */
export function useLoadFailure({ failed, loaded, isFetching, refetch, onRecover }: Load) {
  // Kept until an answer arrives: a retry clears the query's error, and the button being pressed
  // would leave the page (and drop the focus) for as long as it takes
  const [stuck, setStuck] = useState(false);
  if (failed && !loaded && !stuck) setStuck(true);
  if (loaded && stuck) setStuck(false);

  const retried = useRef(false);
  const recover = useRef(onRecover);
  useEffect(() => {
    recover.current = onRecover;
  });
  useEffect(() => {
    if (!loaded || !retried.current) return;
    retried.current = false;
    if (focusIsLost()) recover.current?.();
    // Still lost: there was no target, or it can't take it (off on a read-only sheet)
    if (focusIsLost()) focusHeading();
  }, [loaded]);
  // Failed again: data that arrives later on its own (the connection is back) moves no focus
  useEffect(() => {
    if (failed && !isFetching) retried.current = false;
  }, [failed, isFetching]);

  const retry = () => {
    if (isFetching) return;
    retried.current = true;
    void refetch?.();
  };

  return { failed: stuck && !loaded, isFetching, retry };
}
