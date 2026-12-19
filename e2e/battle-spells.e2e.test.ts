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

/** A sheet of `edition`'s `className` at `level`, with these spells prepared. */
async function caster(
  page: Page,
  {
    name,
    className,
    edition,
    level,
    attributes,
    spellSlots,
    spells,
  }: {
    name: string;
    className: string;
    edition: '2014' | '2024';
    level: number;
    attributes: Record<string, number>;
    spellSlots: Record<string, { max: number; used: number }>;
    spells: string[];
  },
): Promise<string> {
  const id = await createCharacter(page, name);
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
      level,
      attributes,
      system_data: {
        ...(data.system_data as Record<string, unknown>),
        class: className,
        edition,
        spellcastingSystem: 'slots',
        spellSlots,
      },
    })
    .eq('id', id);
  if (updated.error) throw updated.error;
  const learned = await admin
    .from('character_spells')
    .insert(spells.map((ref) => ({ character_id: id, spell_ref: ref, is_prepared: true })));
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
    const follow = page.getByRole('button', { name: 'Use automatic (+6): Spell attack' });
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
    await expect(attack).toHaveValue('+6');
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

  test.describe('dano, cura e CD pelos dados da magia (M5 da R401)', () => {
    const GUIDING_BOLT = 'dnd5e:srd-5.1:spell:guiding-bolt';
    const HOLD_PERSON = 'dnd5e:srd-5.1:spell:hold-person';
    const CURE_WOUNDS = 'dnd5e:srd-5.2:spell:cure-wounds';
    const rolled = (page: Page) =>
      page.waitForResponse(
        (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST',
      );
    const diceOf = (body: {
      parts: { kind: string; count?: number; faces?: number; tag?: string; value?: number }[];
    }) =>
      body.parts.map((part) =>
        part.kind === 'dice' ? `${part.count}d${part.faces}` : `${part.tag ?? 'n'} ${part.value}`,
      );

    /** A level 5 wizard (2014, INT 16) with slots up to level 3, none used. */
    const wizard5 = (page: Page) =>
      caster(page, {
        name: 'Ilse',
        className: 'Wizard',
        edition: '2014',
        level: 5,
        attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 },
        spellSlots: {
          '1': { max: 4, used: 0 },
          '2': { max: 3, used: 0 },
          '3': { max: 2, used: 0 },
        },
        spells: [FIRE_BOLT, GUIDING_BOLT, HOLD_PERSON, SHIELD],
      });

    test('2014: dano num espaço maior, truque no nível 5, CD da salvaguarda e magia sem dados', async ({
      page,
      user: _,
    }) => {
      const id = await wizard5(page);
      const spells = await openSpells(page, id);

      // Guiding Bolt at a level 3 slot: 4d6 + 2d6 (SRD 5.1 p. 147), rolled by the server
      const bolt = spells.getByRole('listitem').filter({ hasText: 'Guiding Bolt' });
      await expect(bolt.getByRole('button', { name: /^Radiant damage 4d6,/ })).toBeVisible();
      await bolt.getByRole('combobox', { name: 'Slot level' }).click();
      await page.getByRole('option', { name: 'Level 3' }).click();
      const boltRoll = rolled(page);
      await bolt.getByRole('button', { name: /^Radiant damage 6d6,/ }).click();
      const boltBody = await (await boltRoll).json();
      expect(boltBody).toMatchObject({
        what: `spell:${GUIDING_BOLT}:damage:0:3`,
        type: 'damage',
        label: 'Guiding Bolt',
      });
      expect(diceOf(boltBody)).toEqual(['6d6']);
      await expect(page.getByTestId('roll-announcer')).toHaveText(
        `Damage: Guiding Bolt, level 3: ${boltBody.displayTotal}`,
      );

      // Fire Bolt at character level 5: 2d10, no slot to pick
      const fireBolt = spells.getByRole('listitem').filter({ hasText: 'Fire Bolt' });
      await expect(fireBolt.getByText('At character level 5')).toBeVisible();
      await expect(fireBolt.getByRole('combobox')).toHaveCount(0);
      const fireRoll = rolled(page);
      await fireBolt.getByRole('button', { name: /^Fire damage 2d10,/ }).click();
      expect(diceOf(await (await fireRoll).json())).toEqual(['2d10']);

      // Hold Person: the DC, the ability and what a success does; nothing to roll
      const hold = spells.getByRole('listitem').filter({ hasText: 'Hold Person' });
      await expect(hold.getByText('DC 14, Wisdom save, nothing on a success')).toBeVisible();
      await expect(hold.getByRole('button')).toHaveCount(0);
      await hold.getByText('Spell text').click();
      await expect(
        hold.getByText(/^Choose a humanoid that you can see within range/),
      ).toBeVisible();

      // Shield has no mechanics: the spell attack as before, and the rest in Dice
      const shield = spells.getByRole('listitem').filter({ hasText: 'Shield' });
      await expect(
        shield.getByText('No damage, healing or save in this spell’s data', { exact: false }),
      ).toBeVisible();
      await expect(shield.getByRole('button', { name: /^Spell attack \+6/ })).toBeVisible();

      // Rolling spent nothing: the slots after a reload are the ones saved
      const again = await openSpells(page, id);
      await expect(again.getByText('4 of 4 slots left')).toBeVisible();
    });

    test('2024: a cura soma a Sabedoria da clériga, pelo servidor', async ({ page, user: _ }) => {
      const id = await caster(page, {
        name: 'Odila',
        className: 'Cleric',
        edition: '2024',
        level: 3,
        attributes: { STR: 10, DEX: 10, CON: 12, INT: 10, WIS: 16, CHA: 10 },
        spellSlots: { '1': { max: 4, used: 0 }, '2': { max: 2, used: 0 } },
        spells: [CURE_WOUNDS],
      });
      const spells = await openSpells(page, id);
      const cure = spells.getByRole('listitem').filter({ hasText: 'Cure Wounds' });
      // SRD 5.2.1: 2d8 + the spellcasting modifier, +2d8 per slot level above 1
      await expect(cure.getByRole('button', { name: /^Spell attack/ })).toHaveCount(0);
      await cure.getByRole('combobox', { name: 'Slot level' }).click();
      await page.getByRole('option', { name: 'Level 2' }).click();
      const roll = rolled(page);
      await cure.getByRole('button', { name: /^Healing 4d8\+3,/ }).click();
      const body = await (await roll).json();
      expect(body).toMatchObject({ what: `spell:${CURE_WOUNDS}:healing:0:2`, type: 'damage' });
      expect(diceOf(body)).toEqual(['4d8', 'WIS 3']);
      await expect(page.getByTestId('roll-announcer')).toHaveText(
        `Healing: Cure Wounds, level 2: ${body.displayTotal}`,
      );
    });
  });
});
