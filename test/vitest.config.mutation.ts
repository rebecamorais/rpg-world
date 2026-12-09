import { defineConfig } from 'vitest/config';

import { TEST_EXCLUDE } from './vitest.config.unit';

// Used by Stryker (stryker.config.mjs): only the Node unit tests next to the mutated code (domain,
// use cases, D&D rules, the Battle's browser storage); Stryker's runner doesn't handle the node/dom projects split. The one place
// where a folder picks tests: the others (root, app, scripts) don't reach the mutated code, and some
// read files the sandbox leaves out (database/).
// Paths are relative to the working directory on purpose: Stryker runs from a sandbox copy, and
// a root derived from import.meta.dirname would point back at the real (unmutated) sources.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    include: [
      'src/backend/**/*.unit.test.ts',
      'shared/**/*.unit.test.ts',
      // The Battle's history and roll target (#366): Node tests, with their own storage
      'src/frontend/lib/rolls/*.unit.test.ts',
    ],
    exclude: TEST_EXCLUDE,
    environment: 'node',
    globals: true,
    setupFiles: ['./test/setup-unit.ts'],
  },
});
