import { describe, expect, it } from 'vitest';

import type { ValidationProfile } from '../core/contracts';
import { validate } from './validate';

// A project whose markup is [[id|display]].
const LINK = /\[\[([^|\]]+)(?:\|([^\]]*))?\]\]/g;
const toy: ValidationProfile = {
  kind: 'rules',
  targetLocale: 'pt-BR',
  icu: false,
  markup: {
    keys: (text) => [...text.matchAll(LINK)].map((m) => m[1].toLowerCase()).sort(),
    broken: (text) => (/\[\[|\]\]/.test(text.replace(LINK, '')) ? ['broken link'] : []),
    plain: (text) => text.replace(LINK, (_, id: string, shown?: string) => shown || id),
    spans: LINK,
  },
  verbatim: [{ name: 'dice', pattern: /\b\d*d\d+\b/gi }],
  length: { minSourceLength: 30, errorBelow: 0.5, errorAbove: 2, warnBelow: 0.75, warnAbove: 1.6 },
  echo: [/marcadores permitidos/i],
  refusal: [/não (?:tenho a capacidade|posso traduzir)/i],
  glossary: [
    {
      id: 'saving throw',
      target: 'salvaguarda',
      status: 'approved',
      enforcement: 'required',
      scope: [],
      source: /saving throws?/i,
      accepted: /salvaguardas?/i,
    },
  ],
};
const SOURCE = 'Make a saving throw against [[poison]] or take 2d6 damage for 10 minutes.';
const GOOD = 'Faça uma salvaguarda contra [[poison|veneno]] ou sofra 2d6 de dano por 10 minutos.';
const errors = (target: string, profile = toy) =>
  validate({ source: SOURCE, target }, profile)
    .issues.filter((i) => i.severity === 'error')
    .map((i) => i.check);

describe('validate', () => {
  it('a good translation passes', () => {
    expect(validate({ source: SOURCE, target: GOOD }, toy)).toEqual({ ok: true, issues: [] });
  });

  it('markup identifier changed or invented', () => {
    expect(errors(GOOD.replace('[[poison|', '[[veneno|'))).toContain('tags');
    expect(errors(`${GOOD} [[saving throw]]`)).toContain('tags');
  });

  it('broken markup', () => {
    expect(errors(GOOD.replace('veneno]]', 'veneno]'))).toContain('markup');
  });

  it('dice and numbers', () => {
    expect(errors(GOOD.replace('2d6', '1d6'))).toContain('dice');
    expect(errors(GOOD.replace('10 minutos', '1 minuto'))).toContain('numbers');
  });

  it('a refusal or an echoed instruction', () => {
    expect(
      errors(
        'Não tenho a capacidade de traduzir este texto sobre salvaguarda e 2d6 por 10 minutos.',
      ),
    ).toContain('refusal');
    expect(
      errors('Resposta inválida. Os marcadores permitidos são [[poison]], 2d6, 10, salvaguarda.'),
    ).toContain('instruction-echo');
  });

  it('a cut answer', () => {
    expect(
      errors('Faça uma salvaguarda contra [[poison|veneno]] ou sofra 2d6 de dano por 10'),
    ).toContain('truncated');
    expect(validate({ source: SOURCE, target: GOOD, finishReason: 'length' }, toy).ok).toBe(false);
  });

  it('the glossary is read on plain text', () => {
    expect(errors(GOOD.replace('salvaguarda', 'teste de resistência'))).toEqual(['glossary']);
  });

  it('ICU when the profile asks for it', () => {
    const ui = { ...toy, icu: true, glossary: [] };
    expect(
      validate({ source: 'Pay {coin}', target: 'Pague {moeda}' }, ui).issues.map((i) => i.check),
    ).toEqual(['icu-structure']);
  });
});
