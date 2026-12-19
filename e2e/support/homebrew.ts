import type { Page } from '@playwright/test';

import { expect } from './fixtures';
import { adminClient } from './supabase';

/**
 * A homebrew weapon ("Cracked Blade") and spell ("Cracked Ribbon") on the sheet of a Wizard, whose
 * saved data was then damaged by a write that skipped the app: the app shows what it can read and
 * says the rest was left out.
 */
export async function damagedHomebrew(page: Page, userId: string, characterId: string) {
  const ok = async (response: Promise<import('@playwright/test').APIResponse>) => {
    const res = await response;
    expect(res.ok(), `${res.url()}: ${res.status()} ${await res.text()}`).toBe(true);
    return res;
  };
  await ok(
    page.request.put(`/api/characters/${characterId}`, {
      data: { updates: { class: 'Wizard', edition: '2014' } },
    }),
  );
  const item = await ok(
    page.request.post('/api/homebrew/items', {
      data: { name: 'Cracked Blade', edition: '2014', category: 'gear' },
    }),
  );
  const spell = await ok(
    page.request.post('/api/homebrew/spells', {
      data: {
        name: 'Cracked Ribbon',
        edition: '2014',
        level: 0,
        school: 'illusion',
        classes: ['wizard'],
        components: ['V'],
        castingTime: 'action',
        castingValue: 1,
        rangeUnit: 'self',
        durationUnit: 'instantaneous',
        concentration: false,
        ritual: false,
        description: 'A ribbon of light.',
      },
    }),
  );
  const inventory = await (
    await ok(page.request.get(`/api/characters/${characterId}/inventory`))
  ).json();
  const backpack = inventory.containers.find((c: { kind: string }) => c.kind === 'backpack');
  await ok(
    page.request.post(`/api/characters/${characterId}/inventory/items`, {
      data: { ref: (await item.json()).key, containerId: backpack.id, quantity: 1 },
    }),
  );
  await ok(
    page.request.post(`/api/characters/${characterId}/spells`, {
      data: { id: (await spell.json()).id, action: 'learn' },
    }),
  );

  const { data: entries } = await adminClient()
    .from('homebrew_entries')
    .select('id, data')
    .eq('owner_id', userId)
    .throwOnError();
  for (const { id, data } of entries ?? []) {
    await adminClient()
      .from('homebrew_entries')
      .update({ data: { ...(data as object), description: 7 } })
      .eq('id', id)
      .throwOnError();
  }
}
