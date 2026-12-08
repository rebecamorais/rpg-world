/**
 * Generates NOTICE.md from NOTICE.template.md and the content manifests: the official SRD
 * attributions of each source, then each provider with its license and the files it supplied.
 *
 *   npm run content:notice
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type Attribution,
  type Credit,
  PROVIDERS,
  type Provider,
  SOURCES,
  type SourceManifest,
} from '../../shared/content/source-manifest';

export const TEMPLATE = 'NOTICE.template.md';
export const OUTPUT = 'NOTICE.md';
export const CONTENT_ROOT = 'content/dnd5e';

const SOURCES_MARKER = '<!-- sources -->';
const PROVIDERS_MARKER = '<!-- providers -->';
const BASE_LOCALE = 'en';

const LANGUAGE: Readonly<Record<string, string>> = {
  en: 'inglês',
  pt: 'português',
  es: 'espanhol',
  sv: 'sueco',
  tr: 'turco',
};

const TYPE_NAME: Readonly<Record<string, string>> = {
  spell: 'magias',
  item: 'itens',
  condition: 'condições',
  class: 'classes',
  species: 'espécies',
  background: 'antecedentes',
  feat: 'talentos',
  'optional-feature': 'características opcionais',
  language: 'idiomas',
  'weapon-mastery': 'maestrias de armas',
  rule: 'glossário de regras',
  action: 'ações',
  status: 'estados',
  disease: 'doenças',
  trap: 'armadilhas',
  hazard: 'perigos',
  creature: 'criaturas',
  sense: 'sentidos',
};

const LICENSE_LINE: Readonly<Record<string, string>> = {
  'CC-BY-4.0':
    'Licença: Creative Commons Attribution 4.0 International (CC BY 4.0), <https://creativecommons.org/licenses/by/4.0/legalcode>.',
  MIT: 'Licença: MIT.',
  'OGL-1.0a': 'Licença do texto: Open Game License v1.0a (OGL 1.0a).',
  'none declared': 'Licença: o repositório não declara uma licença própria para o texto traduzido.',
};

const known = (table: Readonly<Record<string, string>>, key: string, what: string): string => {
  const value = table[key];
  if (value === undefined) throw new Error(`notice: no wording for ${what} "${key}"`);
  return value;
};

/** "a", "a e b", "a, b e c" */
const list = (items: readonly string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;

/** The text exactly as given, with each address made a link (to `links[address]` when set). */
function linked({ text, links }: Attribution): string {
  return text.replace(/https?:\/\/[^\s<>()"]+/g, (match) => {
    const address = match.replace(/[.,;:]+$/, '');
    const rest = match.slice(address.length);
    const href = links?.[address];
    return (href ? `[${address}](${href})` : `<${address}>`) + rest;
  });
}

const localesOnDisk = (files: readonly string[]): string[] => [
  ...new Set(files.flatMap((file) => /^i18n\/([^/]+)\//.exec(file)?.[1] ?? [])),
];

function renderSource(source: SourceManifest, files: readonly string[]): string {
  const attributions = Object.entries(source.attributions).flatMap(([locale, attribution]) => [
    `Atribuição oficial em ${known(LANGUAGE, locale, 'language')}:`,
    linked(attribution),
  ]);
  const types = list(Object.keys(source.types).map((type) => known(TYPE_NAME, type, 'type')));
  const unserved = localesOnDisk(files).filter((locale) => !source.servedLocales.includes(locale));
  const served = `O app mostra os textos em ${list(source.servedLocales.map((l) => known(LANGUAGE, l, 'language')))}.`;
  const kept = unserved.length
    ? ` Os arquivos ${list(unserved.map((l) => `\`i18n/${l}\``))} estão no repositório e são creditados abaixo, mas o app não os mostra.`
    : '';
  return [
    `## ${source.title}`,
    ...attributions,
    source.adapted,
    `Arquivos: \`${CONTENT_ROOT}/${source.id}/\` (${types}; edição de ${source.edition}). ${served}${kept}`,
  ].join('\n\n');
}

/** Credits of one provider in one source, merged when only the types differ. */
function creditsOf(source: SourceManifest, providerId: string): Credit[] {
  const merged = new Map<string, Credit>();
  for (const credit of source.credits.filter((c) => c.provider === providerId)) {
    const key = `${credit.locale}\0${credit.note ?? ''}`;
    const previous = merged.get(key);
    merged.set(
      key,
      previous ? { ...previous, types: [...previous.types, ...credit.types] } : { ...credit },
    );
  }
  return [...merged.values()];
}

