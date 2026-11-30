# R2: conteúdo com manifesto — plano de implementação

> **Para agentes:** sub-skill obrigatória: superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam `- [ ]` para acompanhar.

**Objetivo:** trocar os quatro carregadores de conteúdo copiados por um manifesto por fonte, um carregador e um catálogo genéricos, gerar o `NOTICE.md` dos manifestos e fechar a #289, sem mudar nada do que os catálogos devolvem em `en` e `pt`.

**Arquitetura:** cada fonte (`content/dnd5e/srd-5.1/`, `srd-5.2/`) ganha um `source.json`; os fornecedores ficam em `content/dnd5e/providers.json`. Um script gera um índice de imports estáticos dos JSON servidos. `loadSource()` lê do índice e valida pelos schemas do tipo; `ContentStore` guarda as entradas e resolve o idioma. Os catálogos de magias, itens e condições passam a usar o `ContentStore` e mantêm as regras próprias; o de classes usa só o `loadSource()`. Um segundo script gera o `NOTICE.md` de um modelo e dos manifestos.

**Stack:** Next.js (App Router; leia `node_modules/next/dist/docs/` antes de mexer em rota ou página), TypeScript, Zod, Vitest, `tsx` para os scripts.

**Spec:** [r2-conteudo-com-manifesto-design.md](../superpowers/specs/2026-11-28-r2-conteudo-com-manifesto-design.md). Leia junto com este plano; ele diz o porquê de cada escolha.

## Restrições globais

- **Só `en` e `pt` servidos** (dona, 28/11). `i18n/es` e `i18n/sv` continuam no disco, creditados no NOTICE, e não são carregados.
- **Catálogos idênticos** antes e depois, em cada método público que já existe. Nenhuma ficha muda, nenhuma chave muda, nenhuma migration.
- **Catraca da R1:** nenhum arquivo novo fora de um diretório `dnd5e` importa `@shared/systems/dnd5e`. Os `srd-*.ts` e `file-*-catalog.ts` já estão em `system-boundary.allowlist.json` e continuam lá; a lista só encolhe.
- Peças genéricas novas não conhecem o 5e: tipos de edição chegam como parâmetro genérico (`E extends string`).
- `SOURCE_EDITION` continua uma constante em `shared/systems/dnd5e/content/editions.ts` (componentes do cliente a importam). Nenhum arquivo importado pelo cliente pode importar o índice de conteúdo.
- O índice gerado e o `loadSource()` começam com `import 'server-only'`.
- `messages/es.json` e `messages/sv.json` não são editados à mão.
- Baselines visuais (`npm run test:visual`) passam sem `--update-snapshots`, exceto a página de termos, cujo texto muda (só ela, e só pelo texto).
- Código, nomes e comentários em inglês; docs em português; commits `tipo(escopo): português / english`, sem linhas de atribuição.
- Trabalhar neste worktree (`.claude/worktrees/refactoring-work-e5a741`), na branch `refactor/r2-conteudo` (`git branch -m refactor/r2-conteudo` antes da tarefa 1). Nunca trocar a branch do checkout principal. PR no fim pelo front-ship, com `Closes #289`.

## Foco da revisão

1. **Idioma não servido ou estranho** (`es`, `sv`, `pt_BR`, `__proto__`, vazio): todo catálogo responde em inglês, com o selo "Em inglês" onde hoje aparece. Pinado na tarefa 1 (caracterização com esses idiomas).
2. **JSON fora do bundle em produção:** o índice gerado é o único caminho até os JSON, por import estático. Pinado na tarefa 3 (índice igual ao gerado) e no `npm run build` da tarefa 9.
3. **Cliente puxando o conteúdo:** nenhum arquivo que o cliente importa chega ao índice. Pinado na tarefa 3 (teste que barra import do índice fora de `src/backend`).
4. **Chave desconhecida ou mista** em `find`/`findByKeys` (chave de outra fonte, de outro tipo, `''`): o resultado e a ordem ficam iguais. Pinado na tarefa 1.
5. **NOTICE divergindo depois de um `npm run content:*`:** arquivo novo em `content/dnd5e/<fonte>/` sem crédito, ou NOTICE desatualizado, faz o teste falhar. Pinado nas tarefas 2 e 7.

---

