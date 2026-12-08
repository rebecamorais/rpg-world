// These snapshots pin what the four content catalogs return across the R2 refactor.
// When the content changes on purpose (an `npm run content:*` import), update with `-u`.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import type { Edition } from '@shared/systems/dnd5e/content/editions';

import { getClassCatalog } from './classes/infrastructure/srd-classes';
import { getConditionCatalog } from './conditions/infrastructure/srd-conditions';
import { getItemCatalog } from './items/infrastructure/srd-items';
import { getSpellCatalog } from './spells/infrastructure/srd-spells';

vi.mock('server-only', () => ({}));

const LOCALES = ['en', 'pt', 'es', 'sv', 'pt_BR', '__proto__', undefined];

const pin = (value: unknown) => ({
  count: Array.isArray(value) ? value.length : value === null ? 0 : 1,
  sha256: createHash('sha256')
    .update(JSON.stringify(value) ?? 'undefined')
    .digest('hex'),
});

const readIds = (source: string): string[] =>
  (
    JSON.parse(
      readFileSync(join(process.cwd(), 'content/dnd5e', source, 'classes.json'), 'utf8'),
    ) as { id: string }[]
  ).map((c) => c.id);

const SPELL_KEYS = [
  'dnd5e:srd-5.1:spell:fireball',
  'dnd5e:srd-5.2:spell:fireball',
  'dnd5e:srd-5.1:spell:acid-arrow',
  'dnd5e:srd-5.1:item:dagger',
  'x',
  '',
];
const ITEM_KEYS = [
  'dnd5e:srd-5.1:item:dagger',
  'dnd5e:srd-5.2:item:dagger',
  'dnd5e:srd-5.2:item:acid',
  'dnd5e:srd-5.1:spell:fireball',
  'x',
  '',
];

