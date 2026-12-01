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
          "sha256": "40dd145ef9a60f45eced59d402fff35bc8ae02e79ed46d4e976b70865cb16d65",
        },
        "keys __proto__": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "keys en": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "keys es": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "keys pt": {
          "count": 3,
          "sha256": "5474925a1190e8eb2e1974a5691c59eb89ba353fb1339a3a1e1039dc182daa52",
        },
        "keys pt_BR": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "keys sv": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "keys undefined": {
          "count": 3,
          "sha256": "432d5ce2007fc06e8ce883e41918a1a4ba1c9712202f303c1ef1eb7682459454",
        },
        "list __proto__": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
        },
        "list en": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
        },
        "list es": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
        },
        "list pt": {
          "count": 467,
          "sha256": "e31a247ee2c7cbfe871eb389e635b526fc45f498af8aaed754a3696098127f83",
        },
        "list pt_BR": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
        },
        "list sv": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
        },
        "list undefined": {
          "count": 467,
          "sha256": "050ddca21fa734932c6155be6f38c5028b988304430c5655e46252d03ffce2c7",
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
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 barbarian en": {
          "count": 1,
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 barbarian es": {
          "count": 1,
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 barbarian pt": {
          "count": 1,
          "sha256": "d64722b59e67e5a466c815ce2ac966100010a0855fc42a1ba1dc201d574d98f7",
        },
        "2024 barbarian pt_BR": {
          "count": 1,
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 barbarian sv": {
          "count": 1,
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 barbarian undefined": {
          "count": 1,
          "sha256": "95cfb895f6ccbbbadff046f30a4d9938f998f69b4ee676a91e56bff213329ef6",
        },
        "2024 bard __proto__": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 bard en": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 bard es": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 bard pt": {
          "count": 1,
          "sha256": "205bd1b25931a84d19a63073e815929a9f68bea388a0ed333a4d23b2094f3800",
        },
        "2024 bard pt_BR": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 bard sv": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 bard undefined": {
          "count": 1,
          "sha256": "faf47dcf7fad937850af6d09cf682efe4a76f7bb65a955efe07a06e2c6a9af46",
        },
        "2024 cleric __proto__": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 cleric en": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 cleric es": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 cleric pt": {
          "count": 1,
          "sha256": "e21d5c00e004310650ebc2d14427babd49827afffdb6b7fda63f81f728e4c98d",
        },
        "2024 cleric pt_BR": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 cleric sv": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 cleric undefined": {
          "count": 1,
          "sha256": "232da9226a4fdd6b0ccdb16f5b6d97babbb535cc96e95ef58f06a9cf144f8f24",
        },
        "2024 druid __proto__": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 druid en": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 druid es": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 druid pt": {
          "count": 1,
          "sha256": "9266ff14e3673671db3e0b3c8c9519f75f7e5b07ffdafb1244a0b15f9f428512",
        },
        "2024 druid pt_BR": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 druid sv": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 druid undefined": {
          "count": 1,
          "sha256": "ec92e6581fd05b8f60986f76be36289f06bf98fc5fe82cb14496b9411ae72c22",
        },
        "2024 fighter __proto__": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 fighter en": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 fighter es": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 fighter pt": {
          "count": 1,
          "sha256": "2121a22f897db49bc442d69e6cde553712bda34eb81e5a98d745caa0d66afe20",
        },
        "2024 fighter pt_BR": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 fighter sv": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 fighter undefined": {
          "count": 1,
          "sha256": "1d20415a250e9580b850b71eb89205098887ddbc15d9fd82ffa905061199841e",
        },
        "2024 monk __proto__": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 monk en": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 monk es": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 monk pt": {
          "count": 1,
          "sha256": "64d8bbce55eef1bdc978e75f28534f613b45604dc7aac9dd3a96e164ec7626a5",
        },
        "2024 monk pt_BR": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 monk sv": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 monk undefined": {
          "count": 1,
          "sha256": "377124f4cf3edcef4012c0b8b9617398f0465767ec8812e618c99bc0ea736254",
        },
        "2024 paladin __proto__": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 paladin en": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 paladin es": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 paladin pt": {
          "count": 1,
          "sha256": "6a0cd81140afd25f09b1c2ae395cbae02a0862269e96dbdcb8b159ab9b77a214",
        },
        "2024 paladin pt_BR": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 paladin sv": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 paladin undefined": {
          "count": 1,
          "sha256": "cfe3cb8a1dde01c9058aa09cde32025b101b187540d5d01585351138d2e7deea",
        },
        "2024 ranger __proto__": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 ranger en": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 ranger es": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 ranger pt": {
          "count": 1,
          "sha256": "400adc47bde4bfc4321919d5cd7c741c3d0120d6b91bd57c5384d11a6217e97b",
        },
        "2024 ranger pt_BR": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 ranger sv": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 ranger undefined": {
          "count": 1,
          "sha256": "45c2aa4ba67e7e5f8e39cbb8e0bd555e8c2616c8d483cbba972850070bb47803",
        },
        "2024 rogue __proto__": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 rogue en": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 rogue es": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 rogue pt": {
          "count": 1,
          "sha256": "0b23ce3d4f5069fc9c046e4c82efc0a44890e0f3b6d40bd40c7de30d01f80669",
        },
        "2024 rogue pt_BR": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 rogue sv": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 rogue undefined": {
          "count": 1,
          "sha256": "2706c5fe1dd59fcc5e6d3df8a8e65e7c75b5ff59a57d5214d90d9cd72fdc4737",
        },
        "2024 sorcerer __proto__": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 sorcerer en": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 sorcerer es": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 sorcerer pt": {
          "count": 1,
          "sha256": "02d9ea019c7c5e88853adefc87f6003c48ccadcbc56b96e42e0a9789ce941aee",
        },
        "2024 sorcerer pt_BR": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 sorcerer sv": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 sorcerer undefined": {
          "count": 1,
          "sha256": "868e29ba58945bddd245cb712895e9014acd9c9199155bb1442a8b15daf3b320",
        },
        "2024 warlock __proto__": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 warlock en": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 warlock es": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 warlock pt": {
          "count": 1,
          "sha256": "07f334f2970a2c70436a84d51d880393aba1be35d7bf284582b9a8eb3d4187a6",
        },
        "2024 warlock pt_BR": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 warlock sv": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 warlock undefined": {
          "count": 1,
          "sha256": "015fb0b6398fac831ed61444b3ad4562eec179493507bfe5a9e3cce1d09d2acc",
        },
        "2024 wizard __proto__": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "2024 wizard en": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "2024 wizard es": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "2024 wizard pt": {
          "count": 1,
          "sha256": "4bba3c283d5aba77e2194c91bc086de54a8331400168a3ac15599e1c4d1d6a84",
        },
        "2024 wizard pt_BR": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "2024 wizard sv": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "2024 wizard undefined": {
          "count": 1,
          "sha256": "ef2a508e2817c91423f05136b6b014f04aa7b1bb24cb6ff2ae00c1a9e47f5fcd",
        },
        "unknown edition": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
      }
    `);
  });
});
