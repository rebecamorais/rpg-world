import { describe, expect, it } from 'vitest';

import { buildGlobalErrorMessages } from '../../../scripts/global-error-messages';
import { GLOBAL_ERROR_MESSAGES } from './global-error-messages.generated';

describe('textos da página de erro global', () => {
  it('são os de messages/en.json e pt.json (rode `npm run messages:global-error` se falhar)', () => {
    expect(GLOBAL_ERROR_MESSAGES).toEqual(buildGlobalErrorMessages());
  });
});
