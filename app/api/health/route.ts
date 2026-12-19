import { NextResponse, connection } from 'next/server';

import 'server-only';

import {
  CheckHealthUseCase,
  HealthFailure,
} from '@backend/shared/application/check-health.use-case';
import { SupabaseDatabaseProbe } from '@backend/shared/infrastructure/repositories/supabase-database-probe';

import { SupabaseFactory } from '@lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

async function check(): Promise<HealthFailure[]> {
  try {
    const { failures } = await new CheckHealthUseCase([
      new SupabaseDatabaseProbe(SupabaseFactory.createAdmin()),
    ]).execute();
    return failures;
  } catch (error) {
    // Missing Supabase settings: down all the same
    return [{ probe: 'setup', reason: error }];
  }
}

/**
 * For an uptime monitor (docs/suporte/manutencao.md): 200 when the database answers, 503
 * otherwise. Public, and outside the proxy (its matcher skips /api), so
 * maintenance mode doesn't hide it. The body never says what failed; the server log does.
 */
export async function GET() {
  // Every call checks again: never prerendered
  await connection();

  const failures = await check();
  if (failures.length > 0) {
    console.error('Health check failed:', failures);
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ status: 'ok' }, { headers: NO_STORE });
}
