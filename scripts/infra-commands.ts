export const WORKDIRS = {
  dev: 'database/db-dev',
  test: 'database/db-test',
};

export type InfraStep = { cmd: string; stepName: string };

/**
 * Wipes only this project's local Supabase stacks. `supabase stop --no-backup` removes the
 * stack's containers and its data volumes; nothing else on the machine's Docker is touched.
 */
export const cleanCommands = (): InfraStep[] => [
  { cmd: `npx supabase stop --no-backup --workdir ${WORKDIRS.dev}`, stepName: 'Reset Dev' },
  { cmd: `npx supabase stop --no-backup --workdir ${WORKDIRS.test}`, stepName: 'Reset Test' },
];
