import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackStatus, FeedbackType, NewFeedback } from '../domain/Feedback';
import { FeedbackError, FeedbackErrorCodes } from '../domain/FeedbackError';
import { FeedbackRepository } from '../domain/feedback.repo';
import { SubmitFeedbackUseCase } from './submit-feedback.use-case';

const FEEDBACK: NewFeedback = {
  email: 'visitor@example.com',
  type: FeedbackType.BUG,
  message: 'The spell list does not load.',
};

describe('SubmitFeedbackUseCase', () => {
  const save = vi.fn();
  const useCase = new SubmitFeedbackUseCase({ save } as FeedbackRepository);

  beforeEach(() => {
    save.mockReset();
    save.mockImplementation(async (feedback: NewFeedback) => ({
      ...feedback,
      id: 'f1',
      status: FeedbackStatus.OPEN,
      createdAt: new Date(),
    }));
  });

  // The console spies come off even when an assertion fails
  afterEach(() => vi.restoreAllMocks());

  it('grava o feedback válido', async () => {
    const saved = await useCase.execute(FEEDBACK);

    expect(saved.id).toBe('f1');
    expect(save).toHaveBeenCalledWith(FEEDBACK);
  });

  it('avisa o notificador com o feedback gravado', async () => {
    const notify = vi.fn().mockResolvedValue(undefined);
    const withNotifier = new SubmitFeedbackUseCase({ save } as FeedbackRepository, { notify });

    const saved = await withNotifier.execute(FEEDBACK);

    expect(notify).toHaveBeenCalledWith(saved);
  });

  it('não falha o envio quando o notificador falha', async () => {
    const notify = vi.fn().mockRejectedValue(new Error('Discord fora do ar'));
    const withNotifier = new SubmitFeedbackUseCase({ save } as FeedbackRepository, { notify });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(withNotifier.execute(FEEDBACK)).resolves.toMatchObject({ id: 'f1' });
    // The failure is not swallowed in silence: it goes to the server log
    expect(logged).toHaveBeenCalledExactlyOnceWith(
      'Feedback notification failed:',
      expect.objectContaining({ message: 'Discord fora do ar' }),
    );
  });

  it('sem notificador, grava e não registra erro nenhum', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(useCase.execute(FEEDBACK)).resolves.toMatchObject({ id: 'f1' });
    expect(logged).not.toHaveBeenCalled();
  });

  it('aceita a mensagem com exatamente 10 caracteres e recusa a de 9', async () => {
    await expect(useCase.execute({ ...FEEDBACK, message: '1234567890' })).resolves.toMatchObject({
      id: 'f1',
    });
    await expect(useCase.execute({ ...FEEDBACK, message: '123456789' })).rejects.toMatchObject({
      code: FeedbackErrorCodes.MESSAGE_TOO_SHORT,
    });
  });

  it.each([
    ['e-mail inválido', { email: 'not-an-email' }, FeedbackErrorCodes.INVALID_EMAIL],
    ['mensagem curta', { message: 'too short' }, FeedbackErrorCodes.MESSAGE_TOO_SHORT],
  ])('recusa %s com erro de validação traduzível', async (_label, override, code) => {
    const error = await useCase.execute({ ...FEEDBACK, ...override }).catch((e) => e);

    expect(error).toBeInstanceOf(FeedbackError);
    expect(error.code).toBe(code);
    expect(error.kind).toBe('validation');
    expect(save).not.toHaveBeenCalled();
  });
});
