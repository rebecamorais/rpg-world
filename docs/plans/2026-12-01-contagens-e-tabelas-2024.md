# Contagens de magias e tabelas da classe em 2024 (#277, parte 1)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** parte 1 entregue (#335). Só os dados; a ficha fica para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11). `CLASS_AUTOMATION.spellProgression` continua só em 2014.

**Objetivo:** o `classes.json` do SRD 5.2 passa a ter as contagens de magias (truques, preparadas, grimório do Mago) e os números da tabela da classe que não são recurso (Dano de Fúria, Artes Marciais, Movimento sem Armadura, Ataque Furtivo), como o do 5.1 já tem.

**Arquitetura:** o importador de classes (`scripts/content/5etools-classes.ts`) deixa de pular as contagens no 5.2. Em 2024 toda classe conjuradora prepara magias por uma tabela fixa (`preparedSpellsProgression` no 5etools), então o schema ganha uma segunda forma de `prepared`: `{ byLevel: Steps<number> }`, ao lado da fórmula de 2014 (`{ levelDivisor }`). `spellCounts` lê as duas. As tabelas entram em `CLASS_TABLES['srd-5.2']` (`scripts/content/class-tables.ts`).

**Tecnologia:** TypeScript, zod, vitest. Fonte: 5etools fixado (v2.38.0), conferido no PDF do [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## Conferência no PDF (01/12)

Texto do PDF extraído com `pypdf` e comparado coluna a coluna, níveis 1 a 20, com o 5etools: truques e preparadas das 8 classes conjuradoras, Dano de Fúria, Artes Marciais, Movimento sem Armadura e Ataque Furtivo. Nenhuma diferença. O grimório do Mago começa com 6 magias ("starts with six level 1 Wizard spells") e ganha 2 por nível.

| Classe      | Truques (nv 1 → 20) | Preparadas (nv 1 → 20) |
| ----------- | ------------------- | ---------------------- |
| Bardo       | 2 → 4               | 4 → 22                 |
| Clérigo     | 3 → 5               | 4 → 22                 |
| Druida      | 2 → 4               | 4 → 22                 |
| Feiticeiro  | 4 → 6               | 2 → 22                 |
| Bruxo       | 2 → 4               | 2 → 15                 |
| Mago        | 3 → 5               | 4 → 25                 |
| Paladino    | —                   | 2 → 15                 |
| Patrulheiro | —                   | 2 → 15                 |

## Decisões

Do Claude (conferir):

1. **`prepared: { byLevel }`** em vez de um campo novo ao lado: a ficha pergunta "quantas preparo" do mesmo jeito nas duas edições, e o schema recusa as duas formas juntas.
2. **Em 2024 não há "magias conhecidas":** o importador para se o 5.2 trouxer `spellsKnownProgression` ou a fórmula de 2014, e para se uma classe trouxer fórmula e tabela juntas.
3. **Fora deste PR:** a coluna de Maestria de Armas (fica com a #282) e a de Invocações (já está em `choices`, com a contagem por nível). Quando se pode trocar as magias preparadas (`preparedSpellsChange`: ao subir de nível ou no descanso longo) fica no texto, para o PR da ficha.
4. **Nada muda na ficha:** `spellCounts` e as tabelas ainda não têm quem as mostre, e a progressão de magia de 2024 continua "pendente" em `CLASS_AUTOMATION`.

## O que fica para o PR da ficha

- Liberar `spellProgression` em 2024 no `CLASS_AUTOMATION` e mostrar as contagens no Grimório.
- Mostrar os números da classe de 2024 na linha "números da classe".
- Dizer quando as preparadas podem ser trocadas.

## Tarefas

### Tarefa 1: schema e `spellCounts`

- [x] Teste: `spellCounts` com `prepared: { byLevel }` devolve o valor do nível e ignora o atributo.
- [x] Schema: `prepared` aceita `{ levelDivisor }` ou `{ byLevel }`.
- [x] `spellCounts` lê as duas formas.

### Tarefa 2: importador

- [x] Teste: classe do 5.2 com truques, tabela de preparadas e grimório ganha as contagens.
- [x] Teste: o importador para com fórmula e tabela juntas, e com magias conhecidas ou fórmula no 5.2.
- [x] Tirar o portão `book === 'srd-5.1'` de `toSpellcasting`.
- [x] `CLASS_TABLES['srd-5.2']`: bárbaro, monge e ladino.

### Tarefa 3: dados e docs

- [x] `npm run content:classes`, `content:index`, `content:notice`.
- [x] Testes pelo carregador: contagens e tabelas do 5.2 nível a nível.
- [x] `docs/class-sheet-coverage.md` e `docs/INDEX.md`.
