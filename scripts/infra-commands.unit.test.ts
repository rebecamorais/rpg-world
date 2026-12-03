import { describe, expect, it } from 'vitest';

import { WORKDIRS, cleanCommands } from './infra-commands';

describe('cleanCommands', () => {
  it('stops each local Supabase stack and deletes only its volumes', () => {
    const commands = cleanCommands().map(({ cmd }) => cmd);

    expect(commands).toEqual([
      `npx supabase stop --no-backup --workdir ${WORKDIRS.dev}`,
      `npx supabase stop --no-backup --workdir ${WORKDIRS.test}`,
    ]);
  });

  it('never prunes Docker resources outside this project', () => {
    for (const { cmd } of cleanCommands()) {
      expect(cmd).not.toMatch(/docker\s+(system|volume|container|image)\s+prune/);
    }
  });
});
