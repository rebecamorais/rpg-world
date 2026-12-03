import { SupabaseClient } from '@supabase/supabase-js';
import 'server-only';

import { Database } from '@lib/types/database';

import { HealthProbe } from '../../application/check-health.use-case';

/**
 * A real query on a real table: catches a paused project or a database that is down, not only an
 * API gateway that answers. HEAD with one row asks Postgres for nothing but whether it can read.
 * Needs the service role: the public key has no grant on any table.
 */
export class SupabaseDatabaseProbe implements HealthProbe {
  // Not just database: that word is a game icon, and scripts/game-icons.ts would add it to the sprite
  readonly name = 'supabase-database';

  constructor(private readonly adminClient: SupabaseClient<Database>) {}

  async check(): Promise<void> {
    const { error } = await this.adminClient.from('profile').select('id', { head: true }).limit(1);

    if (error) {
      throw new Error(`Database check failed: ${error.message}`);
    }
  }
}
