'use client';

import { useEffect } from 'react';

import { browserStorage, clearRollStorage, historyKey } from '@frontend/lib/rolls/roll-history';

/**
 * The demo's local rolls never outlive the visit: if the demo was left without unmounting (a tab
 * closed), the signed-in app clears them when it opens.
 */
export function DemoRollsCleanup() {
  useEffect(() => clearRollStorage(browserStorage, [historyKey(null)]), []);
  return null;
}