### Tarefa 1: caracterização dos catálogos

Fixa o que os quatro catálogos devolvem **hoje**, antes de qualquer troca. Fica no repositório depois da R2. Quando o conteúdo mudar de propósito (um `npm run content:*`), atualiza-se com `-u`; o comentário do arquivo diz isso.

**Arquivos:**

- Criar: `src/backend/contexts/content-characterization.unit.test.ts`

**Interfaces:**

- Consome: `getSpellCatalog()`, `getItemCatalog()`, `getConditionCatalog()`, `getClassCatalog()` (dos `srd-*.ts`).
- Produz: nada para outras tarefas; as tarefas 4 a 6 rodam este teste.

- [ ] **Passo 1: escrever o teste**

Cada caso guarda `{ count, sha256 }` do `JSON.stringify` do resultado num `toMatchInlineSnapshot()`. Se `server-only` lançar no ambiente unitário, use `vi.mock('server-only', () => ({}))`.

Casos, para `LOCALES = ['en', 'pt', 'es', 'sv', 'pt_BR', '__proto__', undefined]`:

- magias: `findAll({ locale, limit: 10_000 })`; `findAll({ locale: 'pt', search: 'fogo', limit: 10_000 })`; `findAll({ locale, edition: '2024', class: 'wizard', limit: 10_000 })`; `findByKeys([...três chaves reais de fontes diferentes, 'dnd5e:srd-5.1:item:dagger', 'x', ''], locale)`.
- itens: `list(locale)`; `findByKeys(...)` com chaves reais e inválidas; `find` de uma chave real e de `'dnd5e:srd-9:item:x'`.
- condições: `list(locale)`; `find` de uma chave real e de uma inválida.
- classes: `resources(edition, classId, locale)` para todo `classId` de `content/dnd5e/srd-5.{1,2}/classes.json`, as duas edições, e mais `resources('2014', 'nope', 'pt')`.

- [ ] **Passo 2: gravar os snapshots no código atual**

Run: `npx vitest run --config ./test/vitest.config.unit.ts src/backend/contexts/content-characterization.unit.test.ts -u`
Esperado: snapshots escritos. Rode de novo sem `-u`: PASS.

- [ ] **Passo 3: commit**

```bash
git add src/backend/contexts/content-characterization.unit.test.ts
git commit -m "test(conteudo): caracterização dos catálogos antes da R2 / content catalog characterization before R2"
```

---

### Tarefa 2: manifestos e fornecedores

**Arquivos:**

- Criar: `shared/content/source-manifest.ts`, `shared/content/source-manifest.unit.test.ts`
- Criar: `content/dnd5e/srd-5.1/source.json`, `content/dnd5e/srd-5.2/source.json`, `content/dnd5e/providers.json`
- Modificar: `shared/systems/dnd5e/content/editions.ts` (acrescentar `toEdition`)
- Teste: `shared/systems/dnd5e/content/editions.unit.test.ts` (criar ou estender)

**Interfaces:**

- Produz (em `shared/content/source-manifest.ts`, sem importar o 5e):
  - `sourceManifestSchema` (Zod) e `type SourceManifest = { id: string; system: string; title: string; edition: string; revision: string; license: string; attributions: Record<string, Attribution>; adapted: string; types: Record<string, string>; servedLocales: string[]; credits: Credit[] }`
  - `type Attribution = { text: string; links?: Record<string, string> }` (`links` troca um endereço do texto por outro href; é o caso do SRD 5.1 em espanhol, cujo link vai para o PDF, como `srdEs` hoje em `terms/page.tsx`)
  - `type Credit = { provider: string; locale: string; types: string[]; note?: string }`; `locale: 'en'` cobre os arquivos de dados e o `i18n/en`
  - `providerSchema` e `type Provider = { id: string; name: string; url: string; license: string; licenseText?: string; licenseFile?: string; description: string }`
  - `SOURCES: readonly SourceManifest[]` (os dois `source.json` validados, na ordem `srd-5.1`, `srd-5.2`) e `PROVIDERS: readonly Provider[]`
  - `sourcesWith(type: string): readonly SourceManifest[]`
  - `contentFiles(manifest: SourceManifest, locales: readonly string[]): string[]` (caminhos relativos à pasta da fonte: `spells.json`, `i18n/pt/spells.json`…)
