import { afterEach, describe, expect, it, vi } from 'vitest';

import { warnUnknownContentKeys } from './warn-unknown-content-keys';

describe('warnUnknownContentKeys', () => {
  afterEach(() => vi.restoreAllMocks());

  it('escapes each key so a saved value cannot forge a log line', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    warnUnknownContentKeys('spell', ['dnd5e:srd-5.1:spell:x\nFAKE LOG LINE'], []);

    const message = warn.mock.calls[0].join(' ');
    expect(message).not.toContain('\n');
    expect(message).toContain('"dnd5e:srd-5.1:spell:x\\nFAKE LOG LINE"');
  });

  it('cuts long keys and lists at most 20 keys, keeping the full count', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const keys = Array.from({ length: 25 }, (_, i) => `k${i}-${'a'.repeat(200)}`);

    warnUnknownContentKeys('item', keys, []);

    const message = warn.mock.calls[0].join(' ');
    expect(message).toContain('(25)');
    expect(message).toContain('and 5 more');
    expect(message).not.toContain('a'.repeat(101));
  });
});
