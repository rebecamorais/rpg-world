// Mutation testing (npm run test:mutation): Stryker changes the code on purpose (flips
// conditions, removes calls...) and checks that some test fails. Coverage only shows that a
// line ran; a surviving mutant shows an assertion that is missing. In CI on every PR through
// npm run test:mutation:check, which compares each module with test/mutation-baseline.json.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  // The Vitest runner activates mutants under Vitest 5 since 10.1 (before, every mutant
  // "survived"). With perTest coverage each mutant runs only the tests that reach it (about 7
  // instead of the whole suite), and a mutant no test reaches is reported as "no coverage".
  // Measured on 2026-12-03 (#305): 2,149 mutants in about 1.5 minutes.
  testRunner: 'vitest',
  vitest: { configFile: 'test/vitest.config.mutation.ts' },
  coverageAnalysis: 'perTest',
  // The rules of the game: domain, use cases and the D&D rules that have their own tests.
  // npm run test:mutation:baseline rewrites the score per module in test/mutation-baseline.json
  mutate: [
    'src/backend/contexts/*/domain/**/*.ts',
    'src/backend/contexts/*/application/**/*.ts',
    // The armor a generic magic armor is made of, composed per inventory entry (AC-M)
    'src/backend/contexts/items/dnd5e/armor-base.ts',
    'shared/systems/dnd5e/actions/weapon-bases.ts',
    'shared/systems/dnd5e/armor-bases.ts',
    'shared/systems/dnd5e/armor-class.ts',
    'shared/systems/dnd5e/calculations.ts',
    'shared/systems/dnd5e/class-progression.ts',
    'shared/systems/dnd5e/class-resources.ts',
    'shared/systems/dnd5e/coins.ts',
    'shared/systems/dnd5e/hit-dice.ts',
    'shared/systems/dnd5e/hit-points.ts',
    'shared/systems/dnd5e/pact-slots.ts',
    'shared/systems/dnd5e/sheet-armor-class.ts',
    // The dice engine and the D&D roll rules (#363)
    'shared/dice/**/*.ts',
    'shared/systems/dnd5e/dice/**/*.ts',
    // The Battle's history and roll target, in the browser (#366)
    'src/frontend/lib/rolls/roll-history.ts',
    'src/frontend/lib/rolls/roll-target.ts',
    '!**/*.test.ts',
    '!**/*.repo.ts',
  ],
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  // Keep the sandbox copy small: builds, local tooling and the database stacks aren't needed
  ignorePatterns: [
    '.codegraph',
    '.next',
    '.next-e2e',
    'database',
    'coverage',
    'reports',
    'playwright-report',
    'test-results',
    'e2e',
  ],
  concurrency: 4,
  thresholds: { high: 80, low: 60, break: null },
};

export default config;
