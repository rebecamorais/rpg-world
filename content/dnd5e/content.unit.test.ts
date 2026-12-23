import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { contentIdFromName } from '@shared/content/content-key';
import { stripTags, tagsOf } from '@shared/content/tags';
import {
  type ClassData,
  classDataSchema,
  classTextSchema,
  classTranslationSchema,
} from '@shared/systems/dnd5e/content/class.schema';
import {
  conditionDataSchema,
  conditionTextSchema,
  conditionTranslationSchema,
} from '@shared/systems/dnd5e/content/condition.schema';
import {
  spellDataSchema,
  spellTextSchema,
  spellTranslationSchema,
} from '@shared/systems/dnd5e/content/spell.schema';

import type { ClassBook } from '../../scripts/content/5etools-classes';
import { CLASS_RESOURCES } from '../../scripts/content/class-resources';
import {
  SAVED_CONTENT_KEYS_FILE,
  readSavedKeys,
  servedContentKeys,
} from '../../scripts/content/saved-content-keys';

const read = (source: string, file: string): unknown =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, source, file), 'utf8'));

const spellsOf = (source: string) => z.array(spellDataSchema).parse(read(source, 'spells.json'));
const textsOf = (source: string, locale: string) =>
  z
    .record(z.string(), locale === 'en' ? spellTextSchema : spellTranslationSchema)
    .parse(read(source, `i18n/${locale}/spells.json`));

const conditionsOf = (source: string) =>
  z.array(conditionDataSchema).parse(read(source, 'conditions.json'));
const conditionTextsOf = (source: string, locale: string) =>
  z
    .record(z.string(), locale === 'en' ? conditionTextSchema : conditionTranslationSchema)
    .parse(read(source, `i18n/${locale}/conditions.json`));

const classesOf = (source: string) => z.array(classDataSchema).parse(read(source, 'classes.json'));
const classTextsOf = (source: string, locale: string) =>
  z
    .record(z.string(), locale === 'en' ? classTextSchema : classTranslationSchema)
    .parse(read(source, `i18n/${locale}/classes.json`));
const englishClassTextsOf = (source: string) =>
  z.record(z.string(), classTextSchema).parse(read(source, 'i18n/en/classes.json'));

/** Class texts are nested (class → features → id): as flat records of fields, keyed by path. */
function flatTexts(texts: object, path = ''): Record<string, Record<string, string | undefined>> {
  const fields: Record<string, string> = {};
  const nested = Object.entries(texts).flatMap(([key, value]) => {
    if (typeof value === 'string') fields[key] = value;
    return value && typeof value === 'object'
      ? Object.entries(flatTexts(value, path ? `${path}/${key}` : key))
      : [];
  });
  return Object.fromEntries([...(Object.keys(fields).length ? [[path, fields]] : []), ...nested]);
}

const SOURCES = ['srd-5.1', 'srd-5.2'];

