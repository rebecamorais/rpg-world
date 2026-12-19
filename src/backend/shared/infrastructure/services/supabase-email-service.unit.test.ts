import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SupabaseEmailService } from './supabase-email-service';

const sendMail = vi.fn();

vi.mock('nodemailer', () => ({
  default: { createTransport: () => ({ sendMail }) },
}));

const EMAIL = 'hero@example.com';
const LINK = 'https://rpg.test/en/delete-account?token=the-secret-token';

const METHODS = [
  'sendConfirmationEmail',
  'sendPasswordResetEmail',
  'sendMagicLinkEmail',
  'sendAccountExistsEmail',
  'sendAccountDeletionEmail',
  'sendPasswordChangedEmail',
  'sendFinishSignUpEmail',
] as const;

// Development only (local Inbucket): every e-mail arrives with the link, and an SMTP that is down
// never breaks the flow that sent it.
describe.each(METHODS)('SupabaseEmailService.%s', (method) => {
  beforeEach(() => {
    sendMail.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('envia o HTML com o link para a conta', async () => {
    await new SupabaseEmailService('from@rpg.test')[method](EMAIL, LINK, 'pt');

    const mail = sendMail.mock.calls[0][0];
    expect(mail.from).toBe('from@rpg.test');
    expect(mail.to).toBe(EMAIL);
    expect(mail.subject).toMatch(/- RPG World$/);
    expect(mail.html).toContain('the-secret-token');
  });

  it('não falha quando o SMTP local está fora do ar', async () => {
    sendMail.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(
      new SupabaseEmailService('from@rpg.test')[method](EMAIL, LINK, 'pt'),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });
});

describe('SupabaseEmailService.sendAccountDeletionEmail', () => {
  beforeEach(() => {
    sendMail.mockReset();
  });

  it('envia o link no e-mail', async () => {
    await new SupabaseEmailService('from@rpg.test').sendAccountDeletionEmail(EMAIL, LINK, 'pt');

    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe(EMAIL);
    expect(mail.html).toContain('the-secret-token');
  });

  it.each([
    ['com sucesso', () => sendMail.mockResolvedValue({})],
    [
      'com falha do SMTP',
      () => sendMail.mockRejectedValue(new Error(`rejected: ${EMAIL} ${LINK}`)),
    ],
  ])('não registra e-mail nem token no console, %s', async (_label, arrange) => {
    arrange();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await new SupabaseEmailService('from@rpg.test').sendAccountDeletionEmail(EMAIL, LINK, 'pt');

    const printed = JSON.stringify([log.mock.calls, warn.mock.calls]);
    expect(printed).not.toContain(EMAIL);
    expect(printed).not.toContain('the-secret-token');
    log.mockRestore();
    warn.mockRestore();
  });
});

describe('SupabaseEmailService.sendPasswordChangedEmail', () => {
  it('avisa da troca, com o link para redefinir', async () => {
    sendMail.mockReset();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    await new SupabaseEmailService('from@rpg.test').sendPasswordChangedEmail(
      EMAIL,
      'https://rpg.test/forgot-password',
      'pt',
    );

    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe(EMAIL);
    expect(mail.subject).toBe('Sua senha foi alterada - RPG World');
    expect(mail.html).toContain('https://rpg.test/forgot-password');
    log.mockRestore();
  });
});
