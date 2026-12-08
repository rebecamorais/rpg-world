import {
  type MessageFormatElement,
  isArgumentElement,
  isDateElement,
  isNumberElement,
  isPluralElement,
  isSelectElement,
  isTagElement,
  isTimeElement,
  parse,
} from '@formatjs/icu-messageformat-parser';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Every locale file, including the ones that come from Weblate (es, sv, tr…), even before the
// app serves them: a broken message is caught in the translation PR, not when the locale ships.
const MESSAGES_DIR = path.resolve(__dirname, '../../messages');
const SOURCE = 'en';
// The locales the project writes by hand. Together they say which values the code passes for a
// key: pt shows metres where en shows only feet, so `meters` is a real value even though en
// doesn't read it. A Weblate locale may only use names one of these uses.
const REFERENCES = [SOURCE, 'pt'];

type Messages = { [key: string]: string | string[] | Messages };

function read(locale: string): Messages {
  return JSON.parse(readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), 'utf8')) as Messages;
}

// Leaves are strings or lists of strings (e.g. terms items); a list item is keyed by its index
function leaves(messages: Messages, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === 'string') out.set(`${prefix}${key}`, value);
    else if (Array.isArray(value))
      value.forEach((item, i) => out.set(`${prefix}${key}.${i}`, item));
    else for (const [k, v] of leaves(value, `${prefix}${key}.`)) out.set(k, v);
  }
  return out;
}

type Kind = 'plural' | 'selectordinal' | 'select';

// Names the message reads from the values the code passes: arguments and rich-text tags
function names(elements: MessageFormatElement[], out = new Set<string>()) {
  for (const el of elements) {
    if (isArgumentElement(el) || isNumberElement(el) || isDateElement(el) || isTimeElement(el)) {
      out.add(el.value);
    } else if (isPluralElement(el) || isSelectElement(el)) {
      out.add(el.value);
      for (const option of Object.values(el.options)) names(option.value, out);
    } else if (isTagElement(el)) {
      out.add(`<${el.value}>`);
      names(el.children, out);
    }
  }
  return out;
}

// Option keys of every plural and select, by argument (`count:plural` → ['one', 'other'])
function options(elements: MessageFormatElement[], out = new Map<string, string[]>()) {
  for (const el of elements) {
    if (isPluralElement(el) || isSelectElement(el)) {
      const kind: Kind = isSelectElement(el)
        ? 'select'
        : el.pluralType === 'ordinal'
          ? 'selectordinal'
          : 'plural';
      out.set(`${el.value}:${kind}`, Object.keys(el.options));
      for (const option of Object.values(el.options)) options(option.value, out);
    } else if (isTagElement(el)) options(el.children, out);
  }
  return out;
}

function problems(locale: string, references: Map<string, string>[], target: Map<string, string>) {
  const found: string[] = [];
  for (const [key, text] of target) {
    const originals = references.map((reference) => reference.get(key)).filter(Boolean);
    // Untranslated (empty) strings and keys missing from en are other tests' business
    if (!text || references[0].get(key) === undefined) continue;

    let ast: MessageFormatElement[];
    try {
      ast = parse(text);
    } catch (error) {
      found.push(`${key}: does not parse (${(error as Error).message})`);
      continue;
    }

    // A translation may leave a value out or pluralize a plain number, but a name the code
    // doesn't pass is a translated variable or tag: it breaks at runtime.
    const sourceAsts = originals.map((original) => parse(original as string));
    const known = new Set(sourceAsts.flatMap((sourceAst) => [...names(sourceAst)]));
    const invented = [...names(ast)].filter((name) => !known.has(name));
    if (invented.length) {
      found.push(`${key}: ${invented.join(', ')} not in ${REFERENCES.join(' or ')}`);
    }

    const sourceOptions = new Map(sourceAsts.flatMap((sourceAst) => [...options(sourceAst)]));
    for (const [argument, keys] of options(ast)) {
      const kind = argument.split(':').at(-1) as Kind;
      if (kind === 'select') {
        // Select keys are values the code passes, never text to translate
        const expected = sourceOptions.get(argument) ?? [];
        const unknown = keys.filter((k) => k !== 'other' && !expected.includes(k));
        if (unknown.length) {
          found.push(`${key}: select ${argument} has unknown keys ${unknown.join(', ')}`);
        }
      } else {
        const type = kind === 'selectordinal' ? 'ordinal' : 'cardinal';
        const categories: string[] = new Intl.PluralRules(locale, { type }).resolvedOptions()
          .pluralCategories;
        const unknown = keys.filter((k) => !k.startsWith('=') && !categories.includes(k));
        if (unknown.length) {
          found.push(`${key}: ${argument} has ${unknown.join(', ')}, not ${locale} categories`);
        }
      }
    }
  }
  return found;
}

