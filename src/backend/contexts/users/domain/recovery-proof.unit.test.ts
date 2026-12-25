import { describe, expect, it } from 'vitest';

import { RECOVERY_PROOF_TTL_MS, RecoveryProofs } from './recovery-proof';

const SECRET = 'a-server-secret-of-some-length-1234';
let clock = 1_000_000;
const proofs = new RecoveryProofs(SECRET, () => clock);

describe('RecoveryProofs', () => {
  it('aceita a prova da própria conta e da própria sessão', () => {
    clock = 1_000_000;
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    expect(proofs.verify(proof, 'user-1', 'session-1', 'v1')).toBe(true);
  });

  it('recusa a prova de outra conta ou de outra sessão', () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    expect(proofs.verify(proof, 'user-2', 'session-1', 'v1')).toBe(false);
    expect(proofs.verify(proof, 'user-1', 'session-2', 'v1')).toBe(false);
  });

  it('recusa a prova quando a conta mudou desde que foi emitida (uso único)', () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    expect(proofs.verify(proof, 'user-1', 'session-1', 'v2')).toBe(false);
  });

  it('recusa a prova depois dos 15 minutos', () => {
    clock = 1_000_000;
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    clock += RECOVERY_PROOF_TTL_MS - 1;
    expect(proofs.verify(proof, 'user-1', 'session-1', 'v1')).toBe(true);
    clock += 1;
    expect(proofs.verify(proof, 'user-1', 'session-1', 'v1')).toBe(false);
  });

  it('renova a prova para o estado novo sem estender a validade', () => {
    clock = 1_000_000;
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    clock += 5 * 60 * 1000;

    const renewed = proofs.renew(proof, 'user-1', 'session-1', 'v1', 'v2')!;

    expect(proofs.verify(renewed.proof, 'user-1', 'session-1', 'v2')).toBe(true);
    expect(proofs.verify(renewed.proof, 'user-1', 'session-1', 'v1')).toBe(false);
    expect(renewed.maxAgeSeconds).toBe(10 * 60);
    // Same expiry: it dies when the original would have
    clock = 1_000_000 + RECOVERY_PROOF_TTL_MS;
    expect(proofs.verify(renewed.proof, 'user-1', 'session-1', 'v2')).toBe(false);
  });

  it('não renova uma prova que já não vale', () => {
    clock = 1_000_000;
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    expect(proofs.renew(proof, 'user-1', 'session-1', 'v0', 'v2')).toBeNull();
    expect(proofs.renew(proof, 'user-2', 'session-1', 'v1', 'v2')).toBeNull();
    expect(proofs.renew(undefined, 'user-1', 'session-1', 'v1', 'v2')).toBeNull();
  });

  it('recusa a validade estendida à mão e a assinatura adulterada', () => {
    clock = 1_000_000;
    const [exp, mac] = proofs.issue('user-1', 'session-1', 'v1').split('.');

    expect(proofs.verify(`${Number(exp) + 10_000_000}.${mac}`, 'user-1', 'session-1', 'v1')).toBe(
      false,
    );
    expect(proofs.verify(`${exp}.${mac!.slice(0, -2)}AA`, 'user-1', 'session-1', 'v1')).toBe(false);
  });

  it('recusa a prova assinada com outro segredo', () => {
    const other = new RecoveryProofs('another-server-secret-of-length-99', () => clock);

    expect(
      proofs.verify(other.issue('user-1', 'session-1', 'v1'), 'user-1', 'session-1', 'v1'),
    ).toBe(false);
  });

  it.each([undefined, '', 'x', 'a.b.c', '123.', '.abc', '-5.abc', `${'9'.repeat(40)}.abc`])(
    'recusa lixo como prova: %s',
    (garbage) => {
      expect(proofs.verify(garbage, 'user-1', 'session-1', 'v1')).toBe(false);
    },
  );

  it('exige um segredo de verdade', () => {
    expect(() => new RecoveryProofs(undefined)).toThrow();
    expect(() => new RecoveryProofs('short')).toThrow();
  });

  it('aceita um segredo de 16 caracteres, recusa o de 15 e diz por quê', () => {
    expect(() => new RecoveryProofs('x'.repeat(16))).not.toThrow();
    expect(() => new RecoveryProofs('x'.repeat(15))).toThrow(
      'Recovery proofs need a server secret of 16+ characters',
    );
  });

  // The proof is exactly "<exp>.<mac>": anything around a valid pair is refused, even when
  // Number() would still read the same expiry out of it
  it.each([
    ['um pedaço a mais', (exp: string, mac: string) => `${exp}.${mac}.extra`],
    ['um espaço antes da validade', (exp: string, mac: string) => ` ${exp}.${mac}`],
    ['um espaço depois da validade', (exp: string, mac: string) => `${exp} .${mac}`],
    ['um sinal na validade', (exp: string, mac: string) => `+${exp}.${mac}`],
  ])('recusa a prova válida com %s', (_, tamper) => {
    clock = 1_000_000;
    const [exp, mac] = proofs.issue('user-1', 'session-1', 'v1').split('.');
    expect(proofs.verify(`${exp}.${mac}`, 'user-1', 'session-1', 'v1')).toBe(true);

    expect(proofs.verify(tamper(exp!, mac!), 'user-1', 'session-1', 'v1')).toBe(false);
  });

  // Pins the key derivation (HKDF label and salt) and what is signed, so neither changes by
  // accident. A change on purpose is safe: it only refuses the proofs of the last 15 minutes
  // (whoever is choosing a new password at that moment), and this value is updated with it
  it('assina sempre do mesmo jeito para o mesmo segredo', () => {
    clock = 1_000_000;

    expect(proofs.issue('user-1', 'session-1', 'v1')).toBe(
      '1900000.w3UKp5NtiptMKiLlWOfFivU54nkxxHdv3cbv1KUiY8o',
    );
  });
});
