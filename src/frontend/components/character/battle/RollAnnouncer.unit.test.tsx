import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RollAnnouncer } from './RollAnnouncer';

describe('RollAnnouncer', () => {
  it('região polite com o texto do último resultado', () => {
    const { rerender } = render(<RollAnnouncer text="" />);
    const region = screen.getByTestId('roll-announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    rerender(<RollAnnouncer text="Stealth: 17" />);
    expect(region).toHaveTextContent('Stealth: 17');
  });
});
