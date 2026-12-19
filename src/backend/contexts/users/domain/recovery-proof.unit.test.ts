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
});