describe.each([
  { source: 'srd-5.1', count: 319 },
  { source: 'srd-5.2', count: 339 },
])('magias do $source', ({ source, count }) => {
  const spells = spellsOf(source);

  it('toda magia passa no schema e os ids são únicos', () => {
    expect(spells).toHaveLength(count);
    expect(new Set(spells.map((s) => s.id)).size).toBe(spells.length);
  });

  it('toda magia tem texto em inglês', () => {
    const en = textsOf(source, 'en');
    expect(spells.filter((s) => !en[s.id]).map((s) => s.id)).toEqual([]);
  });

  it('as traduções só têm ids que existem', () => {
    const ids = new Set(spells.map((s) => s.id));
    for (const locale of ['en', 'pt']) {
      expect(Object.keys(textsOf(source, locale)).filter((id) => !ids.has(id))).toEqual([]);
    }
  });

  it('toda reação diz quando é usada', () => {
    const en = textsOf(source, 'en');
    expect(spells.filter((s) => s.castingTime === 'reaction' && !en[s.id].trigger)).toEqual([]);
  });

  it('Plant Growth tem os dois tempos de conjuração', () => {
    expect(spells.find((s) => s.id === 'plant-growth')?.extraCastingTimes).toEqual([
      { castingTime: 'hour', castingValue: 8 },
    ]);
  });

  // Markup that loses its braces but not its meaning: a filter (type=beast), a DC without "DC"
  it('nenhum texto em inglês tem resto de marcação sem chaves', () => {
    const en = textsOf(source, 'en');
    const leaked = Object.entries(en)
      .filter(([, text]) =>
        Object.values(text).some((value) => {
          const plain = stripTags(value ?? '');
          return (
            /\b[a-z]+=\S/.test(plain) ||
            /\b(a|an) \d+ (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/.test(
              plain,
            )
          );
        }),
      )
      .map(([id]) => id);
    expect(leaked).toEqual([]);
  });

  // The first 5.1 texts came from a scanned page: "10 feet o f that side", "1dl0", "10d 10"
  it('nenhum texto em inglês tem resto de digitalização', () => {
    const scanned = Object.entries(textsOf(source, 'en'))
      .filter(([, text]) =>
        Object.values(text).some((value) => /\bo f\b|\dd?l\d|\dd \d|\bd \d/.test(value ?? '')),
      )
      .map(([id]) => id);
    expect(scanned).toEqual([]);
  });
});

describe.each(SOURCES)('condições do %s', (source) => {
  const conditions = conditionsOf(source);

  it('toda condição passa no schema, os ids são únicos e são 15', () => {
    expect(conditions).toHaveLength(15);
    expect(new Set(conditions.map((c) => c.id)).size).toBe(conditions.length);
  });

  it('toda condição tem texto em inglês', () => {
    const en = conditionTextsOf(source, 'en');
    expect(conditions.filter((c) => !en[c.id]).map((c) => c.id)).toEqual([]);
  });

  it('as traduções só têm ids que existem', () => {
    const ids = new Set(conditions.map((c) => c.id));
    for (const locale of ['en', 'pt']) {
      expect(Object.keys(conditionTextsOf(source, locale)).filter((id) => !ids.has(id))).toEqual(
        [],
      );
    }
  });

  it('só a exaustão tem nível, de 1 a 6', () => {
    expect(conditions.find((c) => c.id === 'exhaustion')?.maxLevel).toBe(6);
    expect(conditions.filter((c) => c.maxLevel && c.id !== 'exhaustion')).toEqual([]);
    expect(conditions.find((c) => c.id === 'exhaustion')?.exhaustion?.kind).toBe(
      source === 'srd-5.1' ? 'table' : 'per-level',
    );
  });
});

describe.each(SOURCES)('classes do %s', (source) => {
  const classes = classesOf(source);
  const en = englishClassTextsOf(source);

  it('as 12 classes passam no schema, com ids únicos e uma subclasse cada', () => {
    expect(classes.map((c) => c.id)).toEqual([
      'barbarian',
      'bard',
      'cleric',
      'druid',
      'fighter',
      'monk',
      'paladin',
      'ranger',
      'rogue',
      'sorcerer',
      'warlock',
      'wizard',
    ]);
    expect(classes.filter((c) => c.subclasses.length !== 1).map((c) => c.id)).toEqual([]);
  });

  it('todo id dos dados tem texto em inglês, e só eles', () => {
    const ids = (list: { id: string }[]) => list.map((x) => x.id).sort();
    for (const c of classes) {
      const text = en[c.id];
      expect(Object.keys(text.features).sort()).toEqual(ids(c.features));
      expect(Object.keys(text.resources).sort()).toEqual(ids(c.resources));
      expect(Object.keys(text.choices).sort()).toEqual(ids(c.choices));
      expect(Object.keys(text.subclasses).sort()).toEqual(ids(c.subclasses));
      for (const s of c.subclasses) {
        expect(Object.keys(text.subclasses[s.id].features).sort()).toEqual(ids(s.features));
        expect(Object.keys(text.subclasses[s.id].resources).sort()).toEqual(ids(s.resources));
      }
    }
    expect(Object.keys(en).sort()).toEqual(ids(classes));
  });

  it('as traduções só têm ids que existem', () => {
    const paths = new Set(Object.keys(flatTexts(en)));
    for (const locale of ['en', 'pt']) {
      expect(
        Object.keys(flatTexts(classTextsOf(source, locale))).filter((p) => !paths.has(p)),
      ).toEqual([]);
    }
  });

  it('todo recurso vem de uma característica da mesma classe ou subclasse, no nível dela', () => {
    const wrong = classes.flatMap((c) =>
      [c, ...c.subclasses].flatMap(({ features, resources }) =>
        resources
          .filter((r) => {
            const feature = features.find((f) => f.id === r.feature);
            const first = r.max.type === 'steps' ? r.max.steps[0].level : r.level;
            return !feature || r.level < feature.level || first !== r.level;
          })
          .map((r) => `${c.id}/${r.id}`),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('armas e ferramentas apontam para itens do mesmo livro', () => {
    const items = new Set(
      z
        .array(z.object({ id: z.string() }).passthrough())
        .parse(read(source, 'items.json'))
        .map((i) => i.id),
    );
    const missing = classes.flatMap(({ id, proficiencies: p }) =>
      [...p.weapons.filter((w) => w !== 'simple' && w !== 'martial'), ...p.tools]
        .filter((item) => !items.has(item))
        .map((item) => `${id}: ${item}`),
    );
    expect(missing).toEqual([]);
  });
});

describe('recursos de classe', () => {
  const resource = (source: string, classId: string, id: string) =>
    classesOf(source)
      .find((c) => c.id === classId)
      ?.resources.find((r) => r.id === id);

  it('no SRD 5.1, a Fúria fica ilimitada no nível 20 e volta no descanso longo', () => {
    const rage = resource('srd-5.1', 'barbarian', 'rage');
    expect(rage?.max).toEqual({
      type: 'steps',
      steps: [
        { level: 1, value: 2 },
        { level: 3, value: 3 },
        { level: 6, value: 4 },
        { level: 12, value: 5 },
        { level: 17, value: 6 },
        { level: 20, value: null },
      ],
    });
    expect(rage?.recovery).toEqual([{ rest: 'long', amount: 'all' }]);
  });

  it('no SRD 5.2, a Fúria devolve um uso no descanso curto', () => {
    expect(resource('srd-5.2', 'barbarian', 'rage')?.recovery).toEqual([
      { rest: 'short', amount: 1 },
      { rest: 'long', amount: 'all' },
    ]);
  });

  it('a Inspiração de Bardo usa Carisma e volta no descanso curto a partir do nível 5', () => {
    for (const source of SOURCES) {
      const inspiration = resource(source, 'bard', 'bardic-inspiration');
      expect(inspiration?.max).toEqual({ type: 'ability', ability: 'CHA', bonus: 0, minimum: 1 });
      expect(inspiration?.recovery).toContainEqual({ rest: 'short', amount: 'all', fromLevel: 5 });
      expect(inspiration?.die?.map((d) => d.value)).toEqual([6, 8, 10, 12]);
    }
  });

  it('os espaços de pacto voltam no descanso curto e sobem até o 5º círculo', () => {
    for (const source of SOURCES) {
      const slots = resource(source, 'warlock', 'pact-slots');
      expect(slots?.recovery).toContainEqual({ rest: 'short', amount: 'all' });
      expect(slots?.spellLevel?.at(-1)).toEqual({ level: 9, value: 5 });
    }
  });

  it('no SRD 5.1, o Sentido Divino é 1 + Carisma, sem mínimo de 1', () => {
    expect(resource('srd-5.1', 'paladin', 'divine-sense')?.max).toEqual({
      type: 'ability',
      ability: 'CHA',
      bonus: 1,
      minimum: 0,
    });
  });
});

/*
 * The sheet saves what the player did to a class box (used, hidden, edits) under this key. A key
 * that disappears or changes loses that, so the importer may add resources but never drop or
 * rename one (#213). Changing what a saved value means needs its own plan, like Signature Spells.
 */
const SAVED_KEYS: Record<string, string[]> = {
  'srd-5.1': [
    'class:barbarian:rage',
    'class:barbarian:relentless-rage',
    'class:bard:bardic-inspiration',
    'class:cleric:channel-divinity',
    'class:cleric:divine-intervention',
    'class:druid:wild-shape',
    'subclass:druid/land:natural-recovery',
    'class:fighter:second-wind',
    'class:fighter:action-surge',
    'class:fighter:indomitable',
    'class:monk:ki',
    'subclass:monk/open-hand:wholeness-of-body',
    'class:paladin:divine-sense',
    'class:paladin:lay-on-hands',
    'class:paladin:channel-divinity',
    'class:paladin:cleansing-touch',
    'subclass:paladin/devotion:holy-nimbus',
    'class:rogue:stroke-of-luck',
    'class:sorcerer:sorcery-points',
    'class:warlock:pact-slots',
    'class:warlock:mystic-arcanum-6',
    'class:warlock:mystic-arcanum-7',
    'class:warlock:mystic-arcanum-8',
    'class:warlock:mystic-arcanum-9',
    'class:warlock:eldritch-master',
    'subclass:warlock/fiend:dark-one-s-own-luck',
    'subclass:warlock/fiend:hurl-through-hell',
    'class:wizard:arcane-recovery',
    'class:wizard:signature-spells',
    'class:wizard:signature-spell-1',
    'class:wizard:signature-spell-2',
    'subclass:wizard/evocation:overchannel',
  ],
  'srd-5.2': [
    'class:barbarian:rage',
    'class:barbarian:relentless-rage',
    'class:barbarian:persistent-rage',
    'subclass:barbarian/berserker:intimidating-presence',
    'class:bard:bardic-inspiration',
    'class:cleric:channel-divinity',
    'class:cleric:divine-intervention',
    'class:druid:wild-shape',
    'class:druid:wild-resurgence',
    'class:druid:nature-magician',
    'subclass:druid/land:natural-recovery-spell',
    'subclass:druid/land:natural-recovery-slots',
    'class:fighter:second-wind',
    'class:fighter:action-surge',
    'class:fighter:indomitable',
    'class:monk:focus-points',
    'class:monk:uncanny-metabolism',
    'subclass:monk/open-hand:wholeness-of-body',
    'class:paladin:lay-on-hands',
    'class:paladin:paladin-s-smite',
    'class:paladin:channel-divinity',
    'class:paladin:faithful-steed',
    'subclass:paladin/devotion:holy-nimbus',
    'class:ranger:favored-enemy',
    'class:ranger:tireless',
    'class:ranger:nature-s-veil',
    'class:rogue:stroke-of-luck',
    'class:sorcerer:innate-sorcery',
    'class:sorcerer:sorcery-points',
    'class:sorcerer:sorcerous-restoration',
    'subclass:sorcerer/draconic:dragon-wings',
    'subclass:sorcerer/draconic:dragon-companion',
    'class:warlock:pact-slots',
    'class:warlock:magical-cunning',
    'class:warlock:contact-patron',
    'class:warlock:mystic-arcanum-6',
    'class:warlock:mystic-arcanum-7',
    'class:warlock:mystic-arcanum-8',
    'class:warlock:mystic-arcanum-9',
    'subclass:warlock/fiend:dark-one-s-own-luck',
    'subclass:warlock/fiend:hurl-through-hell',
    'class:wizard:arcane-recovery',
    'class:wizard:signature-spells',
    'class:wizard:signature-spell-1',
    'class:wizard:signature-spell-2',
    'subclass:wizard/evoker:overchannel',
  ],
};

describe.each(SOURCES)('chaves salvas nas fichas do %s', (source) => {
  it('todo recurso que já existia continua com o mesmo id', () => {
    const keys = classesOf(source).flatMap((c) => [
      ...c.resources.map((r) => `class:${c.id}:${r.id}`),
      ...c.subclasses.flatMap((s) => s.resources.map((r) => `subclass:${c.id}/${s.id}:${r.id}`)),
    ]);
    expect(keys).toEqual(expect.arrayContaining(SAVED_KEYS[source]));
  });

  it('uma caixinha trocada aponta para recursos da mesma lista, que não são trocados', () => {
    for (const c of classesOf(source)) {
      for (const list of [c.resources, ...c.subclasses.map((s) => s.resources)]) {
        for (const r of list.filter((r) => r.replacedBy)) {
          for (const id of r.replacedBy!) {
            const by = list.find((other) => other.id === id);
            expect(by, `${c.id}:${r.id} -> ${id}`).toBeDefined();
            expect(by!.replacedBy, `${c.id}:${id}`).toBeUndefined();
            expect(by!.level, `${c.id}:${id}`).toBe(r.level);
          }
        }
      }
    }
  });

  // The keys above are read from the generated file: this keeps it in step with the importer's
  // source, so a fix made there and never regenerated (`npm run content:classes`) fails here too.
  // Values read from the class table (`column`) are checked by the importer itself.
  it('o arquivo gerado bate com o class-resources.ts do importador', () => {
    const specs = CLASS_RESOURCES[source as ClassBook];
    const classes = classesOf(source);
    const texts = englishClassTextsOf(source);
    expect(classes.map((c) => c.id).sort()).toEqual(Object.keys(specs).sort());

    const fromTable = (value: unknown) =>
      typeof value === 'object' && value !== null && 'column' in value;
    const compare = (
      label: string,
      data: ClassData['resources'],
      spec: (typeof specs)[string]['class'],
      resourceTexts: Record<string, { name: string; note?: string }>,
    ) => {
      expect(
        data.map((r) => r.id),
        label,
      ).toEqual(spec.map((s) => s.id));
      for (const [i, s] of spec.entries()) {
        const r = data[i];
        const at = `${label}:${s.id}`;
        expect(r.feature, at).toBe(s.feature);
        expect(r.unit, at).toBe(s.unit);
        expect(r.recovery, at).toEqual(s.recovery);
        expect(r.replacedBy, at).toEqual(s.replacedBy);
        for (const field of ['max', 'die', 'spellLevel'] as const) {
          if (!fromTable(s[field])) expect(r[field], `${at} ${field}`).toEqual(s[field]);
        }
        expect(resourceTexts[s.id], at).toEqual(
          s.note ? { name: s.name, note: s.note } : { name: s.name },
        );
      }
    };

    for (const c of classes) {
      expect(c.subclasses, c.id).toHaveLength(1);
      const [sub] = c.subclasses;
      compare(c.id, c.resources, specs[c.id].class, texts[c.id].resources);
      compare(
        `${c.id}/${sub.id}`,
        sub.resources,
        specs[c.id].subclass,
        texts[c.id].subclasses[sub.id].resources,
      );
    }
  });
});

/*
 * Sheets save spells and items by key (`dnd5e:<source>:spell:<id>`, `dnd5e:<source>:item:<id>`) in
 * TEXT columns without a foreign key, and the catalog skips a key it does not know: a key that
 * disappears hides that spell or item from every sheet that saved it, with no error (#307). The
 * list in saved-content-keys.json only grows (`npm run content:saved-keys` appends, never removes);
 * removing or renaming a key needs its own plan that moves the saved keys.
 *
 * The ids come from the English name in 5etools, by two slug rules that are not the same and are
 * kept apart on purpose. Items use `contentIdFromName` (shared/content/content-key.ts), where an
 * apostrophe is a separator like a space: "Healer's Kit" -> `healer-s-kit`. Spells use `toSpellId`
 * (scripts/content/5etools-spells.ts), which drops apostrophes first: "Hunter's Mark" ->
 * `hunters-mark`. Unifying them would rename saved keys, so a change to either rule shows up here
 * as missing keys.
 */
describe('chaves de magias e itens salvas nas fichas', () => {
  const saved = readSavedKeys(
    path.join(import.meta.dirname, path.basename(SAVED_CONTENT_KEYS_FILE)),
  );
  const served = servedContentKeys(import.meta.dirname);

  it.each(['spell', 'item'] as const)('toda chave de %s já salva continua existindo', (type) => {
    const missing = saved[type].filter((key) => !served[type].includes(key));
    expect(missing, 'chaves que sumiram do conteúdo (renomeadas ou removidas)').toEqual([]);
  });

  it.each(['spell', 'item'] as const)('toda chave de %s servida está na lista', (type) => {
    const unlisted = served[type].filter((key) => !saved[type].includes(key));
    expect(unlisted, 'chaves novas fora da lista: rode npm run content:saved-keys').toEqual([]);
  });

  it('a lista cobre as duas edições', () => {
    for (const source of SOURCES) {
      expect(saved.spell.some((key) => key.startsWith(`dnd5e:${source}:spell:`))).toBe(true);
      expect(saved.item.some((key) => key.startsWith(`dnd5e:${source}:item:`))).toBe(true);
    }
  });
});

/*
 * A reference tag is a link (or will be): it must land on an entry of the same book, as
 * `contentIdFromName(target)` gives it, or be one of the SRD mentions that have no entry and stay
 * plain text. Each one below was checked against the SRD PDF (plan 2026-12-08-fechamento-do-srd).
 */

/** Tag kind → the content types (`types` in source.json) it can point to. */
const REFERENCE_TYPES: Readonly<Record<string, readonly string[]>> = {
  spell: ['spell'],
  item: ['item'],
  creature: ['creature'],
  condition: ['condition'],
  status: ['status'],
  action: ['action'],
  language: ['language'],
  optfeature: ['optional-feature'],
  feat: ['feat'],
  race: ['species'],
  background: ['background'],
  class: ['class'],
  disease: ['disease'],
  trap: ['trap'],
  hazard: ['hazard', 'trap'],
  variantrule: ['rule'],
  itemMastery: ['weapon-mastery'],
  sense: ['sense'],
};

/** Formatting, dice and stat-block tags: not references. */
const FORMATTING = new Set([
  'damage',
  'dice',
  'hit',
  'h',
  'atk',
  'atkr',
  'dc',
  'recharge',
  'chance',
  'i',
  'b',
  'italic',
  'bold',
  'u',
  'underline',
  's',
  'strike',
  'sup',
  'sub',
  'code',
  'note',
  'scaledamage',
  'scaledice',
  'hom',
  'hitYourSpellAttack',
  'actSave',
  'actSaveFail',
  'actSaveSuccess',
  'actSaveSuccessOrFail',
  'actSaveFailBy',
  'actTrigger',
  'actResponse',
  'd20',
  'autodice',
]);

/**
 * Kinds with no content type: the SRD prints the words, which stay plain text (skill names, the
 * 5etools list filters, the SRD's own section names, the Life Domain deities, the Deck of Many
 * Things cards, the weapon properties).
 */
const PLAIN_TEXT_KINDS = new Set([
  'skill',
  'filter',
  'book',
  '5etools',
  'quickref',
  'deity',
  'card',
  'table',
  'itemProperty',
]);

/**
 * Typed references the SRD prints with no entry of their own (class b): a group of items (Holy
 * Symbol: Amulet, Emblem, Reliquary), the Beholder of the Deck of Illusions (no stat block in the
 * SRD 5.1), the "weapon mastery properties" of the Equipment chapter. They render as plain text.
 */
const PLAIN_TEXT_TARGETS: Readonly<Record<string, readonly string[]>> = {
  'srd-5.1': [
    'creature beholder',
    'item arcane focus',
    "item artisan's tools",
    'item druidic focus',
    'item holy symbol',
    'item musical instrument',
  ],
  'srd-5.2': [
    'item arcane focus',
    "item artisan's tools",
    'item belt of giant strength',
    'item druidic focus',
    'item figurine of wondrous power',
    'item gaming set',
    'item holy symbol',
    'item musical instrument',
    'item spell scroll',
    'variantrule weapon mastery properties',
  ],
};

/** Names of the paid books and their chapters, which the SRD never cites. */
const PAID_BOOK_REFERENCE =
  /^(?:chapter \d+|appendix [a-z]|player's handbook|dungeon master's guide|monster manual)$/;

/** The same in running text: "(see chapter 5 for weapon options)", "(see appendix B for…)". */
const PAID_BOOK_TEXT =
  /\b[Cc]hapter \d+|\b[Aa]ppendix [A-Z]\b|Player's Handbook|Dungeon Master's Guide|Monster Manual/;

/** Every English string of the book, all files, with where it is. */
function englishStrings(source: string) {
  const found: { where: string; text: string }[] = [];
  const walk = (value: unknown, where: string) => {
    if (typeof value === 'string') found.push({ where, text: value });
    else if (value && typeof value === 'object')
      Object.entries(value).forEach(([key, inner]) => walk(inner, `${where}/${key}`));
  };
  const dir = path.join(import.meta.dirname, source, 'i18n/en');
  for (const file of readdirSync(dir)) walk(read(source, `i18n/en/${file}`), file.slice(0, -5));
  return found;
}

/** Spell ids drop the apostrophe ("Hunter's Mark" → hunters-mark); every other id keeps a dash. */
const idOf = (kind: string, target: string) =>
  kind === 'spell' ? contentIdFromName(target.replace(/'/g, '')) : contentIdFromName(target);

describe.each(SOURCES)('referências nos textos do %s', (source) => {
  const manifest = z
    .object({ types: z.record(z.string(), z.string()) })
    .parse(read(source, 'source.json'));
  const idsOf = (type: string) =>
    manifest.types[type]
      ? z
          .array(z.object({ id: z.string() }).passthrough())
          .parse(read(source, `${manifest.types[type]}.json`))
          .map((entry) => entry.id)
      : [];
  const strings = englishStrings(source);

  it('toda tag de referência aponta para um id do mesmo livro, ou é texto do SRD sem verbete', () => {
    const ids = Object.fromEntries(
      Object.entries(REFERENCE_TYPES).map(([kind, types]) => [kind, new Set(types.flatMap(idsOf))]),
    );
    const plain = new Set(PLAIN_TEXT_TARGETS[source]);
    const missing = new Set<string>();
    const allowedButResolved = new Set<string>();
    for (const { where, text } of strings) {
      for (const { tag, target } of tagsOf(text)) {
        if (FORMATTING.has(tag) || PLAIN_TEXT_KINDS.has(tag)) continue;
        const key = `${tag} ${target}`;
        if (!Object.hasOwn(REFERENCE_TYPES, tag)) missing.add(`${where}: unknown tag ${tag}`);
        else if (ids[tag].has(idOf(tag, target))) {
          if (plain.has(key)) allowedButResolved.add(key);
        } else if (!plain.has(key)) missing.add(`${where}: ${key}`);
      }
    }
    expect([...missing].sort()).toEqual([]);
    // The allow list only holds what still has no entry
    expect([...allowedButResolved]).toEqual([]);
  });

  it('nenhuma tag cita um capítulo ou um livro pago', () => {
    const cited = strings.flatMap(({ where, text }) =>
      tagsOf(text)
        .filter(({ tag, target }) => tag === 'book' && PAID_BOOK_REFERENCE.test(target))
        .map(({ target }) => `${where}: ${target}`),
    );
    expect(cited).toEqual([]);
  });

  // The SRD 5.1 names its own appendices "appendix PH-A", "appendix MM-B": those pass
  it('nenhum texto cita um capítulo, um apêndice ou um livro pago', () => {
    const cited = strings
      .map(({ where, text }) => ({ where, plain: stripTags(text) }))
      .filter(({ plain }) => PAID_BOOK_TEXT.test(plain))
      .map(({ where, plain }) => `${where}: ${plain.match(PAID_BOOK_TEXT)?.[0]}`);
    expect(cited).toEqual([]);
  });

  it('todo id dos dados tem texto em inglês, sem id repetido', () => {
    for (const [type, file] of Object.entries(manifest.types)) {
      const ids = idsOf(type);
      expect(new Set(ids).size, `${type}: ids repetidos`).toBe(ids.length);
      const en = z.record(z.string(), z.unknown()).parse(read(source, `i18n/en/${file}.json`));
      expect(
        ids.filter((id) => !en[id]),
        `${type}: sem texto em inglês`,
      ).toEqual([]);
    }
  });
});

const KINDS = ['spells', 'conditions', 'classes'] as const;
const textsOfKind = (
  source: string,
  locale: string,
  kind: (typeof KINDS)[number],
): Record<string, Record<string, string | undefined>> =>
  kind === 'spells'
    ? textsOf(source, locale)
    : kind === 'conditions'
      ? conditionTextsOf(source, locale)
      : flatTexts(classTextsOf(source, locale));

// The first part of these tags is the text they show: a translation changes it and keeps the rest
const SHOWN_FIRST = new Set(['filter', 'book', 'adventure', 'i', 'b']);

// Translations keep the tags of the English text, so a link survives translation
const tagKeys = (text: string) =>
  tagsOf(text)
    .map(({ tag, target, rest }) => `${tag}:${SHOWN_FIRST.has(tag) ? rest.toLowerCase() : target}`)
    .sort();

/** Every string of a content file by its path in the JSON (`<id>/<field>`, nested ones too). */
function stringsByPath(value: unknown, where = '', out = new Map<string, string>()) {
  if (typeof value === 'string') out.set(where, value);
  else if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, inner]) => stringsByPath(inner, `${where}/${key}`, out));
  return out;
}

describe.each(SOURCES)('tags nas traduções do %s', (source) => {
  const i18n = path.join(import.meta.dirname, source, 'i18n');
  const files = readdirSync(path.join(i18n, 'en')).map((file) => file.slice(0, -5));
  const locales = readdirSync(i18n).filter((locale) => locale !== 'en');

  it.each(files)('%s: as mesmas tags do inglês em cada campo', (kind) => {
    const en = stringsByPath(read(source, `i18n/en/${kind}.json`));
    const different: string[] = [];
    for (const locale of locales.filter((l) => existsSync(path.join(i18n, l, `${kind}.json`)))) {
      for (const [where, value] of stringsByPath(read(source, `i18n/${locale}/${kind}.json`))) {
        if (value && tagKeys(value).join() !== tagKeys(en.get(where) ?? '').join()) {
          different.push(`${locale}${where}`);
        }
      }
    }
    expect(different).toEqual([]);
  });
});

/** Every content file of the book, in every locale: `[locale, kind]`. */
const contentFilesOf = (source: string) =>
  readdirSync(path.join(import.meta.dirname, source, 'i18n')).flatMap((locale) =>
    KINDS.filter((kind) =>
      existsSync(path.join(import.meta.dirname, source, 'i18n', locale, `${kind}.json`)),
    ).map((kind) => [locale, kind] as const),
  );

describe.each(SOURCES)('marcação nos textos do %s', (source) => {
  // What the importer can't convert would show up as raw 5etools markup that tags don't cover
  it.each(contentFilesOf(source))('%s/%s: nenhum texto tem marcação sem fechar', (locale, kind) => {
    const withMarkup = Object.entries(textsOfKind(source, locale, kind))
      .filter(([, text]) =>
        Object.values(text).some((value) => /\{@|[{}]/.test(stripTags(value ?? ''))),
      )
      .map(([id]) => id);
    expect(withMarkup).toEqual([]);
  });

  // Without a display part the translated text would show the English condition name
  it.each(contentFilesOf(source).filter(([locale]) => locale !== 'en'))(
    '%s/%s: toda tag condition traduzida tem a palavra de exibição',
    (locale, kind) => {
      const bare = Object.entries(textsOfKind(source, locale, kind)).flatMap(([id, text]) =>
        Object.entries(text).flatMap(([field, value]) =>
          [...(value ?? '').matchAll(/\{@condition ([^{}]*)\}/g)]
            .filter(([, body]) => !body.split('|')[2]?.trim())
            .map(([tag]) => `${id}/${field}: ${tag}`),
        ),
      );
      expect(bare).toEqual([]);
    },
  );
});

// Foundry VTT links (`@UUID[...]{text}`, `@Compendium[...]{text}`, ...) would show as raw markup
describe.each(SOURCES)('textos do %s', (source) => {
  it('nenhum link do Foundry sobra nos textos', () => {
    const dir = path.join(import.meta.dirname, source, 'i18n');
    const found = readdirSync(dir).flatMap((locale) =>
      readdirSync(path.join(dir, locale))
        .filter((file) => readFileSync(path.join(dir, locale, file), 'utf8').match(/@[A-Za-z]+\[/))
        .map((file) => `${locale}/${file}`),
    );
    expect(found).toEqual([]);
  });
});

const SAVES_IN_PT = {
  Strength: 'Força',
  Dexterity: 'Destreza',
  Constitution: 'Constituição',
  Intelligence: 'Inteligência',
  Wisdom: 'Sabedoria',
  Charisma: 'Carisma',
};

/** The dice a text names, "a d8" as 1d8, in order and once each. */
const diceIn = (text: string) =>
  [
    ...new Set([...text.matchAll(/(\d*)d(\d+)/g)].map(([, n, sides]) => `${n || 1}d${sides}`)),
  ].sort();

// Chain Lightning asked for a Constitution save in Portuguese, and Fire Bolt dealt "1d1O"
describe.each(SOURCES)('magias em português com os números do inglês, %s', (source) => {
  const pt = textsOf(source, 'pt');
  const texts = Object.entries(textsOf(source, 'en')).flatMap(([id, en]) =>
    (['description', 'higherLevel'] as const).flatMap((field) => {
      const translated = pt[id]?.[field];
      return translated ? [{ id, en: stripTags(en[field] ?? ''), pt: stripTags(translated) }] : [];
    }),
  );

  it('os mesmos dados', () => {
    const differs = texts.filter((text) => `${diceIn(text.en)}` !== `${diceIn(text.pt)}`);
    expect(differs.map(({ id }) => id)).toEqual([]);
  });

  // Incendiary Cloud burned who started the turn there, and the book says who ends it
  it('o mesmo momento do turno para quem entra na área', () => {
    const differs = texts.filter((text) => {
      const en = /first time[^.]*? (starts|ends) its turn/.exec(text.en);
      const pt = /primeira vez[^.]*?(inici|come[cç]|termin)/.exec(text.pt);
      return en && pt && (en[1] === 'ends') !== (pt[1] === 'termin');
    });
    expect(differs.map(({ id }) => id)).toEqual([]);
  });

  it('as mesmas salvaguardas', () => {
    const missing = texts.flatMap((text) =>
      Object.entries(SAVES_IN_PT)
        .filter(([ability]) => new RegExp(`${ability} saving throw`, 'i').test(text.en))
        .filter(([, name]) => !text.pt.includes(name))
        .map(([ability]) => `${text.id}: ${ability}`),
    );
    expect(missing).toEqual([]);
  });
});

// Each one was read in the SRD 5.1 PDF, on the page given, and changes how the spell plays (#434)
describe('regras das magias do SRD 5.1 iguais às do PDF', () => {
  const en = textsOf('srd-5.1', 'en');

  it.each([
    ['animal-friendship', 115, 'higherLevel', 'one additional beast for each slot level above 1st'],
    ['conjure-animals', 127, 'higherLevel', 'four times as many with a 9th-level slot'],
    ['dominate-beast', 137, 'higherLevel', '5th-level spell slot, the duration is concentration'],
    ['hold-monster', 154, 'description', 'must succeed on a Wisdom saving throw'],
    ['phantasmal-killer', 167, 'description', "At the end of each of the target's turns"],
    ['polymorph', 169, 'description', 'a creature with 0 hit points'],
    ['spike-growth', 182, 'description', 'must make a Wisdom (Perception) check'],
    ['true-polymorph', 188, 'description', 'the transformation lasts until it is dispelled'],
    ['weird', 192, 'description', 'At the end of each of the {@condition frightened}'],
  ] as const)('%s (p. %i)', (id, _page, field, words) => {
    expect(en[id][field]).toContain(words);
  });
});

// Untranslated texts may come back as "", so a missing description is "" or no entry at all
it('em português, no SRD 5.1, não falta descrição além das 4 que já faltaram', () => {
  const pt = textsOf('srd-5.1', 'pt');
  const known = [
    'commune-with-nature',
    'meld-into-stone',
    'pass-without-trace',
    'protection-from-energy',
  ];
  expect(
    spellsOf('srd-5.1')
      .filter((s) => !pt[s.id]?.description && !known.includes(s.id))
      .map((s) => s.id),
  ).toEqual([]);
});
