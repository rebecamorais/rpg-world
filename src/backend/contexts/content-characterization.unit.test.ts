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
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "all en": {
          "count": 658,
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "all es": {
          "count": 658,
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "all pt": {
          "count": 658,
          "sha256": "a750fd07f5e9dbbd2f50b673d0903da9e95888439f24dd198de14e6e55424541",
        },
        "all pt_BR": {
          "count": 658,
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "all sv": {
          "count": 658,
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "all undefined": {
          "count": 658,
          "sha256": "002c63fffdc74531aa9027e17820cb69bd584a43ebb3b78ce4ea11cea4e8a941",
        },
        "fire __proto__": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fire en": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fire es": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fire pt": {
          "count": 14,
          "sha256": "cd4750ab12ad9689e1febba7c3e61ed93f1e750481a142362a51db895d52faa1",
        },
        "fire pt_BR": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fire sv": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fire undefined": {
          "count": 14,
          "sha256": "09a420f6e56ddf709f314a618f2e95430986ec76a9d73872159aec511295a0e7",
        },
        "fogo pt": {
          "count": 12,
          "sha256": "5835dab4b2ac9f7b0232d47a42697dc4178497d16b87f44ac4712fa4ffe0b66f",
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
          "sha256": "688c907d6db7052d2b88b43bf9f2530a2bd67bd59519db031692b5bc1de6995d",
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
          "sha256": "daf447fdac0331b14f4f1ff48b0ea8161698d7470b474899e729e80749b6d0c3",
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
          "sha256": "4c5f5ce450f50f3152f6bd75f0aa1b6e868fa7b25d669a79b3c08fe8c796c583",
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
          "sha256": "3cbba590ffe534320433d116aa676fec3d7593730be3f30958ef55218c375298",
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
          "sha256": "30cb7612c7b45434eead158f0a2175ea14ff5dd469e0b06571d5868fab19dbbf",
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
          "sha256": "e23263bee2a924e67ae5e6c6e4c0aa87b626a6d06ab981416dcf816220f99f0c",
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
          "sha256": "0598268fe9b1f2ad51b7ed46d4f27615e22086a72578c3ca7326783e45853a99",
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
          "sha256": "1d24ef0f3eaac9d9959d301c35a640e430460371d7295b92beb7a372b23dfa9a",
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
          "sha256": "ede003f6a9906e331704ba0adcb925eafcc4cc6d13fe1724ae0ef8e5589f9ff2",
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
          "sha256": "ab774cc3173af794cef89753755aff009e5a624dcb1faef91e5f404438efe0e9",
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
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
        },
        "2014 sorcerer en": {
          "count": 1,
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
        },
        "2014 sorcerer es": {
          "count": 1,
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
        },
        "2014 sorcerer pt": {
          "count": 1,
          "sha256": "c9af39ca5ef757dfa6258b3a728638e437daa7eec5021176c05c32a0acf09dd6",
        },
        "2014 sorcerer pt_BR": {
          "count": 1,
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
        },
        "2014 sorcerer sv": {
          "count": 1,
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
        },
        "2014 sorcerer undefined": {
          "count": 1,
          "sha256": "9a8bae2458788c3bc16e30e2b2546fe6abfc47985d9c3b2f359078ea162134fe",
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
          "sha256": "58721f54da40d5d8199c94ee80604faf1dcef2886aa78c7127306fa2ed233a1f",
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
          "sha256": "504fe7737bb716ada22c1984f843cbaf8d86d94ce5f27e5b8068561659e46663",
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
          "sha256": "eb9fc92720c61a34eabb64d99603695a1d8ef5cfd6e03a952a274488e761dbac",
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
          "sha256": "fc29f17970d55ccdb48f7449659284febf838067e56d68428934e669d95c5ae5",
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
          "sha256": "b8abd838cc7eb9501ba79a54af0d447646788c1403fc42b8dd234f95922e4c1f",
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
          "sha256": "abf8e2cf5cd9b28b66f6df2c6a8ed0c8fbf89e944d6e9f06bf7c67810d014b3c",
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
          "sha256": "e14ea0a8cfee8b50676b3c33ade1bf94fb3bfe1a0685be86108033e801d20d7c",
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
          "sha256": "3676e2eda9a14c50e391a888323209ca25c64eb82384e275e4726bb0541354b8",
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
          "sha256": "c6bdb770ca25c41fff1969d22e09c2965de3f54905336501bd7a4239a8816520",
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
          "sha256": "ec738e6905b7b966c6a5cb28326931528993be67d8b830420afafb60c8dd239c",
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
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 sorcerer en": {
          "count": 1,
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 sorcerer es": {
          "count": 1,
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 sorcerer pt": {
          "count": 1,
          "sha256": "6fa56f028db889357cdbc07c6765fd26e2e0e096cbd45e06cc482082ed75fbd8",
        },
        "2024 sorcerer pt_BR": {
          "count": 1,
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 sorcerer sv": {
          "count": 1,
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 sorcerer undefined": {
          "count": 1,
          "sha256": "a390392a1ed6523d425b504de05017221503054236cdecfa66a19ced9355f756",
        },
        "2024 warlock __proto__": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
        },
        "2024 warlock en": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
        },
        "2024 warlock es": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
        },
        "2024 warlock pt": {
          "count": 1,
          "sha256": "6d17f184bde293c481960642bb5077143f6cd515c7242157dd12e7c03f8a9c9e",
        },
        "2024 warlock pt_BR": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
        },
        "2024 warlock sv": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
        },
        "2024 warlock undefined": {
          "count": 1,
          "sha256": "a028a155bfbb567b72eb7c3ec5fb067ba04334b6cd72a5ba959c73dab4384ee9",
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
