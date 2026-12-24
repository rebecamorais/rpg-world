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
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "all en": {
          "count": 658,
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "all es": {
          "count": 658,
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "all pt": {
          "count": 658,
          "sha256": "6e2114e63a81058b7fcbfa99ef983027b0ac16446ae92ca0077de1d09a72c635",
        },
        "all pt_BR": {
          "count": 658,
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "all sv": {
          "count": 658,
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "all undefined": {
          "count": 658,
          "sha256": "6eaff45fa77aa3a0c6b54a821929fa1f4d169e99d5834e296b996658c4cf0426",
        },
        "fire __proto__": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fire en": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fire es": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fire pt": {
          "count": 14,
          "sha256": "daac5428ec779efe4e0d09f14a600f1804f8833dabec64dc29d1481b7adf8ddc",
        },
        "fire pt_BR": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fire sv": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fire undefined": {
          "count": 14,
          "sha256": "1ac90b787b01a8466c1dbb1822bf5bcec931c0bd602ab616222fcfc0233903eb",
        },
        "fogo pt": {
          "count": 12,
          "sha256": "04f7addc53022d7dcbafb01e30dae535dcd05efca2f9269b50855ab8a35df5bd",
        },
        "keys __proto__": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "keys en": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "keys es": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "keys pt": {
          "count": 3,
          "sha256": "6ef53d4e9b5bec9ff271c2bea0eb798ad0fce0de1631d807e7fb32f8d76a3e02",
        },
        "keys pt_BR": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "keys sv": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "keys undefined": {
          "count": 3,
          "sha256": "0f42c9df0f682da86254d05208a08d6c486a5df4a3a7c432fd6a26eb623ceae2",
        },
        "wizard2024 __proto__": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
        },
        "wizard2024 en": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
        },
        "wizard2024 es": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
        },
        "wizard2024 pt": {
          "count": 218,
          "sha256": "34fb0febd9da5fb989c9c426440732e08a42f1ec040b373754a7655c464708b9",
        },
        "wizard2024 pt_BR": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
        },
        "wizard2024 sv": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
        },
        "wizard2024 undefined": {
          "count": 218,
          "sha256": "597ab86157c6c3a56cef8a82a88a096036a30184546791760e21fbcba7d206cc",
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
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
        },
        "list en": {
          "count": 1226,
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
        },
        "list es": {
          "count": 1226,
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
        },
        "list pt": {
          "count": 1226,
          "sha256": "6b0d6272f2b12d7223276831161781a33b351160d1d839fa58e5860fb83e14bc",
        },
        "list pt_BR": {
          "count": 1226,
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
        },
        "list sv": {
          "count": 1226,
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
        },
        "list undefined": {
          "count": 1226,
          "sha256": "a98220495dd559db02354be941430b0abb5952df2be2cc3e6ec7113e28b25e1a",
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
          "sha256": "40983a383bf8dee9cfdc1e26ac548a70ae41f90a07319043f869689c221f2291",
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
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 barbarian en": {
          "count": 1,
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 barbarian es": {
          "count": 1,
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 barbarian pt": {
          "count": 1,
          "sha256": "0b918f549be2d9d8c3479ad0125563c188730eb0ccc336fd1ea55d8a35a35e52",
        },
        "2014 barbarian pt_BR": {
          "count": 1,
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 barbarian sv": {
          "count": 1,
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 barbarian undefined": {
          "count": 1,
          "sha256": "99b06ba1a5f6113573afdee5876373054a417099f69205228f90a9e44f3cd702",
        },
        "2014 bard __proto__": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 bard en": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 bard es": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 bard pt": {
          "count": 1,
          "sha256": "16146b0e46e99b8fa171b93996c8ba0e7b12521f1b05080826381e724f484446",
        },
        "2014 bard pt_BR": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 bard sv": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 bard undefined": {
          "count": 1,
          "sha256": "faa4293fd4f955cd3693a676030e03b3fe842e778e772c517d7d2fad56265678",
        },
        "2014 cleric __proto__": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 cleric en": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 cleric es": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 cleric pt": {
          "count": 1,
          "sha256": "6fc7063d907aca612721a36dc12347abfed7cb0208890fde63d949fefaa57eda",
        },
        "2014 cleric pt_BR": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 cleric sv": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 cleric undefined": {
          "count": 1,
          "sha256": "7de55132fd63898130d2cdf4de202731e96a5c56a245b6c1970bc106672e879c",
        },
        "2014 druid __proto__": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 druid en": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 druid es": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 druid pt": {
          "count": 1,
          "sha256": "14bfe6ab7c8e5b4344e49fd12a446e5405d9d3f2bab1d4668ed9a0c87388dd28",
        },
        "2014 druid pt_BR": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 druid sv": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 druid undefined": {
          "count": 1,
          "sha256": "23e4d96f4c7d8e5a694fed35b2169cb7c5d1cc687d659e463869edad040cba79",
        },
        "2014 fighter __proto__": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 fighter en": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 fighter es": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 fighter pt": {
          "count": 1,
          "sha256": "76e52ee7ea574887227fa452904d5f43afe3c7ea464a5815ffe7162ec6fb5da7",
        },
        "2014 fighter pt_BR": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 fighter sv": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 fighter undefined": {
          "count": 1,
          "sha256": "41ca176bb38b63b9948ac88d744bac2e24b73902e888673ba68f27a1ea533062",
        },
        "2014 monk __proto__": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
        },
        "2014 monk en": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
        },
        "2014 monk es": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
        },
        "2014 monk pt": {
          "count": 1,
          "sha256": "5f92c190fe32b1b5ef5c43380ba24d0a22db046abf0a7054403bf22a4a9ae16b",
        },
        "2014 monk pt_BR": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
        },
        "2014 monk sv": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
        },
        "2014 monk undefined": {
          "count": 1,
          "sha256": "291e1ebf207bc8fed68fe6324f8ecd8876dc0823ab26be6d8959e0a975350579",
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
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 paladin en": {
          "count": 1,
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 paladin es": {
          "count": 1,
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 paladin pt": {
          "count": 1,
          "sha256": "1c39159cfe3ae5657695f26b512c57e890866ab3ffa60a3cf4b6edd5048e5135",
        },
        "2014 paladin pt_BR": {
          "count": 1,
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 paladin sv": {
          "count": 1,
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 paladin undefined": {
          "count": 1,
          "sha256": "22c0217bfb7713b55dc28575ed96bd5eb33c64b28fe23dcd929ab8198d215a72",
        },
        "2014 ranger __proto__": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 ranger en": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 ranger es": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 ranger pt": {
          "count": 1,
          "sha256": "b804216bd2905b9e82ce1471999ff6a92961d3fa2582a3732bfea3bb4a3ef9bf",
        },
        "2014 ranger pt_BR": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 ranger sv": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 ranger undefined": {
          "count": 1,
          "sha256": "00e4048db85841fc5d055c55d81770ea6271c769f0d7325e3ed9d7b98d8d6f57",
        },
        "2014 rogue __proto__": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 rogue en": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 rogue es": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 rogue pt": {
          "count": 1,
          "sha256": "dbb46e74511327c285f25308dd44d58c80328359e2768d8739e23ed5afc34a97",
        },
        "2014 rogue pt_BR": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 rogue sv": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 rogue undefined": {
          "count": 1,
          "sha256": "aa1a0fb9a2a1b7df069dfc48feae637026e3eb097dcdc618b2a7432a5a31c759",
        },
        "2014 sorcerer __proto__": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 sorcerer en": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 sorcerer es": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 sorcerer pt": {
          "count": 1,
          "sha256": "334ef80fba75b79ed96482aec03ae55637f8d839a3d7615b6711f01ef780e164",
        },
        "2014 sorcerer pt_BR": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 sorcerer sv": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 sorcerer undefined": {
          "count": 1,
          "sha256": "ecd623dbca737a28acd26fba57c8257225e997d00a1bdba78c3ce377dbe8adbc",
        },
        "2014 warlock __proto__": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 warlock en": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 warlock es": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 warlock pt": {
          "count": 1,
          "sha256": "18fb23ff091b18f7cfbb516921a7c39f90a44732d2332db2b9f5b5430866b388",
        },
        "2014 warlock pt_BR": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 warlock sv": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 warlock undefined": {
          "count": 1,
          "sha256": "73145e3f025aa79181cc0bb48484d15d12b034863c189e4ce782d1c9124020ce",
        },
        "2014 wizard __proto__": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2014 wizard en": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2014 wizard es": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2014 wizard pt": {
          "count": 1,
          "sha256": "db6df0ec76b204c3f4f5897d368959d8f1202bec0121ba0602bee3cf8a0db2ab",
        },
        "2014 wizard pt_BR": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2014 wizard sv": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2014 wizard undefined": {
          "count": 1,
          "sha256": "074aa96aadee0ad83faf0440b3a58fc125d8297816a94071a11ee1b976f9a532",
        },
        "2024 barbarian __proto__": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 barbarian en": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 barbarian es": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 barbarian pt": {
          "count": 1,
          "sha256": "05a0c6bbac134369e12b7526a27cba61eab3114217df578c5ff8279a5a031b9f",
        },
        "2024 barbarian pt_BR": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 barbarian sv": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 barbarian undefined": {
          "count": 1,
          "sha256": "99f3e956280add2fd55af29ba68b03f5640bd463ba7d6f49a6a02fa6050517dd",
        },
        "2024 bard __proto__": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 bard en": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 bard es": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 bard pt": {
          "count": 1,
          "sha256": "24960505fd814b47bfe34b58152d9c909d741073747e82621d9ffb10c70cb7fa",
        },
        "2024 bard pt_BR": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 bard sv": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 bard undefined": {
          "count": 1,
          "sha256": "e20e3757e887d8b25b3bb95983c7bf1373341defb79c60722cfa31149f02905e",
        },
        "2024 cleric __proto__": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 cleric en": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 cleric es": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 cleric pt": {
          "count": 1,
          "sha256": "ccd0904d232943262c1d7a414ae91510682059df1bceb849aab92026dbdfb7a8",
        },
        "2024 cleric pt_BR": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 cleric sv": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 cleric undefined": {
          "count": 1,
          "sha256": "fb704f34be4d29d4b8cfe6b0b39ce5bf90521b1f7307318373ee90d2a7ff421b",
        },
        "2024 druid __proto__": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 druid en": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 druid es": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 druid pt": {
          "count": 1,
          "sha256": "0ed2b2b381deb884c2583969ad9534d61130f54930e00ccc74c3d4a6ff4f7564",
        },
        "2024 druid pt_BR": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 druid sv": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 druid undefined": {
          "count": 1,
          "sha256": "14eb90ebb47b8f20362d38a0158427df71004f24605a5e92ee2bacefb07588fc",
        },
        "2024 fighter __proto__": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 fighter en": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 fighter es": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 fighter pt": {
          "count": 1,
          "sha256": "45e9b36765b24607cf07b0f0475f5e54f14e5a2c8f9e22a6a41ee0cfed877cdd",
        },
        "2024 fighter pt_BR": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 fighter sv": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 fighter undefined": {
          "count": 1,
          "sha256": "75b4030b1ddf06a4bcfe7cde39f0d0bf285eadbaa27f425e15c683abc0a19915",
        },
        "2024 monk __proto__": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 monk en": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 monk es": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 monk pt": {
          "count": 1,
          "sha256": "ba6989ec6ea12eb78f6950f3ddbff93952284eb4aa3b543c8dd35ca730dbf72b",
        },
        "2024 monk pt_BR": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 monk sv": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 monk undefined": {
          "count": 1,
          "sha256": "625ee3c90e1e0edddf9f0aed181e3fceb7eb315b594e0d7a4f055cce29b2d41a",
        },
        "2024 paladin __proto__": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 paladin en": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 paladin es": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 paladin pt": {
          "count": 1,
          "sha256": "d0722235a515ed557f8c9fe35105b7bac6a6d0d29197375f645f9786993b6ee1",
        },
        "2024 paladin pt_BR": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 paladin sv": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 paladin undefined": {
          "count": 1,
          "sha256": "80338832315e2ece4fde530d5a3e4eec602154844d18ce92ef17292dc71d37ba",
        },
        "2024 ranger __proto__": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 ranger en": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 ranger es": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 ranger pt": {
          "count": 1,
          "sha256": "d50a0de7eb64011c92655874f73e7bc3194fed940f0548646a986a8aa08b8c7a",
        },
        "2024 ranger pt_BR": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 ranger sv": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 ranger undefined": {
          "count": 1,
          "sha256": "4e0c51332302b6f3b05a1e606921e3fc478794a943222c9c9b82d195c051e053",
        },
        "2024 rogue __proto__": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 rogue en": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 rogue es": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 rogue pt": {
          "count": 1,
          "sha256": "0174c62d5ba4bdf20adb903326b09f80a23f6315a2d6f8d255662c919c9d3879",
        },
        "2024 rogue pt_BR": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 rogue sv": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 rogue undefined": {
          "count": 1,
          "sha256": "0b4b86d22cbfa56313a6dfa7c34d916727bf673c26628e2ca929986cca5d76a1",
        },
        "2024 sorcerer __proto__": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 sorcerer en": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 sorcerer es": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 sorcerer pt": {
          "count": 1,
          "sha256": "395d262d387e2dbfe03fec9cd0ed0640718d2059ceb7c124cab6f2e952f9ae59",
        },
        "2024 sorcerer pt_BR": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 sorcerer sv": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 sorcerer undefined": {
          "count": 1,
          "sha256": "05d6c0fe4aba017055da752e86c6c7d3ab319aab082e6c830d44eca14797cf77",
        },
        "2024 warlock __proto__": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 warlock en": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 warlock es": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 warlock pt": {
          "count": 1,
          "sha256": "07ca20e357a4783f04d0287a8251908e698ebdc699ffe12e514688a0e204b645",
        },
        "2024 warlock pt_BR": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 warlock sv": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 warlock undefined": {
          "count": 1,
          "sha256": "110159b317032d320f2877eb2cdc26e523efc88011a6352fa8012b25c1315741",
        },
        "2024 wizard __proto__": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "2024 wizard en": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "2024 wizard es": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "2024 wizard pt": {
          "count": 1,
          "sha256": "3a2c69a88cfdb0bbe8357092c36db12df740a3982a8c4e2019b51838ec22c0bd",
        },
        "2024 wizard pt_BR": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "2024 wizard sv": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "2024 wizard undefined": {
          "count": 1,
          "sha256": "83c2d904d1d02992adebf5cfb584f97b00a771667d6b721d980ee9f4aeff74fb",
        },
        "unknown edition": {
          "count": 0,
          "sha256": "74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b",
        },
      }
    `);
  });
});
