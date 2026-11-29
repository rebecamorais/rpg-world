import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
  conditionDataSchema,
  conditionTextSchema,
  conditionTranslationSchema,
} from '@shared/systems/dnd5e/content/condition.schema';

import { loadSource, loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const schemas = {
  data: conditionDataSchema,
  text: conditionTextSchema,
  translation: conditionTranslationSchema,
};
const toEdition = (value: string) => value;

describe('loadSources', () => {
  it('loads every source of a type in manifest order', () => {
    const sources = loadSources('condition', schemas, toEdition);
    expect(sources.map((source) => source.source)).toEqual(['srd-5.1', 'srd-5.2']);
    expect(sources.map((source) => source.edition)).toEqual(['2014', '2024']);
    for (const source of sources) {
      expect(source.data.length).toBeGreaterThan(0);
      expect(Object.keys(source.translations)).toEqual(['pt']);
    }
  });
});

describe('loadSource', () => {
  it('throws on an unknown source or type', () => {
    expect(() => loadSource('nope', 'condition', schemas, toEdition)).toThrow(/nope/);
    expect(() => loadSource('srd-5.1', 'nope', schemas, toEdition)).toThrow(/srd-5\.1.*nope/);
    expect(() => loadSource('__proto__', 'condition', schemas, toEdition)).toThrow();
  });

  it('rejects data that fails the schema', () => {
    const strict = { ...schemas, data: z.object({ id: z.string(), missing: z.string() }) };
    expect(() => loadSource('srd-5.1', 'condition', strict, toEdition)).toThrow(
      /srd-5\.1.*condition/,
    );
  });
});
