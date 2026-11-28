// PoC 2, stage B: draws the three evaluation samples (B0, B1, B2) and persists them as a manifest.
// Deterministic (fixed seed). Population: SRD 5.2 prose fields with no Portuguese yet.
//
// Isolation rules (the script fails instead of guessing):
//   - --exclude <file> is required: the PoC 1 output, whose SRD 5.2 segments were seen while tuning prompts.
//     It must be a JSON object with a non-empty `results` array of rows with `key` and `source`.
//   - Segments are excluded by key AND by normalized source text, so a renamed key cannot slip through.
//   - Any SRD 5.2 text that is the same as an SRD 5.1 text (after normalization) is excluded: stage A and the
//     prompt examples came from SRD 5.1, and that text already has approved Portuguese to reuse.
//   - Texts repeated inside SRD 5.2 under several keys (the same class feature in every class) count once.
//   - Near-duplicates of the SRD 5.1 text under the same key are kept but recorded (`similarity51`).
//   - An existing manifest is never replaced unless --regenerate "<reason>" is given; the reason is stored.
//
//   node docs/discovery/localization-infrastructure/scripts/stage-b-sample.mjs --exclude ~/l10n-poc/work/run-p4.json
//   node docs/discovery/localization-infrastructure/scripts/stage-b-sample.mjs --exclude ~/l10n-poc/work/run-p4.json --verify
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce(
      (acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc),
      [],
    ),
);
const ROOT = path.resolve(import.meta.dirname, '../../../..');
const OUT = path.resolve(import.meta.dirname, '../stage-b/manifest.json');
const SEED = 20261128;
const MAX_WORDS_EARLY = 400; // B0 and B1 keep sessions bounded; B2 has no cap

const prng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = prng(SEED);
const shuffle = (list) => {
  const pool = [...list];
  const out = [];
  while (pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
};
const flatten = (value, prefix = '', out = {}) => {
  if (typeof value === 'string') out[prefix] = value;
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
};
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

// category → [B0, B1, B2]
const QUOTA = {
  'spells.description': [12, 28, 83],
  'spells.higherLevel': [2, 5, 14],
  'spells.other': [1, 2, 6], // material, trigger
  'classes.description': [9, 22, 62],
  'items.description': [4, 9, 26],
  'conditions.description': [2, 4, 9],
};
const categoryOf = (file, field) =>
  file === 'spells' && (field === 'material' || field === 'trigger')
    ? 'spells.other'
    : `${file}.${field}`;

const fail = (message) => {
  console.error(`ERROR: ${message}`);
  process.exit(1);
};
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
// Same text regardless of tag syntax, case, punctuation and spacing.
const normalize = (text) =>
  text
    .replace(/\{@\w+ ([^}|]*)[^}]*\}/g, '$1')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const wordSet = (text) => new Set(normalize(text).split(' '));
const jaccard = (a, b) => {
  const [x, y] = [wordSet(a), wordSet(b)];
  let both = 0;
  for (const word of x) if (y.has(word)) both++;
  return both / (x.size + y.size - both || 1);
};

if (!args.exclude)
  fail('--exclude <file> is required (the PoC 1 output with the segments seen in tuning).');
const excludeFile = args.exclude.replace(/^~/, process.env.HOME);
if (!existsSync(excludeFile)) fail(`exclusion file not found: ${excludeFile}`);
const excludeRaw = readFileSync(excludeFile, 'utf8');
let excludeRows;
try {
  excludeRows = JSON.parse(excludeRaw).results;
} catch (error) {
  fail(`exclusion file is not JSON: ${error.message}`);
}
if (!Array.isArray(excludeRows) || !excludeRows.length)
  fail('exclusion file has no `results` array.');
const excludedKeys = new Set();
const excludedTexts = new Set();
for (const row of excludeRows) {
  if (typeof row.key !== 'string' || typeof row.source !== 'string')
    fail('every exclusion row needs string `key` and `source`.');
  excludedKeys.add(row.key);
  excludedTexts.add(sha256(normalize(row.source)));
}