- Produz (em `editions.ts`): `toEdition(value: string): Edition`, que lança em valor desconhecido.

`types` dos dois manifestos: `{ "spell": "spells", "item": "items", "condition": "conditions", "class": "classes" }`.

Atribuições: `srd-5.1` tem `en` (frase oficial do 5.1, como hoje no NOTICE) e `es` (frase oficial em espanhol, com `links` para o PDF); `srd-5.2` tem só `en`, com o texto oficial do 5.2.1 que está na spec.

Fornecedores (ids fixos): `5e-srd-api`, `5etools`, `srd-5.1-es` (a edição oficial em espanhol do SRD 5.1, de onde vieram os arquivos `i18n/es` de magias e condições do 5.1), `foundry-brasil`, `decito`, `foundryvtt-sinregistrar`, `rpg-world-community`. Nome, URL, licença e texto longo saem do `NOTICE.md` atual. O `rpg-world-community` é: "Comunidade do RPG World: traduções feitas pela equipe e por voluntários, com apoio de tradução automática, revisadas no Weblate. São adaptações do SRD, sob a CC BY 4.0 do original." Não tem licença própria.

Créditos (do NOTICE atual e da resposta da dona; confira cada linha com o NOTICE antes de gravar):

| Fonte   | Idioma | Tipos                  | Fornecedor                                                                        |
| ------- | ------ | ---------------------- | --------------------------------------------------------------------------------- |
| srd-5.1 | en     | spell                  | `5e-srd-api`, `5etools`                                                           |
| srd-5.1 | en     | item, condition, class | `5etools`                                                                         |
| srd-5.1 | pt     | spell, item, class     | `foundry-brasil`, `rpg-world-community`                                           |
| srd-5.1 | pt     | condition              | `rpg-world-community`                                                             |
| srd-5.1 | es     | spell, condition       | `srd-5.1-es` (a atribuição `es` do manifesto é a frase oficial dele)              |
| srd-5.1 | es     | item, class            | `rpg-world-community`                                                             |
| srd-5.1 | sv     | todos                  | `rpg-world-community`                                                             |
| srd-5.2 | en     | todos                  | `5etools`                                                                         |
| srd-5.2 | pt     | spell, class           | `foundry-brasil` (nomes que não mudaram), `decito` (class), `rpg-world-community` |
| srd-5.2 | pt     | item, condition        | `rpg-world-community`                                                             |
| srd-5.2 | es     | todos                  | `foundryvtt-sinregistrar`                                                         |
| srd-5.2 | sv     | todos                  | `rpg-world-community`                                                             |

- [ ] **Passo 1: testes que falham**

Em `source-manifest.unit.test.ts`:

- `it('parses both manifests and the providers')`: `SOURCES.map((s) => s.id)` é `['srd-5.1', 'srd-5.2']`.
- `it('credits only known providers')`: todo `credit.provider` existe em `PROVIDERS`.
- `it('credits every content file on disk')`: para cada fonte, lê a pasta com `fs` e todo arquivo `.json` (exceto `source.json`) é coberto por algum crédito (arquivo de dados ou `i18n/en/*`: crédito `en` daquele tipo; `i18n/<l>/<tipo>.json`: crédito `<l>` daquele tipo). A mensagem de erro lista os arquivos sem crédito.
- `it('serves only locales that exist on disk')`: todo `servedLocales` tem pasta `i18n/<l>`; e `servedLocales` é `['en', 'pt']` nas duas fontes.

Em `editions.unit.test.ts`:

- `it('matches the manifests')`: `Object.fromEntries(SOURCES.map((s) => [s.id, s.edition]))` igual a `SOURCE_EDITION`.
- `it('rejects an unknown edition')`: `expect(() => toEdition('2030')).toThrow()`; `toEdition('2024')` é `'2024'`.

- [ ] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts shared/content shared/systems/dnd5e/content/editions.unit.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Passo 3:** criar os três JSON, `source-manifest.ts` (importa os JSON estaticamente e valida com Zod) e `toEdition`.
- [ ] **Passo 4:** mesmo comando. Esperado: PASS. Rode também `system-boundary.unit.test.ts`: PASS sem mexer na lista.
- [ ] **Passo 5: commit**