function creditFiles(source: SourceManifest, credit: Credit, files: readonly string[]): string[] {
  return Object.keys(source.types)
    .filter((type) => credit.types.includes(type))
    .flatMap((type) => {
      const name = source.types[type];
      return credit.locale === BASE_LOCALE
        ? [`${name}.json`, `i18n/${BASE_LOCALE}/${name}.json`]
        : [`i18n/${credit.locale}/${name}.json`];
    })
    .filter((file) => files.includes(file));
}

function usedIn(
  provider: Provider,
  sources: readonly SourceManifest[],
  filesBySource: Readonly<Record<string, readonly string[]>>,
): string[] {
  return sources.flatMap((source) =>
    creditsOf(source, provider.id).flatMap((credit) => {
      const files = creditFiles(source, credit, filesBySource[source.id] ?? []);
      if (files.length === 0) return [];
      const what = credit.locale === BASE_LOCALE ? 'dados e textos em' : 'textos em';
      const types = list(
        Object.keys(source.types)
          .filter((type) => credit.types.includes(type))
          .map((type) => known(TYPE_NAME, type, 'type')),
      );
      const note = credit.note ? `; ${credit.note}` : '';
      const paths = files.map((file) => `\`${CONTENT_ROOT}/${source.id}/${file}\``).join(', ');
      return [
        `- SRD ${source.revision}, ${what} ${known(LANGUAGE, credit.locale, 'language')} (${types}${note}): ${paths}.`,
      ];
    }),
  );
}

function renderProvider(
  provider: Provider,
  sources: readonly SourceManifest[],
  filesBySource: Readonly<Record<string, readonly string[]>>,
): string {
  const used = usedIn(provider, sources, filesBySource);
  return [
    `### ${provider.name}`,
    provider.description,
    `Endereço: <${provider.url}>.`,
    ...(provider.license ? [known(LICENSE_LINE, provider.license, 'license')] : []),
    ...(provider.licenseFile
      ? [`Texto completo da licença: [\`${provider.licenseFile}\`](${provider.licenseFile}).`]
      : []),
    ...(provider.licenseTextNote ? [provider.licenseTextNote] : []),
    ...(provider.licenseText ? ['```text\n' + provider.licenseText + '\n```'] : []),
    ...(used.length ? ['Usado em:', used.join('\n')] : []),
  ].join('\n\n');
}

function replaceMarker(text: string, marker: string, content: string): string {
  if (!text.includes(marker)) throw new Error(`notice: template has no ${marker}`);
  return text.replace(marker, () => content);
}

/** NOTICE.md text: the template with the source and provider sections filled in. */
export function renderNotice(
  template: string,
  sources: readonly SourceManifest[],
  providers: readonly Provider[],
  filesBySource: Readonly<Record<string, readonly string[]>>,
): string {
  const sourceText = sources
    .map((source) => renderSource(source, filesBySource[source.id] ?? []))
    .join('\n\n');
  const credited = new Set(sources.flatMap((source) => source.credits.map((c) => c.provider)));
  const providerText = providers
    .filter((provider) => credited.has(provider.id))
    .map((provider) => renderProvider(provider, sources, filesBySource))
    .join('\n\n');
  const body = replaceMarker(
    replaceMarker(template, SOURCES_MARKER, sourceText),
    PROVIDERS_MARKER,
    providerText,
  );
  return `<!-- Gerado por \`npm run content:notice\` a partir de ${TEMPLATE} e de ${CONTENT_ROOT}/. Não edite à mão. -->\n\n${body}`;
}

function jsonFiles(dir: string, prefix = ''): string[] {
  return readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return jsonFiles(dir, rel);
    return entry.name.endsWith('.json') && rel !== 'source.json' ? [rel] : [];
  });
}

/** Content files of each source on disk, relative to the source folder (the manifest left out). */
export function filesOnDisk(
  root: string,
  sources: readonly SourceManifest[],
): Record<string, string[]> {
  return Object.fromEntries(
    sources.map((source) => [source.id, jsonFiles(path.join(root, source.id)).sort()]),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const template = readFileSync(TEMPLATE, 'utf8');
  writeFileSync(
    OUTPUT,
    renderNotice(template, SOURCES, PROVIDERS, filesOnDisk(CONTENT_ROOT, SOURCES)),
  );
  console.log(`Wrote ${OUTPUT}`);
}
