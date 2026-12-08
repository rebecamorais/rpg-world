import { describe, expect, it, vi } from 'vitest';

import { contentIdFromName } from '@shared/content/content-key';
import { tagsOf } from '@shared/content/tags';
import {
  actionDataSchema,
  ruleDataSchema,
  ruleTextSchema,
  ruleTranslationSchema,
  senseDataSchema,
  statusDataSchema,
} from '@shared/systems/dnd5e/content/rule.schema';

import { CONTENT_FILES } from './content-index.generated';
import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const schemas = { text: ruleTextSchema, translation: ruleTranslationSchema };
const rules = loadSources('rule', { data: ruleDataSchema, ...schemas }, (value) => value);
const actions = loadSources('action', { data: actionDataSchema, ...schemas }, (value) => value);
const statuses = loadSources('status', { data: statusDataSchema, ...schemas }, (value) => value);
const senses = loadSources('sense', { data: senseDataSchema, ...schemas }, (value) => value);

const summary = (sources: { source: string; data: unknown[]; translations: object }[]) =>
  sources.map((s) => [s.source, s.data.length, Object.keys(s.translations)]);

/** Every English text of a source, all types, as one list of strings. */
function englishTexts(source: string): string[] {
  const texts = Object.values(CONTENT_FILES[source]).map((file) => file.texts);
  const strings: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === 'string') strings.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(texts);
  return strings;
}

// No catalog reads them yet (clickable tags come later): this keeps a bad hand edit or Weblate push out of CI
describe('glossário, ações, estados e sentidos pelo carregador', () => {
  it('as fontes carregam e passam nos schemas, em en e pt', () => {
    // 5.1: its rules sections (no glossary); 5.2: the glossary and Multiclassing
    expect(summary(rules)).toEqual([
      ['srd-5.1', 47, ['pt']],
      ['srd-5.2', 116, ['pt']],
    ]);
    expect(summary(actions)).toEqual([
      ['srd-5.1', 19, ['pt']],
      ['srd-5.2', 17, ['pt']],
    ]);
    expect(summary(statuses)).toEqual([
      ['srd-5.1', 2, ['pt']],
      ['srd-5.2', 3, ['pt']],
    ]);
    expect(summary(senses)).toEqual([
      ['srd-5.1', 4, ['pt']],
      ['srd-5.2', 4, ['pt']],
    ]);
  });

  it('Inspiração de 2014 no 5.1, separada da Inspiração Heroica de 2024; Multiclasse nas duas', () => {
    const ids = (source: string) => rules.find((s) => s.source === source)?.data.map((r) => r.id);
    expect(ids('srd-5.1')).toEqual(expect.arrayContaining(['inspiration', 'multiclassing']));
    expect(ids('srd-5.1')).not.toContain('heroic-inspiration');
    expect(ids('srd-5.2')).toEqual(expect.arrayContaining(['heroic-inspiration', 'multiclassing']));
    expect(ids('srd-5.2')).not.toContain('inspiration');
  });

  it('as seções de regras do 5.1 não repetem o que já está em ações, estados e sentidos', () => {
    // Plan 2026-12-08-srd-completude: these SRD subsections are actions.json, statuses.json and
    // senses.json, so the sections leave them out
    const elsewhere = [
      'Opportunity Attacks.',
      'Two-Weapon Fighting.',
      'Grappling.',
      'Shoving a Creature.',
      'Surprise.',
      'Other Activity on Your Turn.',
      'Concentration.',
      'Blindsight.',
      'Darkvision.',
      'Tremorsense.',
      'Truesight.',
    ];
    // The monster rules (p. 257) print their own Blindsight, Darkvision and Truesight; senses.json
    // has the p. 86 ones, and Tremorsense from p. 257
    const monsterSenses = ['Blindsight.', 'Darkvision.', 'Truesight.'];
    const texts = rules.find((s) => s.source === 'srd-5.1')?.texts ?? {};
    const repeated = Object.entries(texts).flatMap(([id, text]) =>
      (text.description ?? '')
        .split('\n')
        .filter((line) =>
          elsewhere.some(
            (title) =>
              line.startsWith(title) && !(id === 'monsters' && monsterSenses.includes(title)),
          ),
        )
        .map((line) => `${id}: ${line.slice(0, 40)}`),
    );
    expect(repeated).toEqual([]);
  });

  it('as seções vindas dos livros não citam os livros por tag nem trazem frase partida por ponto', () => {
    // The 5etools book text has "class. having" where the PDF has "class, having" (plan 2026-12-08-srd-completude)
    const sections = [
      ...Object.values(rules.find((s) => s.source === 'srd-5.1')?.texts ?? {}),
      rules.find((s) => s.source === 'srd-5.2')?.texts.multiclassing,
    ];
    const found = sections.flatMap((text) => {
      const description = text?.description ?? '';
      return [
        ...(description.match(/\{@book [^}]*\}/g) ?? []),
        // "20 by 20 ft. or larger" is the abbreviation
        ...(description.match(/(?<!\bft)\. [a-z]+/g) ?? []),
      ];
    });
    expect(found).toEqual([]);
  });

  it('os sentidos têm os ids das chaves de sentido das criaturas', () => {
    const ids = ['blindsight', 'darkvision', 'tremorsense', 'truesight'];
    for (const source of senses) expect(source.data.map((s) => s.id)).toEqual(ids);
    for (const [source, files] of Object.entries(CONTENT_FILES)) {
      const keys = new Set(
        (files.creature.data as { senses?: object }[]).flatMap((c) => Object.keys(c.senses ?? {})),
      );
      expect([source, [...keys].filter((key) => !ids.includes(key))]).toEqual([source, []]);
    }
  });

  it('só texto do SRD: nenhum texto cita os livros pagos', () => {
    // The SRD (CC-BY) never names them; the 5etools PHB/XPHB texts sometimes do (decision 6 of the plan)
    const books = /Player's Handbook|Dungeon Master's Guide|Monster Manual/;
    const cited = [rules, actions, statuses, senses].flatMap((sources) =>
      sources.flatMap((source) =>
        Object.entries(source.texts)
          .filter(([, text]) => books.test(`${text.name}\n${text.description}`))
          .map(([id]) => `${source.source}/${id}`),
      ),
    );
    expect(cited).toEqual([]);
  });

  it('o veja também de uma ação aponta para uma ação da mesma fonte', () => {
    for (const source of actions) {
      const ids = new Set(source.data.map((a) => a.id));
      expect(source.data.flatMap((a) => a.seeAlso ?? []).filter((id) => !ids.has(id))).toEqual([]);
    }
  });

  it.each([
    // Weapon mastery lives in the SRD's Equipment chapter ("Mastery Properties"), not the glossary
    ['srd-5.2', ['variantrule weapon mastery properties']],
    ['srd-5.1', []],
  ])('%s: toda tag de regra, ação, estado ou sentido acha a sua entrada', (source, expected) => {
    // What a later PR needs to make {@variantrule}, {@action}, {@status} and {@sense} clickable
    const files = { variantrule: rules, action: actions, status: statuses, sense: senses };
    const missing = new Set<string>();
    for (const text of englishTexts(source)) {
      for (const tag of tagsOf(text)) {
        if (!Object.hasOwn(files, tag.tag)) continue;
        const ids = files[tag.tag as keyof typeof files].find((s) => s.source === source);
        if (!ids?.data.some((entry) => entry.id === contentIdFromName(tag.target)))
          missing.add(`${tag.tag} ${tag.target}`);
      }
    }
    expect([...missing].sort()).toEqual(expected);
  });
});
