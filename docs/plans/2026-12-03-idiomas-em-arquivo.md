# Idiomas em arquivo (#288, parte 1)

> **Para agentes:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** entregue (#346). Só os dados; a ficha fica para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11). A metade "raças e antecedentes por edição" da #288 muda a ficha e fica fora deste PR.

**Objetivo:** trazer para `content/` os idiomas das duas edições, com o tipo de cada um (padrão, exótico, raro, secreto), para que a ficha de 2024 possa oferecer a Língua de Sinais Comum. Hoje `shared/systems/dnd5e/languages.ts` é a lista do 5.1 e serve às fichas das duas edições.

**Arquitetura:** um tipo de conteúdo novo, `language` (arquivo `languages.json`), nas duas fontes, no mesmo molde dos talentos e das características opcionais ([caracteristicas-opcionais-em-arquivo](2026-12-01-caracteristicas-opcionais-em-arquivo.md)): schema, importador, os JSON e uma linha no `source.json`; o índice e o NOTICE são gerados.

**Tecnologia:** TypeScript, zod, vitest, `tsx` para o importador. Fonte: `languages.json` do 5etools fixado em `scripts/content/5etools-source.ts` (v2.38.0).

| Fonte   | Padrão                                      | Exóticos | Raros | Secretos                | Total |
| ------- | ------------------------------------------- | -------- | ----- | ----------------------- | ----- |
| SRD 5.1 | 8                                           | 8        | —     | 2 (Druídico, Gíria)     | 18    |
| SRD 5.2 | 10 (com Língua de Sinais Comum e Dracônico) | —        | 9     | entre os raros no 5.2.1 | 19    |

Filtro: `source === 'PHB' && srd === true` para o 5.1, `source === 'XPHB' && srd52 === true` para o 5.2 (igual ao `isSrdFeat`).

## Conferência no PDF (03/12)

Texto dos PDFs oficiais extraído e comparado com o que o importador gerou.

- **SRD 5.1, p. 59 ("Languages"):** tabela _Standard Languages_ com Common, Dwarvish, Elvish, Giant, Gnomish, Goblin, Halfling e Orc; _Exotic Languages_ com Abyssal, Celestial, Draconic, Deep Speech, Infernal, Primordial, Sylvan e Undercommon. O texto cita os secretos ("thieves' cant or the tongue of druids") e os dialetos do Primordial (Auran, Aquan, Ignan, Terran). Druídico vem do Druida (p. 19) e a Gíria dos Ladrões do Ladino (p. 39). A coluna _Script_ bate com o 5etools nos 16 idiomas (Deep Speech sem escrita).
- **SRD 5.2.1, p. 20 ("Choose Languages"):** _Standard Languages_ com Common, Common Sign Language, Draconic, Dwarvish, Elvish, Giant, Gnomish, Goblin, Halfling e Orc; _Rare Languages_ com Abyssal, Celestial, Deep Speech, Druidic, Infernal, Primordial, Sylvan, Thieves' Cant e Undercommon. O Primordial inclui Aquan, Auran, Ignan e Terran.

Nenhuma diferença nos nomes e nos tipos. Duas diferenças do 5etools em relação ao SRD, que ficaram de fora (decisão 3): os falantes típicos do 5.1 (o 5etools dá "mind flayers, beholders" para Deep Speech, o SRD "Aboleths, cloakers") e a origem e a escrita do 5.2 (o SRD 5.2.1 não tem essas colunas).

**Mudança de 2014 para 2024 que a ficha precisa saber:** Dracônico é exótico no 5.1 e padrão no 5.2.1.

## Decisões

Do Claude (conferir):

1. **Os ids do 5.1 são os que a ficha já salva** (`proficiencies.languages`, validado por `LANGUAGE_IDS` em `characters.schemas.ts`). `languages.unit.test.ts` compara cada grupo de `LANGUAGE_GROUPS` (padrão, exótico, secreto) com o arquivo do 5.1, e confere que o 5.2 só acrescenta `common-sign-language`. Para isso `LANGUAGE_GROUPS` passou a ser exportado; nada mais muda em `languages.ts`.
2. **Tipos com o nome do SRD de cada edição:** `standard`, `exotic` e `secret` no 5.1; `standard` e `rare` no 5.2 (o 5.2.1 põe Druídico e Gíria entre os raros). O importador para se um tipo não for o da edição.
3. **Só o que está no SRD:** a escrita (`script`, id de um idioma do mesmo arquivo) só no 5.1, que tem a coluna; sem falantes típicos (os do 5etools vêm do Livro do Jogador e diferem do SRD) e sem a origem do 5.2. Os textos dos idiomas que o 5etools traz em `entries` (Anão, Dracônico, Élfico…) são traços das espécies e das classes, já em `species.json` e `classes.json`.
4. **Dialetos do Primordial** como dado (`dialects: ['auran', 'aquan', 'ignan', 'terran']`) e nome em `i18n/en` (`dialects: { auran: 'Auran', … }`), na ordem do 5etools.
5. **O importador para em campo que não conhece**, como o de talentos.
6. **Textos:** só o nome (e os dos dialetos). Em `pt` o arquivo nasce vazio (`{}`); os nomes em português que a ficha mostra continuam em `messages` (`proficiencies.languages.<id>`), e as traduções do conteúdo vêm pelo Weblate.

## O que fica para o PR da ficha

- Lista de idiomas por edição na ficha: em 2024, a do `srd-5.2/languages.json` (com `common-sign-language`); em 2014 e sem edição, a do 5.1. `LANGUAGE_IDS` em `characters.schemas.ts` passa a aceitar `common-sign-language`, e `messages` ganha o nome (en e pt).
- Se a ficha agrupar por tipo: padrão e exótico em 2014, padrão e raro em 2024 (Dracônico muda de grupo).
- `languages.ts` deixa de ser a fonte (ou passa a ler os arquivos), e o teste de deriva dos ids muda junto.
- A outra metade da #288: raças e antecedentes por edição.

## Restrições globais

- Código e comentários em inglês; docs e nomes de teste em português (prática do projeto).
- Nada na ficha, na criação ou em `src/frontend/` muda.
- Depois de rodar o importador: `npm run content:index` e `npm run content:notice`. `content:saved-keys` não se aplica (só magias e itens).
- `i18n/pt/languages.json` só é criado se não existir; nunca sobrescrito.

## Pontos para a revisão

1. **Campo novo no 5etools** num pin futuro: o importador para com `fields the importer doesn't know` (tarefa 1).
2. **Tipo fora da edição** (um `exotic` no 5.2): o importador para (tarefa 1).
3. **Id do 5.1 que se afasta da ficha:** `languages.unit.test.ts` falha (tarefa 2).
4. **Idioma de espécie que não existe** no arquivo da mesma fonte, ou escrita que não é idioma: `languages-content.unit.test.ts` falha (tarefa 2).

---

### Tarefa 1: schema e conversão

**Arquivos:**

- Criar: `shared/systems/dnd5e/content/language.schema.ts`
- Criar: `scripts/content/5etools-languages.ts`
- Teste: `scripts/content/5etools-languages.unit.test.ts`

- [x] **Passo 1: testes que falham:** `'id pelo nome, tipo e escrita (5.1)'`, `"Thieves' Cant vira thieves-cant, sem escrita, e Deep Speech fica sem escrita"`, `'dialetos com id e nome'`, `'no 5.2 a escrita e a origem ficam de fora (não estão no SRD 5.2.1)'`, `'para em campo ou tipo que não conhece'`, `'filtra pelo livro e pela marca do SRD'`.
- [x] **Passo 2:** `npx vitest run --config ./test/vitest.config.unit.ts scripts/content/5etools-languages.unit.test.ts` falha (módulo não existe).
- [x] **Passo 3:** escrever o schema e `toLanguage(language, book)`.
- [x] **Passo 4:** o mesmo comando passa.
- [x] **Passo 5: commit** `feat(conteudo): schema e conversão dos idiomas / languages schema and conversion (#288)`.

### Tarefa 2: importar, registrar e conferir os arquivos

**Arquivos:**

- Criar: `scripts/content/import-5etools-languages.ts`
- Modificar: `package.json` (`content:languages`), `scripts/content/notice.ts` (`language: 'idiomas'`), `content/dnd5e/srd-5.{1,2}/source.json` (`"language": "languages"` e o tipo nos créditos `5etools`/`en` e `rpg-world-community`/`pt`), `shared/systems/dnd5e/languages.ts` (exporta `LANGUAGE_GROUPS`)
- Gerados: `content/dnd5e/srd-5.{1,2}/languages.json`, `i18n/en/languages.json`, `i18n/pt/languages.json` (`{}`), `content-index.generated.ts`, `NOTICE.md`
- Testes: `src/backend/shared/content/languages-content.unit.test.ts`, `shared/systems/dnd5e/languages.unit.test.ts`

- [x] **Passo 1: testes que falham**, pelo `loadSources('language', …)`: `'as duas fontes carregam e passam nos schemas, em en e pt'` (18 e 19), os grupos de cada fonte, `'a escrita é um idioma do mesmo arquivo'`, `'todo dialeto tem nome em inglês'`, `'os idiomas das espécies existem no arquivo da mesma fonte'`; e em `languages.unit.test.ts`, `'os %s são os mesmos do SRD 5.1'` e `'o SRD 5.2 só acrescenta a Língua de Sinais Comum, que a ficha ainda não tem'`.
- [x] **Passo 2:** falham (tipo sem arquivo).
- [x] **Passo 3:** `npm run content:languages` (`Languages: SRD 5.2 19, SRD 5.1 18, from 5etools v2.38.0`), depois `npm run content:index` e `npm run content:notice`.
- [x] **Passo 4:** os testes passam, e `npx vitest run scripts/content src/backend/shared/content shared/content`.
- [x] **Passo 5: commit** `feat(conteudo): idiomas do SRD 5.1 e 5.2 em arquivo / SRD 5.1 and 5.2 languages in content files (#288)`.

### Tarefa 3: docs

- [x] **Passo 1:** em `docs/INDEX.md`, "Regras do jogo": `languages.json` nas duas fontes; na tabela de planos, a linha deste plano.
- [x] **Passo 2:** `npx vitest run docs-index` passa.
- [x] **Passo 3: commit** `docs(conteudo): índice e plano dos idiomas / languages index and plan (#288)`.
