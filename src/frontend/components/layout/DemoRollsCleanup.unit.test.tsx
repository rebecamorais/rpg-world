import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DemoRollsCleanup } from './DemoRollsCleanup';

describe('DemoRollsCleanup', () => {
  it('apaga o histórico do demo ao montar o app, e só ele', () => {
    localStorage.setItem('rpgworld:rolls:demo', '{}');
    localStorage.setItem('rpgworld:rolls:u1', '{}');
    render(<DemoRollsCleanup />);
    expect(localStorage.getItem('rpgworld:rolls:demo')).toBeNull();
    expect(localStorage.getItem('rpgworld:rolls:u1')).toBe('{}');
    localStorage.clear();
  });
});