describe('content catalog characterization', () => {
  it('spells', async () => {
    const c = getSpellCatalog();
    const out: Record<string, unknown> = {};
    out['fogo pt'] = pin((await c.findAll({ locale: 'pt', search: 'fogo', limit: 10_000 })).data);
    for (const locale of LOCALES) {
      const l = String(locale);
      out[`all ${l}`] = pin((await c.findAll({ locale, limit: 10_000 })).data);
      out[`fire ${l}`] = pin((await c.findAll({ locale, search: 'fire', limit: 10_000 })).data);
      out[`wizard2024 ${l}`] = pin(
        (await c.findAll({ locale, edition: '2024', class: 'wizard', limit: 10_000 })).data,
      );
      out[`keys ${l}`] = pin(await c.findByKeys(SPELL_KEYS, locale));
    }
    expect(out).toMatchInlineSnapshot(`
      {
        "all __proto__": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "all en": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "all es": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "all pt": {
          "count": 658,
          "sha256": "906a3552e9bf9e3ccea7874be28ef6bb8c3b517f27552ebae994e5efdeb63e6f",
        },
        "all pt_BR": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "all sv": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "all undefined": {
          "count": 658,
          "sha256": "de491857cc9ff647214dd93c99f6178d876ecf4fddd07a307ae8c40212881e02",
        },
        "fire __proto__": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fire en": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fire es": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fire pt": {
          "count": 14,
          "sha256": "d33278242704a11f50c0abb0ab3588c7c2a002b61d188181fe4102122f2e3a1d",
        },
        "fire pt_BR": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fire sv": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fire undefined": {
          "count": 14,
          "sha256": "a994db9ec4b3650d3e1503258c9501757d3419697863f6311f429ea6126b620e",
        },
        "fogo pt": {
          "count": 12,
          "sha256": "845b87963cafb8d150b4d13fdda6237633a983fc27f9fe8ec2ed58e353a99bf9",
        },
        "keys __proto__": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "keys en": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "keys es": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "keys pt": {
          "count": 3,
          "sha256": "15354739f36aa98e8317dceaa5f68dc721c7a4f183c6dea9990dc7f800c44554",
        },
        "keys pt_BR": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "keys sv": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "keys undefined": {
          "count": 3,
          "sha256": "072e92e57e5a00ce2a0d9f601c0d481df6fb5edee7338b29803198339f2b321c",
        },
        "wizard2024 __proto__": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
        "wizard2024 en": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
        "wizard2024 es": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
        "wizard2024 pt": {
          "count": 218,
          "sha256": "4a4856be7c7866603b93bf96f6c73b6b599fc56eff7d0b383e23d7819c395b6c",
        },
        "wizard2024 pt_BR": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
        "wizard2024 sv": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
        "wizard2024 undefined": {
          "count": 218,
          "sha256": "5d344c1107f62d0afee8d8898453c7cfa28566ef3e92bd3602d1738eaa477db1",
        },
      }
    `);
  });

  it('items', () => {
    const c = getItemCatalog();
    const out: Record<string, unknown> = {};
    for (const locale of LOCALES) {
      const l = String(locale);
      out[`list ${l}`] = pin(c.list(locale));
      out[`keys ${l}`] = pin(c.findByKeys(ITEM_KEYS, locale));
    }
    out['find real'] = pin(c.find('dnd5e:srd-5.1:item:dagger'));
    out['find invalid'] = pin(c.find('dnd5e:srd-9:item:x'));
    expect(out).toMatchInlineSnapshot(`
      {
        "find invalid": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
        "find real": {
          "count": 1,
          "sha256": "2b2d733c13d2a70d6b92cb316913d9832b82660368f223303766009737ef639f",
        },
        "keys __proto__": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "keys en": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "keys es": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "keys pt": {
          "count": 3,
          "sha256": "518275e52cd20f13d7324ef8c9ff72e09444a200ec1abbde6314655634b6b227",
        },
        "keys pt_BR": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "keys sv": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "keys undefined": {
          "count": 3,
          "sha256": "21993072e17b3ec5731118a4f9f5b0519cb7dcab53b23f36d715a22fa1e5da08",
        },
        "list __proto__": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
        "list en": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
        "list es": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
        "list pt": {
          "count": 1226,
          "sha256": "ffbbfcb09fdf827757cc4ef44af619aebc61fad8d1ca3a7d85189397360d3cf1",
        },
        "list pt_BR": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
        "list sv": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
        "list undefined": {
          "count": 1226,
          "sha256": "fbed1ec6ef2272de8ab492a6aa91090c1b0ef5f46f452275149661b2f5ce8cfa",
        },
      }
    `);
  });

  it('conditions', () => {
    const c = getConditionCatalog();
    const out: Record<string, unknown> = {};
    for (const locale of LOCALES) out[`list ${String(locale)}`] = pin(c.list(locale));
    out['find real'] = pin(c.find('dnd5e:srd-5.1:condition:blinded'));
    out['find invalid'] = pin(c.find('dnd5e:srd-9:condition:x'));
    out['find empty'] = pin(c.find(''));
    expect(out).toMatchInlineSnapshot(`
      {
        "find empty": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
        "find invalid": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
        "find real": {
          "count": 1,
          "sha256": "2b561b259e2c4ebe94011b67048c913ce1114a720a92ee2812ae0f8712552ffa",
        },
        "list __proto__": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
        "list en": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
        "list es": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
        "list pt": {
          "count": 30,
          "sha256": "77af8a289f859be11535167be507100b7cf1c286a3d02a745dbe19a90e46ffc1",
        },
        "list pt_BR": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
        "list sv": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
        "list undefined": {
          "count": 30,
          "sha256": "8c84c90d8e946953cd6fe7c2a5ece7dcb89d4269752e2177c8b9d3dae5c3bbc1",
        },
      }
    `);
  });

  it('classes', () => {
    const c = getClassCatalog();
    const out: Record<string, unknown> = {};
    const editions: [Edition, string][] = [
      ['2014', 'srd-5.1'],
      ['2024', 'srd-5.2'],
    ];
    for (const [edition, source] of editions) {
      for (const id of readIds(source)) {
        for (const locale of LOCALES) {
          out[`${edition} ${id} ${String(locale)}`] = pin(c.resources(edition, id, locale));
        }
      }
    }
    out['2014 nope pt'] = pin(c.resources('2014', 'nope', 'pt'));
    out['2014 nope es'] = pin(c.resources('2014', 'nope', 'es'));
    out['unknown edition'] = pin(c.resources('1999' as Edition, 'wizard', 'en'));
    expect(out).toMatchInlineSnapshot(`
      {
        "2014 barbarian __proto__": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 barbarian en": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 barbarian es": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 barbarian pt": {
          "count": 1,
          "sha256": "4c5f5ce450f50f3152f6bd75f0aa1b6e868fa7b25d669a79b3c08fe8c796c583",
        },
        "2014 barbarian pt_BR": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 barbarian sv": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 barbarian undefined": {
          "count": 1,
          "sha256": "565e6c609a6e4d0d6fdd2e4c3b50c50431ef895c9081900586d3b29fa7fb62c3",
        },
        "2014 bard __proto__": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 bard en": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 bard es": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 bard pt": {
          "count": 1,
          "sha256": "3cbba590ffe534320433d116aa676fec3d7593730be3f30958ef55218c375298",
        },
        "2014 bard pt_BR": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 bard sv": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 bard undefined": {
          "count": 1,
          "sha256": "a3f5f87a830bf0ff4c67543c00684fd0f17e299da176757f6f109f5614c8465f",
        },
        "2014 cleric __proto__": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 cleric en": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 cleric es": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 cleric pt": {
          "count": 1,
          "sha256": "30cb7612c7b45434eead158f0a2175ea14ff5dd469e0b06571d5868fab19dbbf",
        },
        "2014 cleric pt_BR": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 cleric sv": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 cleric undefined": {
          "count": 1,
          "sha256": "f938859d4c0c6ecf1d1c175c35abee9851ecfebde4945597d6edb2153819940d",
        },
        "2014 druid __proto__": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 druid en": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 druid es": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 druid pt": {
          "count": 1,
          "sha256": "b23ed4926d92adc050795ca5c20382c0796baf84fdd06781329b7607d334c0e0",
        },
        "2014 druid pt_BR": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 druid sv": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 druid undefined": {
          "count": 1,
          "sha256": "3bd6c7ef8c5bdff8bc8a7cef5353fffaca082c6ed56900b8c0ed572e3debd280",
        },
        "2014 fighter __proto__": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 fighter en": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 fighter es": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 fighter pt": {
          "count": 1,
          "sha256": "0598268fe9b1f2ad51b7ed46d4f27615e22086a72578c3ca7326783e45853a99",
        },
        "2014 fighter pt_BR": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 fighter sv": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 fighter undefined": {
          "count": 1,
          "sha256": "7f6e2a675367b03ed55bac9ff3c7d9214d1d75105a37f64165646c6d42a07d90",
        },
        "2014 monk __proto__": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 monk en": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 monk es": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 monk pt": {
          "count": 1,
          "sha256": "1d24ef0f3eaac9d9959d301c35a640e430460371d7295b92beb7a372b23dfa9a",
        },
        "2014 monk pt_BR": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 monk sv": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 monk undefined": {
          "count": 1,
          "sha256": "c8fd09ac1d746e7c650985f354553403bd46a470b4e129ae57e539589d35c924",
        },
        "2014 nope es": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
        "2014 nope pt": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
        "2014 paladin __proto__": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 paladin en": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 paladin es": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 paladin pt": {
          "count": 1,
          "sha256": "ede003f6a9906e331704ba0adcb925eafcc4cc6d13fe1724ae0ef8e5589f9ff2",
        },
        "2014 paladin pt_BR": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 paladin sv": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 paladin undefined": {
          "count": 1,
          "sha256": "bf97d7994bfac22b2bab5e39e25127ca692a64646a9cdbd4f940f693851e16c3",
        },
        "2014 ranger __proto__": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 ranger en": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 ranger es": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 ranger pt": {
          "count": 1,
          "sha256": "ab774cc3173af794cef89753755aff009e5a624dcb1faef91e5f404438efe0e9",
        },
        "2014 ranger pt_BR": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 ranger sv": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 ranger undefined": {
          "count": 1,
          "sha256": "f40aef44db24ac0fe287f94abd8465b600d48599434a295848920308f2238e91",
        },
        "2014 rogue __proto__": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 rogue en": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 rogue es": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 rogue pt": {
          "count": 1,
          "sha256": "dbb46e74511327c285f25308dd44d58c80328359e2768d8739e23ed5afc34a97",
        },
        "2014 rogue pt_BR": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 rogue sv": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 rogue undefined": {
          "count": 1,
          "sha256": "8c0daa9ae6705f9305bef100c1b232c6fbcbb1150fe0ad9d60a95e4ebced4e9b",
        },
        "2014 sorcerer __proto__": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 sorcerer en": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 sorcerer es": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 sorcerer pt": {
          "count": 1,
          "sha256": "c9af39ca5ef757dfa6258b3a728638e437daa7eec5021176c05c32a0acf09dd6",
        },
        "2014 sorcerer pt_BR": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 sorcerer sv": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 sorcerer undefined": {
          "count": 1,
          "sha256": "ebe1fabf664d07d8af1d52e11648bb1c02dbc186d1854c5b803e4cedc961da97",
        },
        "2014 warlock __proto__": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 warlock en": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 warlock es": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 warlock pt": {
          "count": 1,
          "sha256": "f062a75649b54930cb929d337c794e589cfa463c9335598b361842ad2e7a47be",
        },
        "2014 warlock pt_BR": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 warlock sv": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 warlock undefined": {
          "count": 1,
          "sha256": "92f6eb89fdde45a253c0c64df508011f562e985ce8fa3651b6936fe409b01c79",
        },
        "2014 wizard __proto__": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2014 wizard en": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2014 wizard es": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2014 wizard pt": {
          "count": 1,
          "sha256": "504fe7737bb716ada22c1984f843cbaf8d86d94ce5f27e5b8068561659e46663",
        },
        "2014 wizard pt_BR": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2014 wizard sv": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2014 wizard undefined": {
          "count": 1,
          "sha256": "2a6d6a4259f26faec3a9855850b9ef803c26ba39aad634460b29e50147de1156",
        },
        "2024 barbarian __proto__": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 barbarian en": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 barbarian es": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 barbarian pt": {
          "count": 1,
          "sha256": "eb9fc92720c61a34eabb64d99603695a1d8ef5cfd6e03a952a274488e761dbac",
        },
        "2024 barbarian pt_BR": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 barbarian sv": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 barbarian undefined": {
          "count": 1,
          "sha256": "91f84c9b392f17551feb70bf3057953345b926ad2f9f013bbf9a19e6a7a9739f",
        },
        "2024 bard __proto__": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 bard en": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 bard es": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 bard pt": {
          "count": 1,
          "sha256": "fc29f17970d55ccdb48f7449659284febf838067e56d68428934e669d95c5ae5",
        },
        "2024 bard pt_BR": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 bard sv": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 bard undefined": {
          "count": 1,
          "sha256": "4513a502c2f936681bda8d1d117856ad2469910ab0f5dcb25f445b05dd524e27",
        },
        "2024 cleric __proto__": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 cleric en": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 cleric es": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 cleric pt": {
          "count": 1,
          "sha256": "b8abd838cc7eb9501ba79a54af0d447646788c1403fc42b8dd234f95922e4c1f",
        },
        "2024 cleric pt_BR": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 cleric sv": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 cleric undefined": {
          "count": 1,
          "sha256": "8102175ccae5d683e95fb20e4a5dfa1bedea3b9bfaa9f0be6a8e388df1d8206c",
        },
        "2024 druid __proto__": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 druid en": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 druid es": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 druid pt": {
          "count": 1,
          "sha256": "803d904705c7c890544bf1ddccc55acd22a3fc4b05247216eaa6d17b0f007713",
        },
        "2024 druid pt_BR": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 druid sv": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 druid undefined": {
          "count": 1,
          "sha256": "886a851968f6fa3ebbdd5ff33e9add24cad8e5127a6834045d8b535ab1270129",
        },
        "2024 fighter __proto__": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 fighter en": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 fighter es": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 fighter pt": {
          "count": 1,
          "sha256": "e14ea0a8cfee8b50676b3c33ade1bf94fb3bfe1a0685be86108033e801d20d7c",
        },
        "2024 fighter pt_BR": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 fighter sv": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 fighter undefined": {
          "count": 1,
          "sha256": "32478c69e4ea630bd7351809baecaa541aac356b80ad3763671c4ef6fc4be7a6",
        },
        "2024 monk __proto__": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 monk en": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 monk es": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 monk pt": {
          "count": 1,
          "sha256": "c131df2a34f648afd2297be2366aa30ab212747a236a138eba3d471e8224d335",
        },
        "2024 monk pt_BR": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 monk sv": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 monk undefined": {
          "count": 1,
          "sha256": "ae33f1fa601f5d028ae213f2efa15fb80f917615f1db3858d29321ede5867363",
        },
        "2024 paladin __proto__": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 paladin en": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 paladin es": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 paladin pt": {
          "count": 1,
          "sha256": "3676e2eda9a14c50e391a888323209ca25c64eb82384e275e4726bb0541354b8",
        },
        "2024 paladin pt_BR": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 paladin sv": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 paladin undefined": {
          "count": 1,
          "sha256": "7a837faa9f5b1bbbd5e4c92587f9ee163847c2245a3459bb8608428ec14cf164",
        },
        "2024 ranger __proto__": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 ranger en": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 ranger es": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 ranger pt": {
          "count": 1,
          "sha256": "c6bdb770ca25c41fff1969d22e09c2965de3f54905336501bd7a4239a8816520",
        },
        "2024 ranger pt_BR": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 ranger sv": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 ranger undefined": {
          "count": 1,
          "sha256": "731b1c26b6b66fd013028ca634218a32edc84f0d81f4c7a3f2286f4b4b9fb6eb",
        },
        "2024 rogue __proto__": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 rogue en": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 rogue es": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 rogue pt": {
          "count": 1,
          "sha256": "ec738e6905b7b966c6a5cb28326931528993be67d8b830420afafb60c8dd239c",
        },
        "2024 rogue pt_BR": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 rogue sv": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 rogue undefined": {
          "count": 1,
          "sha256": "67b4960f6be2288fb36d719f672a4c21f17379058052263aace178a9afe93a81",
        },
        "2024 sorcerer __proto__": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 sorcerer en": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 sorcerer es": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 sorcerer pt": {
          "count": 1,
          "sha256": "4f2aa1b74d652926590f204c6b6a6f3c22639af44b0e54b376f24fedb23d23d1",
        },
        "2024 sorcerer pt_BR": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 sorcerer sv": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 sorcerer undefined": {
          "count": 1,
          "sha256": "f03500639ea6f9591ca9af11881b359b74b417f3bb5ac9f9328849c5cfe93544",
        },
        "2024 warlock __proto__": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 warlock en": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 warlock es": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 warlock pt": {
          "count": 1,
          "sha256": "c4e584f9a8fff90b62ac714df74986eabfc9e895a2f6198bb26c428174693dac",
        },
        "2024 warlock pt_BR": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 warlock sv": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 warlock undefined": {
          "count": 1,
          "sha256": "09328da0738b2a9a0b5189deebf901fd8e1dabd05e77525374a80825336693ae",
        },
        "2024 wizard __proto__": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "2024 wizard en": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "2024 wizard es": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "2024 wizard pt": {
          "count": 1,
          "sha256": "621f61ab3eeccb11e8f12e2c006b69a1bc9b2cb93ae97417a8c8ff897b3aee5e",
        },
        "2024 wizard pt_BR": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "2024 wizard sv": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "2024 wizard undefined": {
          "count": 1,
          "sha256": "b286575e9f9941ba5362101bb766d7f8f43c084616855469448060cc76ab1fef",
        },
        "unknown edition": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
      }
    `);
  });
});