```bash
git add content/dnd5e shared/content shared/systems/dnd5e/content
git commit -m "feat(conteudo): manifesto por fonte e fornecedores / per-source manifest and providers"
```

---

### Tarefa 3: índice gerado dos JSON servidos

**Arquivos:**

- Criar: `scripts/content/content-index.ts` (função pura e CLI), `scripts/content/content-index.unit.test.ts`
- Criar (gerado): `src/backend/shared/content/content-index.generated.ts`
- Modificar: `package.json` (`"content:index": "npx tsx scripts/content/content-index.ts"`)

**Interfaces:**

- Consome: `SOURCES`, `contentFiles` (tarefa 2).
- Produz:
  - `renderContentIndex(sources: readonly SourceManifest[]): string` (texto do arquivo gerado, já formatado como o Prettier do projeto deixa)
  - no arquivo gerado: `import 'server-only'`, um import estático por JSON (dados, `i18n/en` e cada idioma de `servedLocales` além de `en`) e `export const CONTENT_FILES: Readonly<Record<string, Readonly<Record<string, { data: unknown; texts: unknown; translations: Readonly<Record<string, unknown>> }>>>>`, indexado por id da fonte e depois por tipo. `translations` não tem `en`.

- [ ] **Passo 1: testes que falham**

- `it('matches the committed index')`: `renderContentIndex(SOURCES)` igual ao conteúdo de `content-index.generated.ts`. Mensagem: "rode npm run content:index".
- `it('imports only served locales')`: o texto gerado não contém `/i18n/es/` nem `/i18n/sv/`.
- `it('is imported only by the backend')`: varre `app`, `src` e `shared` (como o teste da catraca) e nenhum arquivo fora de `src/backend/` importa `content-index.generated`.

- [ ] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts scripts/content/content-index.unit.test.ts`. Esperado: FAIL.
- [ ] **Passo 3:** implementar `renderContentIndex` e a CLI; rodar `npm run content:index`.
- [ ] **Passo 4:** mesmo comando. Esperado: PASS. `npx tsc --noEmit -p .`: sem erro.
- [ ] **Passo 5: commit**

```bash
git add scripts/content/content-index.ts scripts/content/content-index.unit.test.ts src/backend/shared/content/content-index.generated.ts package.json
git commit -m "feat(conteudo): índice gerado dos JSON servidos / generated index of served content files"
```

---

### Tarefa 4: carregador e catálogo genéricos

**Arquivos:**

- Criar: `src/backend/shared/content/load-source.ts`, `src/backend/shared/content/content-store.ts`
- Teste: `src/backend/shared/content/content-store.unit.test.ts`, `src/backend/shared/content/load-source.unit.test.ts`

**Interfaces:**

- Consome: `CONTENT_FILES` (tarefa 3), `SOURCES` (tarefa 2).
- Produz:
  - `interface ContentSource<D, T, Tr, E extends string = string> { source: string; edition: E; data: D[]; texts: Record<string, T>; translations: Record<string, Record<string, Tr>> }`
  - `interface ContentSchemas<D, T, Tr> { data: ZodType<D>; text: ZodType<T>; translation: ZodType<Tr> }`
  - `loadSource<D, T, Tr, E extends string>(sourceId: string, type: string, schemas: ContentSchemas<D, T, Tr>, toEdition: (value: string) => E): ContentSource<D, T, Tr, E>`: lança se a fonte ou o tipo não existir no índice; valida `data` como array, `texts` e cada tradução como `z.record(z.string(), schema)`.
  - `loadSources<D, T, Tr, E extends string>(type: string, schemas, toEdition): ContentSource<D, T, Tr, E>[]`: `sourcesWith(type)` na ordem dos manifestos.
  - `interface ContentEntry<D, T, Tr, E extends string> { key: string; source: string; edition: E; data: D; text: T; translations: Record<string, Tr | undefined> }`
  - `class ContentStore<D extends { id: string }, T, Tr, E extends string>`:
    - `constructor(sources: ContentSource<D, T, Tr, E>[], keyOf: (source: string, id: string) => string)`
    - `readonly entries: readonly ContentEntry<D, T, Tr, E>[]` (ordem: fontes, depois dados)
    - `get(key: string): ContentEntry<D, T, Tr, E> | undefined`
    - `resolveLocale(locale: string | undefined): string` (idioma que alguma fonte tem; senão `'en'`)
    - `translation(entry: ContentEntry<D, T, Tr, E>, locale: string): Tr | undefined` (`undefined` em `'en'`)
    - `static readonly FALLBACK_LOCALE = 'en'`

A regra de mistura e de `untranslated` **não** entra no `ContentStore`: cada catálogo continua com a dele (spec, "Carregador e catálogo").

- [ ] **Passo 1: testes que falham** (dados falsos, sem o 5e)

`content-store.unit.test.ts`:

- `it('keys entries with keyOf, in source then data order')`
- `it('resolves an unknown locale to English')`: `'es'`, `'pt_BR'`, `'__proto__'`, `undefined` dão `'en'` quando as fontes só têm `pt`.
- `it('returns no translation for English or a missing id')`
- `it('returns undefined for an unknown key')`

`load-source.unit.test.ts` (com o índice real):

- `it('loads every source of a type in manifest order')`: `loadSources('condition', …).map((s) => s.source)` é `['srd-5.1', 'srd-5.2']`; `translations` só tem a chave `pt`.
- `it('throws on an unknown source or type')`
- `it('rejects data that fails the schema')`: um schema que exige um campo inexistente faz `loadSource` lançar.

- [ ] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts src/backend/shared/content`. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando. Esperado: PASS. Catraca: PASS.
- [ ] **Passo 5: commit**

