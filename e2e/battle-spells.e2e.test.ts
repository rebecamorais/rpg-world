import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { adminClient } from './support/supabase';

// The Battle's spells (#400), with the real roll route: the server rolls the spell attack from
// the saved sheet; the save DC and the slots are shown, nothing is spent.

const FIRE_BOLT = 'dnd5e:srd-5.1:spell:fire-bolt';
const MAGIC_MISSILE = 'dnd5e:srd-5.1:spell:magic-missile';
const SHIELD = 'dnd5e:srd-5.1:spell:shield';
const SCORCHING_RAY = 'dnd5e:srd-5.1:spell:scorching-ray';

/**
 * A level 5 wizard (2014, INT 16) with a cantrip, a prepared spell and one not prepared at level 1,
 * and a prepared level 2 spell with every level 2 slot used.
 */
async function wizard(page: Page): Promise<string> {
  const id = await createCharacter(page, 'Lyra');
  const admin = adminClient();
  const { data, error } = await admin
    .from('characters')
    .select('system_data')
    .eq('id', id)
    .single();
  if (error) throw error;
  const updated = await admin
    .from('characters')
    .update({
      level: 5,
      attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 },
      system_data: {
        ...(data.system_data as Record<string, unknown>),
        class: 'Wizard',
        edition: '2014',
        spellcastingSystem: 'slots',
        spellSlots: { '1': { max: 4, used: 1 }, '2': { max: 3, used: 3 } },
      },
    })
    .eq('id', id);
  if (updated.error) throw updated.error;
  const learned = await admin.from('character_spells').insert([
    { character_id: id, spell_ref: FIRE_BOLT, is_prepared: false },
    { character_id: id, spell_ref: MAGIC_MISSILE, is_prepared: true },
    { character_id: id, spell_ref: SHIELD, is_prepared: false },
    { character_id: id, spell_ref: SCORCHING_RAY, is_prepared: true },
  ]);
  if (learned.error) throw learned.error;
  return id;
}

async function openSpells(page: Page, id: string) {
  await page.goto(characterUrl(id, '/battle'));
  await hydrated(page.getByRole('button', { name: /^Initiative / }));
  await page.getByRole('tab', { name: 'Spells', exact: true }).click();
  return page.getByTestId('battle-spells');
}

test.describe('magias na Batalha (#400)', () => {
  test('ataque de magia pelo servidor: +6 (INT 3 + prof 3), CD 14, espaços sem gastar', async ({
    page,
    user: _,
  }) => {
    const id = await wizard(page);
    const spells = await openSpells(page, id);

    await expect(spells.getByText('Intelligence')).toBeVisible();
    await expect(spells.getByText('14', { exact: true })).toBeVisible();
    await expect(spells.getByText('3 of 4 slots left')).toBeVisible();
    await expect(spells.getByText('0 of 3 slots left')).toBeVisible();
    // A levelled spell not marked prepared waits behind the fold
    await expect(spells.getByText('Shield')).toBeHidden();
    await spells.getByText('Not prepared (1)').click();
    await expect(spells.getByText('Shield')).toBeVisible();

    const fireBolt = spells.getByRole('listitem').filter({ hasText: 'Fire Bolt' });
    const rolled = page.waitForResponse(
      (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST',
    );
    await fireBolt.getByRole('button', { name: /^Spell attack \+6/ }).click();
    const response = await rolled;
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      target: 'self',
      what: `spell:${FIRE_BOLT}:attack`,
      type: 'attack',
      label: 'Fire Bolt',
    });
    const tags = (body.parts as { kind: string; tag?: string; value?: number }[])
      .filter((part) => part.kind === 'tag')
      .map((part) => `${part.tag} ${part.value}`);
    expect(tags).toEqual(['INT 3', 'PROF 3']);
    await expect(page.getByTestId('roll-result').getByTestId('roll-total')).toHaveText(
      String(body.displayTotal),
    );
    await expect(page.getByTestId('roll-announcer')).toHaveText(
      // The die is real: one roll in 20 is a critical hit, and the message says so
      `Spell attack: Fire Bolt: ${body.displayTotal}${body.markers?.critical ? '. Critical hit' : ''}`,
    );

    // Nothing was spent: the slots after a reload are the ones saved
    const again = await openSpells(page, id);
    await expect(again.getByText('3 of 4 slots left')).toBeVisible();
  });

  test('ficha: ataque manual vence no servidor, e voltar ao automático apaga só ele (FICHA-11)', async ({
    page,
    user: _,
  }) => {
    const id = await wizard(page);
    const attack = page.getByRole('textbox', { name: 'Spell attack', exact: true });
    const dc = page.getByRole('textbox', { name: 'Save DC', exact: true });
    const follow = page.getByRole('button', { name: 'Go back to automatic: Spell attack' });
    const save = async () => {
      await page.keyboard.press('ControlOrMeta+s');
      await expect(page.getByText('Unsaved changes')).toHaveCount(0);
    };
    const rolledParts = async (bonus: string) => {
      const spells = await openSpells(page, id);
      const rolled = page.waitForResponse(
        (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST',
      );
      await spells
        .getByRole('listitem')
        .filter({ hasText: 'Fire Bolt' })
        .getByRole('button', { name: `Spell attack ${bonus}` })
        .click();
      const { parts } = (await (await rolled).json()) as {
        parts: { tag?: string; value: number }[];
      };
      return parts.flatMap(({ tag, value }) => (tag ? [`${tag} ${value}`] : []));
    };

    await page.goto(characterUrl(id));
    await hydrated(attack);
    await expect(attack).toHaveValue('+6');
    await attack.fill('9');
    await dc.fill('17');
    await save();
    expect(await rolledParts('+9')).toEqual(['SPELL_ATTACK 9']);

    await page.goto(characterUrl(id));
    await hydrated(attack);
    await expect(attack).toHaveValue('+9');
    await follow.click();
    // The focus stays on the field, and a focused field shows the plain number
    await expect(attack).toBeFocused();
    await expect(attack).toHaveValue('6');
    await save();
    await page.reload();
    await hydrated(attack);
    await expect(attack).toHaveValue('+6');
    await expect(dc).toHaveValue('17');
    expect(await rolledParts('+6')).toEqual(['INT 3', 'PROF 3']);
  });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 390, height: 844 },
  ]) {
    test(`no celular (${viewport.width}): grupos cabem, a magia rola, sem rolagem lateral`, async ({
      page,
      user: _,
    }) => {
      await page.setViewportSize(viewport);
      const id = await wizard(page);
      const spells = await openSpells(page, id);
      const tab = page.getByRole('tab', { name: 'Spells', exact: true });
      await expect(tab).toBeInViewport();

      const fireBolt = spells.getByRole('listitem').filter({ hasText: 'Fire Bolt' });
      const button = fireBolt.getByRole('button', { name: /^Spell attack \+6/ });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();
      const box = await button.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await button.click();
      await expect(page.getByTestId('roll-announcer')).toHaveText(
        /^Spell attack: Fire Bolt: \d+(\. Critical hit)?$/,
      );

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
