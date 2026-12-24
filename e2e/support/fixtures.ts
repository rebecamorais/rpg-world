import { type Browser, type Locator, type Page, test as base, expect } from '@playwright/test';

import { BASE_URL, supabaseTestEnv } from './env';
import { PASSWORD, type TestUser, createUser } from './supabase';

/** Signs in through the real login endpoint; the session cookies land in the page's context. */
export async function signIn(page: Page, user: TestUser, password = PASSWORD) {
  const res = await page.request.post('/api/auth/login', {
    data: { email: user.email, password },
  });
  expect(res.ok(), `login of ${user.email} failed with ${res.status()}`).toBe(true);
}

export async function createCharacter(page: Page, name: string): Promise<string> {
  const res = await page.request.post('/api/characters', { data: { name } });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  return id;
}

/**
 * Whether React has finished hydrating `element`: its fiber hangs from the tree that is on screen.
 * The `__reactProps`/`__reactFiber` keys alone are not enough. React sets them while it renders,
 * and the render of a big page takes several turns of the event loop before the commit that
 * attaches it; text typed in between is wiped. Until that commit the root (or the Suspense boundary
 * around the element) has no such child. Each fiber has a twin (`alternate`) and either may be the
 * one on screen, so the path is followed down from the root's current tree.
 *
 * Runs in the page, so it can't use anything from this file.
 */
export function isHydrated(element: Element): boolean {
  interface Fiber {
    return: Fiber | null;
    child: Fiber | null;
    sibling: Fiber | null;
    alternate: Fiber | null;
    stateNode: { current?: Fiber } | null;
  }
  const key = Object.keys(element).find((name) => name.startsWith('__reactFiber'));
  if (!key) return false;
  const path: Fiber[] = [];
  let fiber: Fiber | null = (element as unknown as Record<string, Fiber>)[key];
  for (; fiber; fiber = fiber.return) path.unshift(fiber);
  let current: Fiber | null | undefined = path[0].stateNode?.current;
  for (const step of path.slice(1)) {
    current = current?.child;
    while (current && current !== step && current !== step.alternate) current = current.sibling;
  }
  return !!current;
}

