import { useCallback, useRef, useState } from 'react';

import type { RollRequest } from './roll-request';

type Accepts = (request: RollRequest) => boolean;

/**
 * Whether there are 3D dice ready to show a roll. The dice open and close it themselves, so the
 * rest of the page knows them only through this, and works the same without them.
 */
export function useDiceStage() {
  const [status, setStatus] = useState<'off' | 'ready' | 'unavailable'>('off');
  const current = useRef<Accepts | null>(null);
  const open = useCallback((accepts: Accepts) => {
    current.current = accepts;
    setStatus('ready');
  }, []);
  const close = useCallback((why: 'off' | 'unavailable') => {
    current.current = null;
    setStatus((now) => (now === 'unavailable' ? now : why));
  }, []);
  const accepts = useCallback<Accepts>((request) => current.current?.(request) ?? false, []);
  return { status, open, close, accepts };
}
