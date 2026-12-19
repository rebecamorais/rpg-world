import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('art-loader', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('./art');
  });

  it('draws nothing, without an error, while the chunk cannot be fetched, and draws once it can', async () => {
    let offline = true;
    vi.doMock('./art', () => {
      if (offline) throw new Error('Failed to fetch dynamically imported module');
      return { ART: { 'flame-ribbons': { viewBox: '0 0 1 1', markup: '<path d="M0 0"/>' } } };
    });
    const { EffectArt } = await import('./EffectArt');
    const { loadArt } = await import('./art-loader');

    const { container } = render(<EffectArt name="flame-ribbons" />);
    await loadArt();
    expect(container.querySelector('svg')).toBeNull();

    offline = false;
    await loadArt();
    await waitFor(() =>
      expect(container.querySelector('svg[data-art="flame-ribbons"]')).not.toBeNull(),
    );
  });
});
