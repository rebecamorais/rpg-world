import { describe, expect, it } from 'vitest';

import type { GlossaryEntry, LengthBounds } from '../core/contracts';
import { checkGlossary } from './glossary';
import { checkEcho, checkLength, checkTruncation } from './sanity';

const BOUNDS: LengthBounds = {
  minSourceLength: 30,
  errorBelow: 0.5,
  errorAbove: 2,
  warnBelow: 0.75,
  warnAbove: 1.6,
};
const SOURCE = 'You can cast this spell as a ritual, and it lasts for one hour.';

describe('checkLength', () => {
  it('a translation of similar length passes', () => {
    expect(
      checkLength(
        SOURCE,
        'Você pode conjurar esta magia como ritual, e ela dura uma hora.',
        BOUNDS,
      ),
    ).toEqual([]);
  });

  it('far too short or too long bars; a little outside warns', () => {
    expect(checkLength(SOURCE, 'Você pode conjurar.', BOUNDS)[0]).toMatchObject({
      severity: 'error',
    });
    expect(checkLength(SOURCE, SOURCE.repeat(3), BOUNDS)[0]).toMatchObject({ severity: 'error' });
    expect(checkLength(SOURCE, SOURCE.slice(0, 44), BOUNDS)[0]).toMatchObject({
      severity: 'warning',
    });
  });

  it('short sources are not judged', () => {
    expect(checkLength('Save', 'Salvar alterações agora', BOUNDS)).toEqual([]);
  });
});

describe('checkEcho', () => {
  const patterns = [/marcadores permitidos/i, /^(?:aqui está|tradução:)/i];

  it('instruction text in the answer is an error, unless the source has it', () => {
    expect(
      checkEcho('Fix it.', 'Os marcadores permitidos são <t0>.', patterns, 'instruction-echo')[0],
    ).toMatchObject({
      check: 'instruction-echo',
      severity: 'error',
    });
    expect(
      checkEcho('Tradução: the word', 'Tradução: a palavra', patterns, 'instruction-echo'),
    ).toEqual([]);
  });
});

describe('checkTruncation', () => {
  it('a model that stopped for any reason other than stop is an error', () => {
    expect(
      checkTruncation({ source: SOURCE, target: 'Você pode.', finishReason: 'length' })[0],
    ).toMatchObject({
      check: 'truncated',
      severity: 'error',
    });
  });

  it('an empty answer is an error', () => {
    expect(checkTruncation({ source: SOURCE, target: '  ' })[0]).toMatchObject({ check: 'empty' });
  });

  it('a sentence cut in the middle is an error', () => {
    expect(
      checkTruncation({ source: SOURCE, target: 'Você pode conjurar esta magia como' })[0],
    ).toMatchObject({
      check: 'truncated',
    });
  });

  it('a complete answer passes', () => {
    expect(
      checkTruncation({ source: SOURCE, target: 'Dura uma hora.', finishReason: 'stop' }),
    ).toEqual([]);
    expect(checkTruncation({ source: 'Close', target: 'Fechar' })).toEqual([]);
    // short labels and abbreviations are not sentences
    expect(checkTruncation({ source: 'Pass. Perc.', target: 'Perc. passiva' })).toEqual([]);
    expect(checkTruncation({ source: 'Level {level}', target: '{level}º nível' })).toEqual([]);
  });
});

describe('checkGlossary', () => {
  const entry = (over: Partial<GlossaryEntry>): GlossaryEntry => ({
    id: 'saving throw',
    target: 'salvaguarda',
    status: 'approved',
    enforcement: 'required',
    scope: [],
    source: /saving throws?/i,
    accepted: /salvaguardas?/i,
    ...over,
  });
  const run = (entries: GlossaryEntry[], target: string, kind = 'rules') =>
    checkGlossary('Make a Wisdom saving throw.', target, entries, kind).map(
      (i) => `${i.check}:${i.severity}`,
    );

  it('an approved required term missing is an error', () => {
    expect(run([entry({})], 'Faça um teste de resistência de Sabedoria.')).toEqual([
      'glossary:error',
    ]);
    expect(run([entry({})], 'Faça uma salvaguarda de Sabedoria.')).toEqual([]);
  });

  it('a contextual term or a proposed one missing is a warning; advisory is silent', () => {
    expect(run([entry({ enforcement: 'contextual' })], 'Faça um teste.')).toEqual([
      'glossary:warning',
    ]);
    expect(run([entry({ status: 'proposed' })], 'Faça um teste.')).toEqual(['glossary:warning']);
    expect(run([entry({ enforcement: 'advisory' })], 'Faça um teste.')).toEqual([]);
  });

  it('applies only to its scope', () => {
    expect(run([entry({ scope: ['ui'] })], 'Faça um teste.')).toEqual([]);
    expect(run([entry({ scope: ['ui'] })], 'Faça um teste.', 'ui')).toEqual(['glossary:error']);
  });
});
