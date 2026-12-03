# Maestria de armas em arquivo (#282, parte 1)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** entregue (#347). Só os dados; a ficha fica para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` a maestria de armas de 2024: a propriedade de maestria de cada arma, o texto das 8 propriedades (Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex) e quantos tipos de arma o Bárbaro, o Guerreiro, o Paladino, o Patrulheiro e o Ladino dominam por nível. Só no SRD 5.2; o 5.1 não tem maestria.

**Arquitetura:**

- `items.json` do SRD 5.2 ganha `mastery` (o id da propriedade, como `sap`) nas armas. O campo é opcional no schema; o importador para se um item do 5.1 trouxer maestria ou se a maestria não estiver no arquivo de propriedades.
- Um tipo de conteúdo novo, `weapon-mastery` (arquivo `weapon-masteries.json`), só no SRD 5.2, no molde das características opcionais: schema, JSON com os ids, `i18n/en` com nome e descrição, `i18n/pt` vazio, uma linha no `source.json`. O índice e o NOTICE são gerados.
- A contagem por nível entra em `tables` do `classes.json` (`CLASS_TABLES['srd-5.2']`, em `scripts/content/class-tables.ts`), com um tipo novo de número, `kind: 'count'`.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `items-base.json` (campos `mastery` e `itemMastery`) e as classes do 5etools fixado (v2.38.0), conferidos no PDF do [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## Conferência no PDF (03/12)

Texto do PDF extraído (mesma extração da #277) e comparado com os arquivos gerados:

- **Tabela de armas (p. 91):** as 38 armas, coluna Mastery, uma a uma, por script. Nenhuma diferença.
- **Propriedades de maestria (p. 90):** os 8 textos. Cleave, Graze, Nick, Push, Sap e Slow batem por script (tirando as tags); Topple e Vex conferidos a olho, porque as tags `{@dc 8}` e `{@variantrule Proficiency|XPHB|Proficiency Bonus}` mostram outro texto que o primeiro argumento. Nenhuma diferença.
- **Bárbaro (p. 28):** coluna Weapon Mastery, níveis 1 a 20: 2 (1–3), 3 (4–9), 4 (10–20). Igual ao 5etools.
- **Guerreiro (p. 47):** 3 (1–3), 4 (4–9), 5 (10–15), 6 (16–20). Igual ao 5etools.
- **Paladino, Patrulheiro e Ladino:** a tabela da classe **não tem** a coluna. O texto da característica Weapon Mastery (nível 1) diz "two kinds of weapons", sem aumentar com o nível. O 5etools também não tem a coluna.
- **Cajado e Cajado de Madeira** (Staff e Wooden Staff, focos, não armas): o 5etools dá `Topple` aos dois, e o PDF diz "Staff (also a Quarterstaff)" (p. 96 e 97). A maestria do Bordão (Quarterstaff) vale para eles.

| Classe      | Weapon Mastery (nível: tipos de arma) | De onde      |
| ----------- | ------------------------------------- | ------------ |
| Bárbaro     | 1: 2, 4: 3, 10: 4                     | coluna       |
| Guerreiro   | 1: 3, 4: 4, 10: 5, 16: 6              | coluna       |
| Paladino    | 1: 2                                  | texto (fixo) |
| Patrulheiro | 1: 2                                  | texto (fixo) |
| Ladino      | 1: 2                                  | texto (fixo) |

## Decisões

Do Claude (conferir):

1. **As propriedades num arquivo próprio** (`weapon-masteries.json`), não dentro de `items.json`: o texto de uma propriedade é um só para todas as armas que a têm, e cada tipo de conteúdo tem um schema; um item com `category` falso só para guardar texto quebraria o catálogo de itens. Quem escreve o arquivo é o importador de itens (`npm run content:items`), porque as duas coisas vêm do mesmo `items-base.json` e a arma só pode citar maestria que existe.
2. **Id pelo nome em inglês, sem o livro:** `"Sap|XPHB"` vira `sap`, como os outros ids. O campo é texto, não uma lista fechada no schema: o teste pelo carregador confere que toda maestria citada existe no arquivo (homebrew pode trazer outras no futuro).
3. **`kind: 'count'`** em `tables`, em vez de uma escolha (`choices`): `choices` guarda categorias de características opcionais e talentos; maestria é escolher tipos de arma, que a ficha vai tratar à parte. A contagem é um número da tabela como Dano de Fúria.
4. **Paladino, Patrulheiro e Ladino com número fixo do texto:** `TableSpec` ganhou a forma `{ value, label }`, que vale do nível da característica em diante. Se o 5etools passar a ter a coluna `label`, o importador para e manda ler a coluna.
5. **Focos que também são Bordão** (Staff, Wooden Staff) ficam com `mastery: 'topple'`, como no 5etools, porque o SRD diz que são também um Bordão. A categoria continua `focus`.
6. **Textos:** só `en`, com as tags do 5etools. Em `pt` o arquivo nasce vazio (`{}`); as traduções vêm pelo Weblate. Nenhuma string do app muda.

## O que fica para o PR da ficha

- Escolher as armas dominadas na ficha e trocar no descanso longo. Bárbaro e Guerreiro trocam **uma** escolha por descanso longo; Paladino, Patrulheiro e Ladino podem trocar **todas** (está no texto da característica, não em dado).
- Restrições de escolha que ficam no texto: Bárbaro só armas corpo a corpo simples ou marciais; Paladino, Patrulheiro e Ladino só armas em que têm proficiência; Guerreiro, simples ou marciais.
- Mostrar a propriedade no ataque e o texto ao consultar.
- Traduções pelo Weblate.
- Nenhum talento nem outra característica do SRD 5.2.1 dá maestria (busca por "mastery" no PDF); se o homebrew trouxer, a ficha precisa de outra fonte de contagem.

## Tarefas

### Tarefa 1: conversão e schema

- [x] Testes em `scripts/content/5etools-items.unit.test.ts` ("maestria de armas (2024)"): id sem o livro, arma sem maestria sem o campo, para com mais de uma maestria, conversão da propriedade, filtro do SRD 5.2, para em campo desconhecido.
- [x] Testes em `scripts/content/5etools-classes.unit.test.ts`: maestria pela coluna como contagem, número fixo do texto, número fixo numa classe que tem a coluna para o importador.
- [x] `weapon-mastery.schema.ts`, `mastery` em `item.schema.ts`, `count` em `class.schema.ts`.
- [x] `toWeaponMastery`, `isSrdWeaponMastery` e `mastery` em `toItemData`; `TableSpec` com `{ value, label }`.

### Tarefa 2: importar e conferir

- [x] `import-5etools-items.ts` escreve `weapon-masteries.json` e confere as maestrias citadas; `source.json` do 5.2 e `notice.ts` com o tipo novo.
- [x] `CLASS_TABLES['srd-5.2']`: as cinco classes.
- [x] `npm run content:items`, `content:classes`, `content:index`, `content:notice`. `content:saved-keys` não se aplica (nenhum item novo).
- [x] Teste pelo carregador: `src/backend/shared/content/weapon-masteries-content.unit.test.ts`.
- [x] Snapshot de `content-characterization.unit.test.ts` atualizado (só as 5 classes de 2024 mudam).

### Tarefa 3: docs

- [x] Este plano, `docs/INDEX.md` ("Regras do jogo" e a tabela de planos) e `docs/class-sheet-coverage.md`.
