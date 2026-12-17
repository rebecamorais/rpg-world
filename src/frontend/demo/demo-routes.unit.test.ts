import { messages } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import * as battle from '../../../app/[locale]/(demo)/demo/characters/[id]/battle/page';
import * as chest from '../../../app/[locale]/(demo)/demo/inventory/page';
import * as layout from '../../../app/[locale]/(demo)/demo/layout';
import * as npcs from '../../../app/[locale]/(demo)/demo/npcs/page';
import sitemap from '../../../app/sitemap';

vi.mock('server-only', () => ({}));
// English messages of the namespace asked for, by dotted key ("nav.chest")
const lookup = (path: string) =>
  path.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)[part], messages);
vi.mock('next-intl/server', () => ({
  setRequestLocale: vi.fn(),
  getTranslations: async (asked?: string | { namespace?: string }) => {
    const namespace = (typeof asked === 'string' ? asked : asked?.namespace) ?? 'demo';
    return (key: string) => lookup(`${namespace}.${key}`);
  },
}));
vi.mock('@frontend/demo/data/build', () => ({
  buildDemoData: vi.fn(),
  resolveDemoSpells: vi.fn(),
}));

const params = Promise.resolve({ locale: 'en' });
const t = messages.demo;

// The pages are imported at the top: loaded inside a test, their first import counted against its
// 5 s and failed when the machine was busy
describe('demo routes', () => {
  it('asks search engines to skip the demo', async () => {
    expect((await layout.generateMetadata({ params })).robots).toEqual({
      index: false,
      follow: false,
    });
  });

  it('names the demo and each of its pages in the tab', async () => {
    expect((await layout.generateMetadata({ params })).title).toEqual({
      default: t.metaTitle,
      template: `%s · ${t.metaTitle} · RPG World`,
    });
    expect((await npcs.generateMetadata({ params })).title).toBe(t.npcsTitle);
    expect((await chest.generateMetadata({ params })).title).toBe(t.nav.chest);
  });

  it('a Batalha do demo é a mesma página, com o nome da aba', async () => {
    expect((await battle.generateMetadata()).title).toBe(messages.characters.tabs.battle);
  });

  it('keeps /demo out of the sitemap', () => {
    expect(sitemap().some((entry) => entry.url.includes('/demo'))).toBe(false);
  });
});
