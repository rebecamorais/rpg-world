import { describe, expect, it } from 'vitest';

import { undisclosedWhat } from './undisclosed-action';

describe('undisclosedWhat', () => {
  it.each([
    ['action:gen:dnd5e:srd-5.1:item:dagger:melee:attack', 'action:undisclosed:attack'],
    ['action:00000000-0000-4000-8000-000000000001:attack', 'action:undisclosed:attack'],
    // The damage line goes too: it would tell a second damage exists
    ['action:gen:dnd5e:srd-5.1:item:longsword:melee:damage:1', 'action:undisclosed:damage:0'],
    ['action:00000000-0000-4000-8000-000000000001:damage:12', 'action:undisclosed:damage:0'],
    // A spell attack names the spell; it says only "attack", not even that it was a spell
    ['spell:dnd5e:srd-5.1:spell:fire-bolt:attack', 'action:undisclosed:attack'],
    [
      'spell:dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001:attack',
      'action:undisclosed:attack',
    ],
  ])('%s vira %s', (what, expected) => {
    expect(undisclosedWhat(what)).toBe(expected);
  });

  it.each([
    'skill:stealth',
    'save:DEX',
    'initiative',
    'free:1d20 + DEX',
    // Only a whole action id counts, from its start to its end
    'free:action:x:attack',
    'action:x:attack:more',
    'free:spell:x:attack',
  ])('%s não nomeia ação nenhuma: fica igual', (what) => {
    expect(undisclosedWhat(what)).toBe(what);
  });
});