/** The dialog that edits the proficiencies, opened from the sheet's Lore tab. */
export async function editProficiencies(page: Page): Promise<Locator> {
  await (
    await hydrated(page.getByRole('button', { name: 'Edit proficiencies and languages' }))
  ).click();
  const dialog = page.getByRole('dialog', { name: 'Edit proficiencies and languages' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * Waits until React has hydrated the element. Before that a click does nothing, and text typed into
 * a plain field is wiped by hydration, which made form tests flaky under load. The shared Input and
 * Textarea keep early text (early-typing.ts, hydration.e2e.test.ts).
 */
export async function hydrated(locator: Locator): Promise<Locator> {
  await expect.poll(() => locator.evaluate(isHydrated)).toBe(true);
  return locator;
}

/**
 * Waits until a spell card has finished opening. While its text slides down (a 200 ms grid
 * transition) Playwright can scroll the half-open box to reach a button inside; the box undoes that
 * scroll as it grows, the button moves from under the pointer and the click lands on the card.
 * Only transitions: the card's background effects may never finish.
 */
export async function cardOpened(card: Locator) {
  await expect(card.getByRole('button', { name: /^Collapse / })).toBeAttached();
  await card.evaluate((element) =>
    Promise.all(
      element
        .getAnimations({ subtree: true })
        .filter((animation) => animation instanceof CSSTransition)
        .map((transition) => transition.finished.catch(() => {})),
    ),
  );
}

/** A party created through the API by the user signed in on `page`, with its invite code. */
export async function createParty(page: Page, name: string): Promise<{ id: string; code: string }> {
  const res = await page.request.post('/api/parties', { data: { name } });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  const party = await (await page.request.get(`/api/parties/${id}`)).json();
  return { id, code: party.gm.inviteCode };
}

/** Another person, signed in on their own browser context (separate cookies). */
export async function person(browser: Browser, label: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = await createUser(label);
  await signIn(page, user);
  return { context, page, user };
}

/** Through the API: asks with the link and the GM approves. */
export async function joinParty(
  gm: Page,
  player: Page,
  playerId: string,
  partyId: string,
  code: string,
) {
  expect((await player.request.post(`/api/parties/join/${code}`)).ok()).toBe(true);
  expect((await gm.request.patch(`/api/parties/${partyId}/members/${playerId}`)).status()).toBe(
    204,
  );
}

export async function bring(player: Page, partyId: string, characterIds: string[]) {
  const res = await player.request.put(`/api/parties/${partyId}/my-characters`, {
    data: { characterIds },
  });
  expect(res.status()).toBe(204);
}

/** One of the user's enemy sheets (an npc character) with the given max HP. */
export async function createEnemySheet(page: Page, name: string, hpMax: number): Promise<string> {
  const res = await page.request.post('/api/characters', { data: { name, kind: 'npc' } });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  const update = await page.request.put(`/api/characters/${id}`, {
    data: { updates: { hpMax, hpCurrent: hpMax } },
  });
  expect(update.ok()).toBe(true);
  return id;
}

/**
 * The GM's row for `name`, opened: its edits (initiative, HP, visibility...) live in the details
 * the chevron reveals. The current turn's row is already open, so this never closes one.
 */
export async function openRow(gm: Page, name: string) {
  const row = gm
    .getByRole('list', { name: 'Combat order' })
    .getByRole('listitem')
    .filter({ hasText: name });
  const chevron = await hydrated(row.getByRole('button', { name: `Details of ${name}` }));
  // Wide screens: the row picks itself and its edits show in the panel beside the list
  if ((await chevron.getAttribute('aria-pressed')) !== null) {
    if ((await chevron.getAttribute('aria-pressed')) !== 'true') await chevron.click();
    await expect(chevron).toHaveAttribute('aria-pressed', 'true');
    return gm.getByRole('region', { name, exact: true });
  }
  if ((await chevron.getAttribute('aria-expanded')) !== 'true') await chevron.click();
  await expect(chevron).toHaveAttribute('aria-expanded', 'true');
  return row;
}

/** The GM shows a hidden NPC to the players, from its row in the combat order (new NPCs start hidden). */
export async function revealNpc(gm: Page, name: string) {
  const row = await openRow(gm, name);
  const show = await hydrated(row.getByRole('button', { name: 'Show', exact: true }));
  await show.click();
  await expect(show).toHaveAttribute('aria-pressed', 'true');
}

export const partyUrl = (id: string, path = '') => `/parties/${id}${path}`;

export const characterUrl = (id: string, tab = '') => `/system/dnd5e/character/${id}${tab}`;

interface Fixtures {
  /** A fresh user, already signed in on `page`. */
  user: TestUser;
  /** Console errors and uncaught exceptions; any of them fails the test (CSP, hydration...). */
  consoleErrors: string[];
  /** Requests to hosts other than the app and Supabase; any of them fails the test (privacy). */
  thirdPartyRequests: string[];
}

export const test = base.extend<Fixtures>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        const text = message.text();
        if (
          message.type() === 'error' &&
          // Chrome also logs every 4xx/5xx response; tests assert expected statuses themselves
          !text.startsWith('Failed to load resource') &&
          // Only `setOffline(true)` makes it: the realtime socket retrying while the test is offline
          !text.includes('net::ERR_INTERNET_DISCONNECTED')
        ) {
          errors.push(text);
        }
      });
      page.on('pageerror', (error) => errors.push(error.message));

      await use(errors);

      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],

  thirdPartyRequests: [
    async ({ page }, use) => {
      const allowed = new Set([
        new URL(BASE_URL).origin,
        new URL(supabaseTestEnv().url).origin,
        // GitHub Sponsors button: an iframe the site embeds on purpose (see frame-src in the CSP)
        'https://github.com',
        'https://github.githubassets.com',
        // Cloudflare Turnstile on the sign-up and password recovery forms
        'https://challenges.cloudflare.com',
        // The party journal: the GM's Google Docs document, embedded on purpose (frame-src in the CSP)
        'https://docs.google.com',
      ]);
      const requests: string[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http') && !allowed.has(url.origin)) requests.push(url.href);
      });

      await use(requests);

      expect(requests, 'requests to third-party hosts').toEqual([]);
    },
    { auto: true },
  ],

  user: async ({ page }, use, testInfo) => {
    const label = testInfo.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 30);
    const user = await createUser(label);
    await signIn(page, user);
    await use(user);
  },
});

export { expect };
