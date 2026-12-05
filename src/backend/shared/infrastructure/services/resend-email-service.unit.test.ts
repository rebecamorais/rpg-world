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

// Each e-mail: the template prop that carries the link, and which field of the provider's error
// goes into the thrown message. The newer ones keep only the name, which never repeats the address.
const EMAILS: [Method, string, string, 'message' | 'name'][] = [
  ['sendConfirmationEmail', 'confirmationLink', 'Confirme seu e-mail - RPG World', 'message'],
  ['sendPasswordResetEmail', 'resetLink', 'Redefinição de senha - RPG World', 'message'],
  ['sendMagicLinkEmail', 'signInLink', 'Seu link de acesso - RPG World', 'message'],
  ['sendAccountExistsEmail', 'forgotPasswordLink', 'Você já tem uma conta - RPG World', 'message'],
  [
    'sendAccountDeletionEmail',
    'confirmLink',
    'Confirme a exclusão da sua conta - RPG World',
    'name',
  ],
  ['sendPasswordChangedEmail', 'forgotPasswordLink', 'Sua senha foi alterada - RPG World', 'name'],
  ['sendFinishSignUpEmail', 'finishLink', 'Termine seu cadastro - RPG World', 'name'],
];

describe.each(EMAILS)('ResendEmailService.%s', (method, linkProp, subject, errorField) => {
  beforeEach(() => {
    send.mockReset();
  });

  it('envia do remetente configurado, com o assunto e o link no modelo', async () => {
    send.mockResolvedValue({ error: null });

    await new ResendEmailService('key', 'from@rpg.test')[method](EMAIL, LINK);

    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0][0];
    expect(mail.from).toBe('from@rpg.test');
    expect(mail.to).toEqual([EMAIL]);
    expect(mail.subject).toBe(subject);
    expect(mail.react.props[linkProp]).toBe(LINK);
  });

  it(`falha quando o provedor devolve erro, com o ${errorField} do erro`, async () => {
    send.mockResolvedValue({ error: { name: 'validation_error', message: 'bad request' } });

    const sending = new ResendEmailService('key', 'from@rpg.test')[method](EMAIL, LINK);

    await expect(sending).rejects.toThrow(
      errorField === 'name' ? 'validation_error' : 'bad request',
    );
  });
});

describe('ResendEmailService.sendAccountDeletionEmail', () => {
  beforeEach(() => {
    send.mockReset();
  });

  it('envia para a conta, com o link no modelo', async () => {
    send.mockResolvedValue({ error: null });

    await new ResendEmailService('key', 'from@rpg.test').sendAccountDeletionEmail(EMAIL, LINK);

    const mail = send.mock.calls[0][0];
    expect(mail.to).toEqual([EMAIL]);
    expect(mail.react.props.confirmLink).toBe(LINK);
  });

  it('o erro do provedor não leva o endereço para o log', async () => {
    send.mockResolvedValue({
      error: { name: 'validation_error', message: `Invalid to: ${EMAIL}` },
    });

    const error = await new ResendEmailService('key', 'from@rpg.test')
      .sendAccountDeletionEmail(EMAIL, LINK)
      .catch((e: Error) => e);

    expect((error as Error).message).toContain('validation_error');
    expect((error as Error).message).not.toContain(EMAIL);
  });
});
