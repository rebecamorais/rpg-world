import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { type TargetInput, linkedRef } from './hosted-target';

/**
 * Projects this computer already uses: the ones a checkout of this repository was linked to with the
 * Supabase CLI, and the ones the app's own variables point to. No .env file is read.
 */
function knownRefs(): string[] {
  const git = (...args: string[]) =>
    execFileSync('git', ['rev-parse', '--path-format=absolute', ...args], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
    }).trim();
  // A worktree has its own folder, and the link usually lives in the main checkout
  const roots = new Set([git('--show-toplevel'), dirname(git('--git-common-dir'))]);
  const files = [...roots].flatMap((root) =>
    ['', 'database/db-dev', 'database/db-test'].flatMap((folder) =>
      ['linked-project.json', 'project-ref'].map((name) =>
        join(root, folder, 'supabase/.temp', name),
      ),
    ),
  );
  const refs = files.filter(existsSync).map((file) => linkedRef(readFileSync(file, 'utf8')));
  const fromUrl = /^https:\/\/([a-z0-9]{20})\.supabase\.co/.exec(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  );
  return [...refs, process.env.SUPABASE_PROJECT_ID, fromUrl?.[1]].filter(
    (ref) => !!ref,
  ) as string[];
}

/** The project in the environment, as hosted-target.ts judges it. */
export function readTarget(typedAddress: string): TargetInput {
  const { env } = process;
  return {
    dbUrl: env.NEW_DB_URL ?? '',
    apiUrl: env.SUPABASE_URL ?? '',
    typedAddress,
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    publicKey: env.SUPABASE_ANON_KEY ?? '',
    knownRefs: knownRefs(),
    localStandIn: env.REHEARSAL_LOCAL_STAND_IN === 'yes',
  };
}
