import 'server-only';

import { checkMaintenanceStore } from '@shared/flags';

import { HealthProbe } from '../../application/check-health.use-case';

/** The Global Config store behind the maintenance flag (shared/flags.ts). */
export class MaintenanceFlagStoreProbe implements HealthProbe {
  readonly name = 'flag-store';

  check(): Promise<void> {
    return checkMaintenanceStore();
  }
}