```bash
git add src/backend/shared/content
git commit -m "feat(conteudo): carregador e catálogo genéricos / generic content loader and store"
```

---

### Tarefa 5: condições e itens no catálogo genérico

**Arquivos:**

- Modificar: `src/backend/contexts/conditions/infrastructure/{srd-conditions.ts,file-condition-catalog.ts,file-condition-catalog.unit.test.ts}`
- Modificar: `src/backend/contexts/items/infrastructure/{srd-items.ts,file-item-catalog.ts,file-item-catalog.unit.test.ts}`

**Interfaces:**

- Consome: `ContentStore`, `loadSources` (tarefa 4); `toEdition` (tarefa 2).
- Produz: `ConditionSource = ContentSource<ConditionData, ConditionText, ConditionTranslation, Edition>` e `ItemSource = ContentSource<ItemData, ItemText, ItemTranslation, Edition>`. O campo `conditions`/`items` vira `data`; as fixtures dos testes unitários mudam só esse nome. `FileConditionCatalog` e `FileItemCatalog` mantêm o construtor `(sources)` e os mesmos métodos públicos.

- [ ] **Passo 1:** trocar nos testes unitários dos dois catálogos `conditions:`/`items:` por `data:` nas fixtures. Rodar: FAIL de tipo ou de execução.
- [ ] **Passo 2:** os catálogos guardam um `ContentStore` (`keyOf` = `conditionKey`/`itemKey`) no lugar de `entries`, `byKey` e `locales` próprios; o `toDto` de cada um fica como está e lê a tradução por `store.translation(entry, locale)`. Os `srd-*.ts` viram `new File…Catalog(loadSources('condition' | 'item', schemas, toEdition))`, sem imports de JSON.
- [ ] **Passo 3:** rodar os testes dos dois catálogos e a caracterização da tarefa 1. Esperado: PASS **sem** `-u`.
- [ ] **Passo 4: commit**

```bash
git add src/backend/contexts/conditions src/backend/contexts/items
git commit -m "refactor(conteudo): condições e itens pelo catálogo genérico / conditions and items through the generic store"
```

---

### Tarefa 6: magias e classes

**Arquivos:**

- Modificar: `src/backend/contexts/spells/infrastructure/{srd-spells.ts,file-spell-catalog.ts,file-spell-catalog.unit.test.ts}`
- Modificar: `src/backend/contexts/classes/infrastructure/{srd-classes.ts,file-class-catalog.ts,file-class-catalog.unit.test.ts}`

**Interfaces:**

- Consome: `ContentStore`, `loadSources` (tarefa 4).
- Produz: `SpellSource = ContentSource<SpellData, SpellText, SpellTranslation, Edition>` (`spells` vira `data`). `ClassSource` passa a ser `ContentSource<ClassData, ClassText, ClassTranslation, Edition>` (`classes` vira `data`, ganha `source`); `FileClassCatalog` continua indexado por edição, com o mesmo `resources()`.

