import { defineConfig } from 'vitest/config';

import { TEST_EXCLUDE } from './vitest.config.unit';

// Used by Stryker (stryker.config.mjs): the Node unit tests (`.unit.test.ts`); Stryker's runner
// doesn't handle the node/dom projects split. With perTest coverage each mutant still runs only
// the tests that reach it.
// Paths are relative to the working directory on purpose: Stryker runs from a sandbox copy, and
// a root derived from import.meta.dirname would point back at the real (unmutated) sources.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: ['**/*.unit.test.ts'],
    exclude: TEST_EXCLUDE,
    environment: 'node',
    globals: true,
    setupFiles: ['./test/setup-unit.ts'],
  },
});
