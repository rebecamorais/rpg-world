import path from 'path';
import { configDefaults, defineConfig } from 'vitest/config';

// Tests are picked by suffix, wherever they live: `.unit.test`, `.integration.test`, `.e2e.test`.
// `.claude/` holds the worktrees, whose copies of the tests must not run from the main checkout.
export const TEST_EXCLUDE = [
  ...configDefaults.exclude,
  '.claude/**',
  '.stryker-tmp/**',
  '.next*/**',
];

const root = path.resolve(import.meta.dirname, '../');

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [],
  test: {
    root,
    globals: true,
    // next-intl's ESM imports `next/server` without an extension, which only a bundler resolves
    server: { deps: { inline: ['next-intl'] } },
    coverage: {
      provider: 'v8',
      include: ['app/**', 'src/**', 'shared/**', 'lib/**', 'proxy.ts', 'instrumentation.ts'],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/*.d.ts',
        'lib/types/**',
        // Supabase adapters tested only by the integration suite (real database), which this
        // report doesn't measure: counted here they show 0% and hide the real gaps. A file that
        // gets its own unit test leaves this list.
        'src/backend/contexts/characters/infrastructure/repositories/supabase-character-spell.repository.ts',
        'src/backend/contexts/combat/infrastructure/supabase-combat.repository.ts',
        'src/backend/contexts/feedback/infrastructure/repositories/supabase-feedback-repository.ts',
        'src/backend/contexts/lore/infrastructure/repositories/supabase-lore.repository.ts',
        'src/backend/contexts/parties/infrastructure/supabase-party.repository.ts',
        'src/backend/contexts/users/infrastructure/repositories/supabase-account-deletion.repository.ts',
        'src/backend/shared/infrastructure/repositories/supabase-orphan-avatar-finder.ts',
      ],
      reporter: ['text-summary', 'html'],
      // Floor about 2 points under the current numbers: CI fails if coverage drops. Raise it as it
      // grows. Measured on 2026-12-04: lines 87.2, statements 86.6, functions 83.2, branches 85.3.
      thresholds: { lines: 85, statements: 84, functions: 81, branches: 83 },
    },
    // `.ts` tests run in Node; `.tsx` tests (hooks, contexts, components) run in jsdom.
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['**/*.unit.test.ts'],
          exclude: TEST_EXCLUDE,
          environment: 'node',
          setupFiles: [path.resolve(import.meta.dirname, './setup-unit.ts')],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: ['**/*.unit.test.tsx'],
          exclude: TEST_EXCLUDE,
          environment: 'jsdom',
          setupFiles: [path.resolve(import.meta.dirname, './setup-dom.ts')],
        },
      },
    ],
  },
});