- [ ] **Passo 1:** renomear o campo nas fixtures dos dois testes unitários. Rodar: FAIL.
- [ ] **Passo 2:** `FileSpellCatalog` usa `ContentStore` (`keyOf` = `spellKey`) e guarda as condições de cada entrada num `Map<string, string[]>` por chave, calculado no construtor como hoje. `textOf`, `toDto`, busca e filtros não mudam. `FileClassCatalog` só troca o tipo de entrada. Os dois `srd-*.ts` viram `loadSources(...)`, sem imports de JSON.
- [ ] **Passo 3:** testes dos dois catálogos e caracterização. Esperado: PASS sem `-u`. Rode também `npm run test:unit` inteiro: PASS.
- [ ] **Passo 4: commit**

```bash
git add src/backend/contexts/spells src/backend/contexts/classes
git commit -m "refactor(conteudo): magias e classes pelo carregador genérico / spells and classes through the generic loader"
```

---

### Tarefa 7: NOTICE gerado e #289

**Arquivos:**

- Criar: `NOTICE.template.md`, `scripts/content/notice.ts` (função pura e CLI), `scripts/content/notice.unit.test.ts`
- Modificar: `NOTICE.md` (gerado), `package.json` (`"content:notice": "npx tsx scripts/content/notice.ts"`)

**Interfaces:**

- Consome: `SOURCES`, `PROVIDERS`, `contentFiles` (tarefa 2).
- Produz: `renderNotice(template: string, sources: readonly SourceManifest[], providers: readonly Provider[], filesBySource: Readonly<Record<string, readonly string[]>>): string`. `filesBySource` são os arquivos que existem no disco (a CLI lê a pasta; o teste também), para o "Usado em" listar inclusive `es` e `sv`.

O modelo guarda o que não é conteúdo: cabeçalho (GPLv3), retratos da demo, Game Icons, e dois marcadores, `<!-- sources -->` e `<!-- providers -->`. O texto gerado cobre os itens da #289:

- uma seção por fonte com a atribuição oficial de cada idioma, exatamente como no manifesto, e a nota `adapted` (CC BY 4.0 §3(a)(1)(B));
- uma seção por fornecedor com descrição, licença, texto longo (`licenseText` ou link para `licenseFile`) e "Usado em: …" com os caminhos de todas as fontes que ele cobre;
- o caminho do 5etools é `scripts/content/5etools-source.ts`;
- uma seção "Marcas" com a frase de não afiliação, fora dos blocos do SRD.

- [ ] **Passo 1: testes que falham**

- `it('matches the committed NOTICE')`: `renderNotice(...)` igual a `NOTICE.md`. Mensagem: "rode npm run content:notice".
- `it('cites SRD 5.2.1, not 5.2')`: o resultado contém `System Reference Document 5.2.1 ("SRD 5.2.1")` e não contém `("SRD 5.2")`.
- `it('lists every content file under some provider')`: cada caminho de `filesBySource` aparece num "Usado em".
- `it('keeps trademarks out of the SRD sections')`: a frase "não é afiliado" aparece só na seção "Marcas".