const texts51 = new Set();
const byKey51 = {};
for (const file of ['spells', 'items', 'conditions', 'classes'])
  for (const [leaf, source] of Object.entries(
    flatten(json(`content/dnd5e/srd-5.1/i18n/en/${file}.json`)),
  )) {
    if (!source.trim()) continue;
    texts51.add(sha256(normalize(source)));
    byKey51[`${file}/${leaf}`] = source;
  }

const population = [];
const textsInPopulation = new Set();
let repeatedTexts = 0;
for (const file of ['spells', 'items', 'conditions', 'classes']) {
  const en = flatten(json(`content/dnd5e/srd-5.2/i18n/en/${file}.json`));
  const pt = flatten(json(`content/dnd5e/srd-5.2/i18n/pt/${file}.json`));
  for (const [leaf, source] of Object.entries(en)) {
    const field = leaf.split('.').pop();
    const category = categoryOf(file, field);
    if (!QUOTA[category] || !source.trim() || pt[leaf]?.trim()) continue;
    const key = `srd-5.2/${file}/${leaf}`;
    const textHash = sha256(normalize(source));
    if (textsInPopulation.has(textHash)) {
      repeatedTexts++;
      continue;
    }
    textsInPopulation.add(textHash);
    const twin = byKey51[`${file}/${leaf}`];
    population.push({
      key,
      category,
      words: source.trim().split(/\s+/).length,
      tags: (source.match(/\{@/g) ?? []).length,
      units: /\b(feet|foot|miles?|pounds?|inch|inches|gallons?|lb\.)\b/i.test(source),
      dice: /\{@(dice|damage|scaledamage|scaledice|dc|hit)\b|\b\d*d\d+\b/.test(source),
      similarity51: twin ? +jaccard(source, twin).toFixed(2) : 0,
      seenInTuning: excludedKeys.has(key) || excludedTexts.has(textHash),
      sameAs51: texts51.has(textHash),
      sha256: sha256(source).slice(0, 16),
      textHash: textHash.slice(0, 16),
    });
  }
}

const stages = { b0: [], b1: [], b2: [] };
for (const [category, quota] of Object.entries(QUOTA)) {
  const pool = shuffle(
    population
      .filter((s) => s.category === category && !s.seenInTuning && !s.sameAs51)
      .sort((a, b) => a.key.localeCompare(b.key)),
  );
  const median = [...pool].map((s) => s.words).sort((a, b) => a - b)[pool.length >> 1];
  // Three kinds, taken in turn so each stage gets all of them: with unit conversion, tag-heavy or long, simple.
  const kind = (s) => (s.units ? 0 : s.tags >= 3 || s.words > median ? 1 : 2);
  const take = (count, cap) => {
    const picked = [];
    for (let turn = 0; picked.length < count; turn++) {
      const index = pool.findIndex((s) => kind(s) === turn % 3 && s.words <= cap);
      const fallback = index >= 0 ? index : pool.findIndex((s) => s.words <= cap);
      if (fallback < 0)
        fail(
          `quota not met for ${category}: wanted ${count}, found ${picked.length}. Change QUOTA explicitly.`,
        );
      picked.push(pool.splice(fallback, 1)[0]);
    }
    return picked;
  };
  stages.b0.push(...take(quota[0], MAX_WORDS_EARLY));
  stages.b1.push(...take(quota[1], MAX_WORDS_EARLY));
  stages.b2.push(...take(quota[2], Infinity));
}
for (const stage of Object.values(stages))
  for (const s of stage) {
    delete s.seenInTuning;
    delete s.sameAs51;
  }

// Invariants: exact sizes, quotas, unique and disjoint keys, eligible and unchanged sources.
const SIZES = { b0: 30, b1: 70, b2: 200 };
const eligible = new Map(population.map((s) => [s.key, s]));
const seen = new Set();
for (const [index, name] of Object.keys(stages).entries()) {
  const list = stages[name];
  if (list.length !== SIZES[name])
    fail(`${name} has ${list.length} segments, expected ${SIZES[name]}.`);
  for (const [category, quota] of Object.entries(QUOTA)) {
    const got = list.filter((s) => s.category === category).length;
    if (got !== quota[index]) fail(`${name} ${category}: ${got}, expected ${quota[index]}.`);
  }
  for (const s of list) {
    if (seen.has(s.key) || seen.has(s.textHash))
      fail(`segment or text in more than one stage: ${s.key}`);
    seen.add(s.key);
    seen.add(s.textHash);
    const origin = eligible.get(s.key);
    if (!origin || origin.seenInTuning || origin.sameAs51)
      fail(`ineligible segment drawn: ${s.key}`);
    if (origin.sha256 !== s.sha256) fail(`source hash mismatch: ${s.key}`);
    if (name !== 'b2' && s.words > MAX_WORDS_EARLY)
      fail(`${name} segment above the word cap: ${s.key}`);
  }
}

const describe = (list) => ({
  segments: list.length,
  words: list.reduce((a, s) => a + s.words, 0),
  withTags: list.filter((s) => s.tags).length,
  withUnits: list.filter((s) => s.units).length,
  withDice: list.filter((s) => s.dice).length,
  nearDuplicateOf51: list.filter((s) => s.similarity51 >= 0.8).length,
  byCategory: Object.fromEntries(
    Object.keys(QUOTA).map((c) => [c, list.filter((s) => s.category === c).length]),
  ),
});
const git = (...argv) => execFileSync('git', argv, { cwd: ROOT, encoding: 'utf8' }).trim();
const manifest = {
  version: 2,
  seed: SEED,
  regenerated: args.regenerate ?? null,
  provenance: {
    contentCommit: git('log', '-1', '--format=%H', '--', 'content/dnd5e'),
    sources: Object.fromEntries(
      ['spells', 'items', 'conditions', 'classes'].flatMap((file) =>
        ['srd-5.1/i18n/en', 'srd-5.2/i18n/en', 'srd-5.2/i18n/pt'].map((dir) => [
          `${dir}/${file}.json`,
          sha256(readFileSync(path.join(ROOT, `content/dnd5e/${dir}/${file}.json`))).slice(0, 16),
        ]),
      ),
    ),
    exclusionFile: {
      name: path.basename(excludeFile),
      sha256: sha256(excludeRaw),
      rows: excludeRows.length,
    },
  },
  population: {
    segments: population.length,
    words: population.reduce((a, s) => a + s.words, 0),
    repeatedTextsDropped: repeatedTexts,
    excludedAsSeen: population.filter((s) => s.seenInTuning).length,
    excludedSameAs51: population.filter((s) => s.sameAs51 && !s.seenInTuning).length,
    eligible: population.filter((s) => !s.seenInTuning && !s.sameAs51).length,
  },
  summary: { b0: describe(stages.b0), b1: describe(stages.b1), b2: describe(stages.b2) },
  stages: Object.fromEntries(Object.entries(stages).map(([name, list]) => [name, shuffle(list)])),
};
const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
const stagesOf = (text) => JSON.stringify(JSON.parse(text).stages);
if (existsSync(OUT)) {
  const same = stagesOf(readFileSync(OUT, 'utf8')) === stagesOf(serialized);
  if ('verify' in args) {
    console.log(same ? 'manifest matches' : 'manifest DIFFERS from what this script draws now');
    process.exit(same ? 0 : 1);
  }
  if (!same && !args.regenerate)
    fail(
      'the saved manifest has different segments. Pass --regenerate "<reason>" to replace it on purpose.',
    );
}
if (!('verify' in args)) writeFileSync(OUT, serialized);
console.log(
  JSON.stringify({ population: manifest.population, summary: manifest.summary }, null, 2),
);
