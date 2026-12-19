import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ResendEmailService } from './resend-email-service';

const send = vi.fn();

vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

const EMAIL = 'hero@example.com';
const LINK = 'https://rpg.test/en/delete-account?token=the-secret-token';

type Method = keyof Omit<ResendEmailService, 'resend'>;

const EMAILS: [Method, string][] = [
  ['sendConfirmationEmail', 'Confirme seu e-mail - RPG World'],
  ['sendPasswordResetEmail', 'Redefinição de senha - RPG World'],
  ['sendMagicLinkEmail', 'Seu link de acesso - RPG World'],
  ['sendAccountExistsEmail', 'Você já tem uma conta - RPG World'],
  ['sendAccountDeletionEmail', 'Confirme a exclusão da sua conta - RPG World'],
  ['sendPasswordChangedEmail', 'Sua senha foi alterada - RPG World'],
  ['sendFinishSignUpEmail', 'Termine seu cadastro - RPG World'],
];

describe.each(EMAILS)('ResendEmailService.%s', (method, subject) => {
  beforeEach(() => {
    send.mockReset();
  });

  it('envia do remetente configurado, com o assunto no idioma e o link no modelo', async () => {
    send.mockResolvedValue({ error: null });

    await new ResendEmailService('key', 'from@rpg.test')[method](EMAIL, LINK, 'pt');

    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0][0];
    expect(mail.from).toBe('from@rpg.test');
    expect(mail.to).toEqual([EMAIL]);
    expect(mail.subject).toBe(subject);
    expect(mail.react.props).toMatchObject({ link: LINK, locale: 'pt' });
  });

  it('falha quando o provedor devolve erro, sem levar o endereço para o log', async () => {
    send.mockResolvedValue({
      error: { name: 'validation_error', message: `Invalid to: ${EMAIL}` },
    });

    const error: Error = await new ResendEmailService('key', 'from@rpg.test')
      [method](EMAIL, LINK, 'pt')
      .then(
        () => expect.fail('sent'),
        (e) => e,
      );

    expect(error.message).toContain('validation_error');
    expect(error.message).not.toContain(EMAIL);
  });
});