- [ ] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts scripts/content/notice.unit.test.ts`. Esperado: FAIL.
- [ ] **Passo 3:** criar o modelo e o script; rodar `npm run content:notice`; ler o `NOTICE.md` gerado inteiro e conferir com o antigo (`git diff NOTICE.md`): nenhum crédito sumiu, inclusive a 5e SRD API e as duas licenças MIT.
- [ ] **Passo 4:** mesmo comando. Esperado: PASS.
- [ ] **Passo 5: commit**

```bash
git add NOTICE.template.md NOTICE.md scripts/content/notice.ts scripts/content/notice.unit.test.ts package.json
git commit -m "feat(conteudo): NOTICE gerado dos manifestos, SRD 5.2.1 / NOTICE generated from manifests, SRD 5.2.1 (#289)"
```

---

### Tarefa 8: página de termos

**Arquivos:**

- Modificar: `app/[locale]/(public)/terms/page.tsx`, `app/[locale]/(public)/terms/page.unit.test.tsx`
- Modificar: `messages/en.json`, `messages/pt.json` (só `terms.sections.gameContent`)
- Talvez criar: `src/frontend/components/legal/Attribution.tsx` (texto com os endereços virando links)

**Interfaces:**

- Consome: `SOURCES` (tarefa 2). A página é server component e pode importar `shared/content/source-manifest.ts`, que só importa os `source.json` (não o índice).

O que muda:

- A lista começa pelas atribuições oficiais dos manifestos, sem tradução, na ordem `srd-5.1`/`en`, `srd-5.2`/`en`, `srd-5.1`/`es`. Cada endereço do texto vira link; `links` do manifesto troca o href (o caso do PDF em espanhol).
- `terms.sections.gameContent.items` em `en` e `pt` perde os três itens de atribuição e fica com: dados das magias de 2014 da 5e SRD API, completadas pelo 5etools; o 5etools fornece itens, condições e classes nas duas edições e as magias de 2024; traduções pt do Foundry VTT Brasil e da decito; espanhol de 2024 do foundryvtt-sinregistrar (magias, itens, condições e classes); traduções da comunidade do RPG World (equipe e voluntários, com apoio de tradução automática); a frase de marcas; o link para o NOTICE.
- `CREDIT_HREFS` perde `srd`, `srd52`, `ccby`, `srdEs` e `ccbyEs` se nenhum item restante os usar, e ganha `decito` se o item pt o citar.

- [ ] **Passo 1: testes que falham** em `page.unit.test.tsx`:

- `it('shows the official SRD attributions exactly')`: o texto de cada atribuição dos manifestos aparece inteiro, em `en` e em `pt`.
- `it('links every address in the attributions')`: `https://www.dndbeyond.com/srd` e `https://creativecommons.org/licenses/by/4.0/legalcode` são `<a>`; o endereço do SRD em espanhol aponta para o PDF.
- `it('credits the community translations')`

- [ ] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts "app/[locale]/(public)/terms"`. Esperado: FAIL.
- [ ] **Passo 3:** implementar; editar `en` e `pt`.
- [ ] **Passo 4:** mesmo comando, mais `hardcoded-text.unit.test.ts`. Esperado: PASS. Abrir `/pt/terms` e `/en/terms` no app (`npm run dev`) e conferir a seção 9 a olho.
- [ ] **Passo 5: commit**

```bash
git add "app/[locale]/(public)/terms" messages/en.json messages/pt.json src/frontend/components/legal
git commit -m "fix(termos): atribuição do SRD 5.2.1 dos manifestos e créditos corrigidos / SRD 5.2.1 attribution from manifests and fixed credits (#289)"
```

---

### Tarefa 9: docs e conferência final

**Arquivos:**

- Modificar: `docs/INDEX.md` ("Regras do jogo › Dados": manifesto, fornecedores, `content:index` e `content:notice`; o plano em "Entregues" depois do merge, aqui em "Em andamento")
- Modificar: `docs/superpowers/specs/2026-11-28-r2-conteudo-com-manifesto-design.md` (só se algo mudou na execução)
- Modificar: `CONTRIBUTING.md`, se ele descreve como importar conteúdo: depois de um `npm run content:*`, rodar `npm run content:index` e `npm run content:notice`

- [ ] **Passo 1:** atualizar os docs; `docs-index.unit.test.ts`: PASS.
- [ ] **Passo 2:** `npm run lint`, `npx tsc --noEmit -p .`, `npm run test:unit`: PASS.
- [ ] **Passo 3:** `npm run build`: sucesso. Depois `npm run start` e abrir uma ficha com magias em `pt` e o Buscar magia: conteúdo traduzido aparece.
- [ ] **Passo 4:** `npm run test:visual` sem `--update-snapshots` (sozinho, sem outro Playwright rodando). Esperado: só a página de termos pode diferir, e só pelo texto.
- [ ] **Passo 5:** conferir que `system-boundary.allowlist.json` não ganhou nenhuma linha (`git diff main -- system-boundary.allowlist.json` vazio ou só remoções).
- [ ] **Passo 6: commit e PR** pelo front-ship, descrição em português e inglês, `Closes #289`.

```bash
git add docs CONTRIBUTING.md
git commit -m "docs(conteudo): manifesto, índice e NOTICE gerados no índice do projeto / manifest, generated index and NOTICE in the project index"
```
