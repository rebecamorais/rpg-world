# Características opcionais em arquivo (#285 e #204, parte 1)

> **Para agentes:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** parte 1 entregue (#333). Só os dados; a ficha fica para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` o texto e os dados de regra das Invocações Místicas, da Metamagia e, só em 2014, dos Estilos de Luta e das Dádivas de Pacto, no mesmo formato dos talentos ([antecedentes-e-talentos-em-arquivo](2026-11-30-antecedentes-e-talentos-em-arquivo.md)).

**Arquitetura:** um tipo de conteúdo novo, `optional-feature` (arquivo `optional-features.json`), nas duas fontes. O nome é o mesmo `kind: 'optional-feature'` que o `classes.json` já usa em `choices`. Pela R2 (#320), o tipo é um schema, um importador, os JSON e uma linha no `source.json`; o índice e o NOTICE são gerados.

**Tecnologia:** TypeScript, zod, vitest, `tsx` para o importador. Fonte: `optionalfeatures.json` do 5etools fixado em `scripts/content/5etools-source.ts` (v2.38.0).

| Fonte   | Invocações | Metamagia | Estilos de Luta                | Dádivas de Pacto          | Total |
| ------- | ---------- | --------- | ------------------------------ | ------------------------- | ----- |
| SRD 5.1 | 32 (`EI`)  | 8 (`MM`)  | 6 (`FS:F`, `FS:P`, `FS:R`…)    | 3 (`PB`)                  | 49    |
| SRD 5.2 | 28 (`EI`)  | 10 (`MM`) | já são talentos (`feats.json`) | viraram invocações (`EI`) | 38    |

Filtro: `source === 'PHB' && srd === true` para o 5.1, `source === 'XPHB' && srd52 === true` para o 5.2 (igual ao `isSrdFeat`).

## Decisões

Aprovadas pela Rebeca (01/12): invocações, metamagia, estilos de luta e dádivas de pacto num PR só; a ficha não muda.

Do Claude (conferir):

1. **Categorias com os códigos do 5etools** (`EI`, `MM`, `PB`, `FS:F`, `FS:B`, `FS:P`, `FS:R`), como o `classes.json` já guarda em `choices[].categories`. Um teste liga os dois.
2. **Pré-requisito:** nível de Bruxo; pacto (2014: `blade`, `chain`, `tome`); invocação exigida (2024: `pact-of-the-blade`, `thirsting-blade`…); magia exigida (2014: `eldritch-blast`); truque de Bruxo que causa dano (2024), com ou sem jogada de ataque (`cantrip: 'damage' | 'attack-roll'`).
3. **Magias concedidas:** só as fixas (Armadura de Sombras → `mage-armor`), com `daily: 1` quando é uma vez por descanso longo e `ritual: true` quando é só como ritual. As magias que a pessoa escolhe (Livro de Segredos Antigos, Pacto do Tomo) ficam no texto. Duas correções sobre o 5etools, conferidas no texto do SRD: Grilhões de Carceri (2014) é à vontade (o limite do descanso longo é por criatura), e o Pacto da Corrente (2024) conjura sem espaço de magia, não como ritual. Se o 5etools mudar, o importador para.
4. **Custo da Metamagia** em pontos de feitiçaria: `cost: { sorceryPoints: n }`, com 1 quando o 5etools não dá número. A Magia Gêmea de 2014 custa o círculo da magia (mínimo 1): `cost: { sorceryPoints: 'spell-level' }`.
5. **Outros dados de regra:** as perícias da Influência Enganadora (2014) e o talento de origem das Lições dos Primeiros (2024, `featChoice: 'origin'`). A visão verdadeira da Visão de Bruxa fica no texto.
6. **O importador para em campo que não conhece**, como o de talentos.
7. **Textos:** nome e descrição, com as tags do 5etools. Em `pt` o arquivo nasce vazio (`{}`); as traduções vêm pelo Weblate.

## O que fica para o PR da ficha

- Escolher invocações, metamagias, estilos de luta e o pacto na ficha, com o texto ao escolher e ao consultar (#285, #204).
- Filtrar por pré-requisito (nível, pacto, invocação, truque).
- Gastar pontos de feitiçaria pela Metamagia e a Conjuração Flexível (#204).
- Magias concedidas no Grimório como fonte adicional (FICHA-6).
- `daily: 1` não diz se a conjuração gasta um espaço de Bruxo (2014: Sussurros Enfeitiçantes e as outras) ou não (2024: Dádiva das Profundezas); a ficha lê isso do texto ou ganha um campo.
- Traduções pelo Weblate.

## Restrições globais

- Código e comentários em inglês; docs e nomes de teste em português (prática do projeto).
- Nada na ficha, na criação ou em `src/frontend/` muda.
- Depois de rodar o importador: `npm run content:index` e `npm run content:notice`.
- `i18n/pt/optional-features.json` só é criado se não existir; nunca sobrescrito.

## Pontos para a revisão

1. **Campo novo no 5etools** num pin futuro: o importador para com a mensagem `fields the importer doesn't know` (teste na tarefa 1).
2. **Categoria de `classes.json` sem opção no arquivo** da mesma fonte (por exemplo `PB` em 2024): o teste de conteúdo falha (tarefa 2).
3. **Magia concedida que não existe no `spells.json`** da mesma fonte: o teste de conteúdo falha (tarefa 2).
4. **Invocação exigida que não existe** no arquivo (`thirsting-blade`): o teste de conteúdo falha (tarefa 2).
5. **Formato de `additionalSpells` ou `consumes` desconhecido**: o importador para em vez de perder a magia ou o custo (teste na tarefa 1).

---

### Tarefa 1: schema e conversão

**Arquivos:**

- Criar: `shared/systems/dnd5e/content/optional-feature.schema.ts`
- Criar: `scripts/content/5etools-optional-features.ts`
- Teste: `scripts/content/5etools-optional-features.unit.test.ts`

**Interfaces:**

- Produz:
  - `optionalFeatureDataSchema`, `optionalFeatureTextSchema`, `optionalFeatureTranslationSchema` e os tipos `OptionalFeatureData`, `OptionalFeatureText` (mesmo molde de `feat.schema.ts`).
  - `OptionalFeatureData = { id; categories: string[] (min 1); prerequisite?: { level?: int; pact?: 'blade' | 'chain' | 'tome'; invocation?: id; spell?: id; cantrip?: 'damage' | 'attack-roll' }; spells?: { id; daily?: 1; ritual?: true }[]; cost?: { sorceryPoints: int ≥ 1 | 'spell-level' }; skills?: SkillKey[]; featChoice?: 'origin' }`. `SkillKey` é o mesmo de `classes.json` (`DECEPTION`, `PERSUASION`…).
  - `interface FiveToolsOptionalFeature`, `type OptionalFeatureBook = 'srd-5.1' | 'srd-5.2'`, `isSrdOptionalFeature(feature, book): boolean`, `toOptionalFeature(feature): { data: OptionalFeatureData; text: OptionalFeatureText }`.
- Usa: `contentIdFromName` (`@shared/content/content-key`) e `renderEntries` (`./5etools-spells`).

- [x] **Passo 1: testes que falham**, em `5etools-optional-features.unit.test.ts`, com um `feature({...})` de fábrica como o de `5etools-feats.unit.test.ts`:
  - `'categorias, id pelo nome e texto'`: `Agonizing Blast` 2014 (`featureType: ['EI']`, `prerequisite: [{ spell: ['eldritch blast#c'] }]`) → `{ id: 'agonizing-blast', categories: ['EI'], prerequisite: { spell: 'eldritch-blast' } }`.
  - `'pacto e nível de Bruxo (2014)'`: `[{ pact: 'Blade', level: { level: 12, class: { name: 'Warlock' } } }]` → `{ level: 12, pact: 'blade' }`.
  - `'invocação exigida e truque de Bruxo (2024)'`: `optionalfeature: ['pact of the blade|xphb']` → `invocation: 'pact-of-the-blade'`; `spell: [{ choose: 'level=0|class=Warlock', … }]` → `cantrip: 'damage'`; com `|spell attack=m;r;o` → `cantrip: 'attack-roll'`.
  - `'magias fixas, diárias e rituais; escolhidas ficam no texto'`: `{ innate: { _: ['mage armor|xphb'] } }` → `spells: [{ id: 'mage-armor' }]`; `{ innate: { _: { daily: { '1e': ['slow'] } } } }` → `[{ id: 'slow', daily: 1 }]`; `{ ability: 'cha', innate: { _: { ritual: ['find familiar'] } } }` → `[{ id: 'find-familiar', ritual: true }]`; o Pacto do Tomo de 2024 (só `choose`) → sem `spells`.
  - `'custo da Metamagia'`: `{ name: 'Sorcery Point' }` → `{ sorceryPoints: 1 }`; `amount: 3` → `3`; `amountMin: 1, amountMax: 9` → `'spell-level'`.
  - `'perícias fixas e talento de origem'`: `skillProficiencies: [{ deception: true, persuasion: true }]` → `skills: ['DECEPTION', 'PERSUASION']`; `featProgression` com `category: ['O']` → `featChoice: 'origin'`.
  - `'para em campo, pré-requisito, magia ou custo que não conhece'`: `toThrow` para um campo `foo`, um pré-requisito `{ race: … }`, `additionalSpells: [{ expanded: … }]` e `consumes: { name: 'Ki Point' }`.
  - `'filtra pelo livro e pela marca do SRD'`: `isSrdOptionalFeature` aceita PHB+`srd` em `srd-5.1` e XPHB+`srd52` em `srd-5.2`, e recusa o cruzado.
- [x] **Passo 2:** `npx vitest run scripts/content/5etools-optional-features.unit.test.ts` falha (módulo não existe).
- [x] **Passo 3:** escrever o schema e `toOptionalFeature`. Campos lidos: `name`, `source`, `srd`, `srd52`, `featureType`, `prerequisite`, `additionalSpells`, `consumes`, `skillProficiencies`, `featProgression`, `entries`. Ignorados de propósito: `page`, `reprintedAs`, `otherSources`, `senses` (Visão de Bruxa, no texto). Ids de magia e invocação: tirar o `|livro` e o `#c` e passar por `contentIdFromName`.
- [x] **Passo 4:** o mesmo comando passa, e `npx tsc --noEmit` não reclama.
- [x] **Passo 5: commit** `feat(conteudo): schema e conversão das características opcionais / optional features schema and conversion (#285, #204)`.

### Tarefa 2: importar, registrar e conferir os arquivos

**Arquivos:**

- Criar: `scripts/content/import-5etools-optional-features.ts` (molde: `import-5etools-feats.ts`)
- Modificar: `package.json` (script `content:optional-features`), `scripts/content/notice.ts` (`'optional-feature': 'características opcionais'` em `TYPE_NAME`), `content/dnd5e/srd-5.{1,2}/source.json` (`"optional-feature": "optional-features"` em `types`; o tipo nos créditos `5etools`/`en` e `rpg-world-community`/`pt`)
- Gerados: `content/dnd5e/srd-5.{1,2}/optional-features.json`, `i18n/en/optional-features.json`, `i18n/pt/optional-features.json` (`{}`), `src/backend/shared/content/content-index.generated.ts`, `NOTICE.md`
- Teste: `src/backend/shared/content/optional-features-content.unit.test.ts` (molde: `backgrounds-feats-content.unit.test.ts`)

**Interfaces:**

- Usa: tudo o que a tarefa 1 produz; `loadSources` de `./load-source`.

- [x] **Passo 1: testes que falham**, pelo `loadSources('optional-feature', …)`:
  - `'as duas fontes carregam e passam nos schemas, em en e pt'`: `[['srd-5.1', 49, ['pt']], ['srd-5.2', 38, ['pt']]]`.
  - `'toda categoria que uma classe oferece tem opções na mesma fonte'`: para cada `choices[]` com `kind: 'optional-feature'` no `classes.json` da fonte, cada categoria aparece em ao menos uma característica.
  - `'magias concedidas existem no spells.json da mesma fonte'`.
  - `'invocações exigidas existem no arquivo'`.
- [x] **Passo 2:** `npx vitest run src/backend/shared/content/optional-features-content.unit.test.ts` falha (tipo sem arquivo).
- [x] **Passo 3:** escrever o importador e registrar o tipo; rodar `npm run content:optional-features`, depois `npm run content:index` e `npm run content:notice`. Saída esperada: `Optional features: SRD 5.2 38, SRD 5.1 49, from 5etools v2.38.0`.
- [x] **Passo 4:** o teste passa; rodar também `npx vitest run scripts/content src/backend/shared/content shared/content` (manifesto, NOTICE e índice).
- [x] **Passo 5: commit** `feat(conteudo): características opcionais do SRD 5.1 e 5.2 em arquivo / SRD 5.1 and 5.2 optional features in content files (#285, #204)`.

### Tarefa 3: docs

**Arquivos:**

- Modificar: `docs/INDEX.md` (linha em "Regras do jogo" e na tabela de planos), este plano (`Estado`).

- [x] **Passo 1:** em "Regras do jogo", depois de "Antecedentes e talentos": `optional-features.json` nas duas fontes (`npm run content:optional-features`), categorias com os códigos de `classes.json`, a ficha ainda não usa. Na tabela de planos, a linha deste plano.
- [x] **Passo 2:** `npx vitest run docs-index` passa.
- [x] **Passo 3: commit** `docs(conteudo): índice e plano das características opcionais / optional features index and plan (#285, #204)`.