const source = leaves(read(SOURCE));
const references = REFERENCES.map((locale) => (locale === SOURCE ? source : leaves(read(locale))));
const locales = readdirSync(MESSAGES_DIR)
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace(/\.json$/, ''))
  .filter((locale) => locale !== SOURCE);

describe('mensagens ICU', () => {
  it('en: toda mensagem é ICU válida', () => {
    const broken = [...source].flatMap(([key, text]) => {
      try {
        parse(text);
        return [];
      } catch (error) {
        return [`${key}: ${(error as Error).message}`];
      }
    });
    expect(broken).toEqual([]);
  });

  it.each(locales)('%s: só variáveis e tags de en, e plurais do idioma', (locale) => {
    expect(problems(locale, references, leaves(read(locale)))).toEqual([]);
  });

  // The checker itself, on the mistakes machine translation made in the Weblate PR #377
  it('acusa variável traduzida, plural traduzido, tag traduzida e select traduzido', () => {
    const en = new Map([
      ['a', '{count, plural, one {# item} other {# items}}'],
      ['b', '{value} {value, plural, one {day} other {days}}'],
      ['c', 'Read the <link>terms</link>'],
      ['d', '{kind, select, gm {Master} other {Player}}'],
      ['e', 'Hi {name}'],
      ['f', '{count, plural, one {# use} other {# uses}}'],
    ]);
    const es = new Map([
      ['a', '{número, plural, un {# elemento} otros {# elementos}}'],
      ['b', '{value} {valor, plural, one {día} other {días}}'],
      ['c', 'Lee los <enlace>términos</enlace>'],
      ['d', '{kind, select, maestro {Máster} other {Jugador}}'],
      ['e', 'Hola {name}'],
      ['f', '{count, plural, una {# uso} other {# usos}}'],
    ]);
    const keys = problems('es', [en], es).map((line) => line.split(':')[0]);
    expect([...new Set(keys)]).toEqual(['a', 'b', 'c', 'd', 'f']);
  });

  it('aceita =N, categorias do idioma, valor omitido e plural num número simples', () => {
    const en = new Map([
      ['a', '{count, plural, =0 {none} one {# item} other {# items}}'],
      ['b', '{feet} ft ({meters} m)'],
      ['c', '{value} action'],
    ]);
    const pt = new Map([
      ['a', '{count, plural, =0 {nenhum} one {# item} many {# itens} other {# itens}}'],
      ['b', '{meters} m'],
      ['c', '{value, plural, one {# ação} other {# ações}}'],
    ]);
    expect(problems('pt', [en], pt)).toEqual([]);
  });

  it('aceita um nome que só a outra referência usa', () => {
    const en = new Map([['a', '{feet} ft.']]);
    const pt = new Map([['a', '{meters}m ({feet} ft.)']]);
    const sv = new Map([['a', '{meters} m']]);
    expect(problems('sv', [en, pt], sv)).toEqual([]);
    expect(problems('sv', [en], sv)).toEqual(['a: meters not in en or pt']);
  });
});
