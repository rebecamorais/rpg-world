# Armadilhas, perigos e doenças do SRD em arquivo (#372, parte 1: só os dados)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** **aprovado pela Rebeca em 08/12**, as duas tarefas, com a decisão 5 corrigida e a regra da fonte abaixo. As duas tarefas foram feitas no mesmo dia, num PR só, e conferidas frase por frase nos PDFs; as decisões 7 a 9 são do Claude, pela delegação de 08/12. É o último bloco de dados da ordem aprovada em 05/12 (itens mágicos, criaturas, depois este), escrito por um lote sem acompanhamento. Pode andar antes ou depois das criaturas (o plano está no #380): um não depende do outro. Nada foi implementado. Só os dados; usar na mesa fica para a etapa de telas.

**Objetivo:** trazer para `content/` as doenças, armadilhas e perigos do SRD das duas edições.

**Arquitetura:** a dos outros importadores do 5etools (`scripts/content/5etools-<tipo>.ts` com a conversão pura e teste, `import-5etools-<tipo>.ts` com o executor, schema em `shared/systems/dnd5e/content/<tipo>.schema.ts`, ids por `contentIdFromName`, texto por `renderEntries`, campo desconhecido para a importação, `SRD_FIXES` para o texto que o SRD escreve diferente).

- **Filtro por livro diferente dos outros:** estes não estão no livro do jogador. 5.1: doenças e armadilhas do `DMG`. 5.2: doenças e armadilhas do `XDMG`, perigos do `XDMG` e do `XPHB`.
- As funções de limpeza de `5etools-rules.ts` (`render`, `checkFields`, o padrão `SRD_FIXES`/`unusedSrdFixes`) saem para um módulo comum, se o plano das criaturas ainda não tiver feito isso.
- Tipo novo em cada lugar de sempre: `types` e `credits` nos `source.json`, `TYPE_NAME` em `scripts/content/notice.ts`, script no `package.json`, `content:index` e `content:notice`, teste de carregamento no molde de `rules-content.unit.test.ts`, `docs/INDEX.md`.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `conditionsdiseases.json` e `trapshazards.json` do 5etools fixado (v2.38.0), conferidos nos PDFs oficiais do [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) e do [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## O que o 5etools tem (levantamento de 08/12, v2.38.0)

As contagens do levantamento de 26/11 se confirmam.

| Fonte   | Doenças                                                 | Armadilhas                                                                                                                                              | Perigos                                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SRD 5.1 | 3: Cackle Fever, Sewer Plague, Sight Rot                | 8: Collapsing Roof, Falling Net, Fire-Breathing Statue, Pits, Poison Darts, Poison Needle, Rolling Sphere, Sphere of Annihilation (mecânicas e mágicas) | nenhum                                                                                                                                                                                                                      |
| SRD 5.2 | 3: os mesmos nomes, com subtítulo ("Magical Contagion") | 8: Collapsing Roof, Falling Net, Fire-Casting Statue, Hidden Pit, Poisoned Darts, Poisoned Needle, Rolling Stone, Spiked Pit                            | 14: Deep Water, Extreme Cold, Extreme Heat, Frigid Water, Heavy Precipitation, High Altitude, Slippery Ice, Strong Wind, Thin Ice (ambientais, do XDMG); Burning, Dehydration, Falling, Malnutrition, Suffocation (do XPHB) |

- As armadilhas de 2024 têm `rating` (patamar e ameaça: `[{tier: 1, threat: "deadly"}]`), `trigger` (texto) e `duration` (`instant` ou `special` com condição), e tabelas "At Higher Levels" no texto.
- Nenhum "DM" no texto do 5.2.
- Os cinco perigos do XPHB não estão no `rules.json` do 5.2: não duplicam o glossário.

**Texto que vai precisar de `SRD_FIXES`** (os testes de carregamento já barram):

- Falling Net (5.2) cita o "Player's Handbook" (livro pago).
- High Altitude (5.2) aponta para o capítulo 2 do XDMG.
- Cackle Fever (5.1) tem `{@variantrule Madness|DMG}`, e o 5.1 não tem glossário para a tag achar.

## Decisões

Aprovadas pela Rebeca em 08/12; a 5 foi corrigida por ela.

**Regra da fonte (dona, 08/12):** os PDFs oficiais do SRD mandam; o 5etools só traz os dados. Contagens, nomes, mecânicas, tabelas, textos e remissões são conferidos no PDF, e as contagens deste plano são o esperado, não a verdade.

1. **Três arquivos por fonte:** `diseases.json`, `traps.json` e `hazards.json` (só no 5.2). São coisas diferentes na mesa: a doença é um estado, a armadilha está num lugar, o perigo é do ambiente.
2. **Armadilha de 2014 guarda `kind: mechanical | magical`**, a de 2024 guarda `rating`, `trigger` e `duration` como dados. As tabelas de escala ficam no texto.
3. **Perigo guarda `environmental: true`** quando o 5etools marca (os nove do XDMG).
4. **Subtítulo da doença de 2024 vira texto traduzível** (`type`, no `i18n/en/`), não enum.
5. **Remissão a livro pago vira a redação do SRD** (Falling Net, High Altitude): o texto fica como o PDF imprime. Nada mecânico some, nenhuma regra é inventada, e texto de livro pago não entra nem parafraseado. A tag de Loucura do 5.1 vira texto simples, como no glossário.
6. **`{@hazard}` fica no texto como vem**; tags clicáveis são outro trabalho.

Do Claude, na implementação (delegação de 08/12):

7. **A armadilha de 2024 guarda a linha de duração impressa** em `duration` no texto, também quando é instantânea. O 5etools guarda só `instant` para a Estátua que Lança Fogo e os Dardos Envenenados, mas o PDF (p. 199-200) diz que elas reiniciam ("Instantaneous, and the trap resets at the start of the next turn…"); a linha vem de uma tabela do importador, conferida no PDF.
8. **O SRD 5.1 não tem perigos.** Queda, Sufocamento e Comida e Água estão em "The Environment" (regras de aventura), não como perigos; ficam para a auditoria do fim do conteúdo, com o resto do glossário que o 5.1 não tem.
9. **Os textos de limpeza** (`render`, `checkFields`, `SRD_FIXES`, gravação dos arquivos) saíram de `5etools-rules.ts` para `scripts/content/5etools-common.ts`; o glossário importado não mudou.

## O que a conferência nos PDFs achou

Cada frase do texto em inglês foi procurada no PDF (as que não acharam por quebra de página foram conferidas à mão). Diferenças que viraram `SRD_FIXES`:

- 5.1: Loucura da Febre Gargalhante (`as described in "Madness."`, como o glossário), a remissão ao capítulo 8 nos Fossos e ao capítulo 7 na Esfera de Aniquilação.
- 5.2: o Player's Handbook na Rede Caindo (vira "Adventuring Gear"), os parênteses no Fosso Escondido, a vírgula nos Dardos Envenenados, o capítulo 2 na Grande Altitude (vira "Travel Pace") e a remissão à Água Gelada no Gelo Fino, que o PDF imprime.

## Fora deste PR

- Usar na mesa ou na ficha.
- Traduções: pelo Weblate.

## Tarefas

### Task 1: doenças

- [x] Schema `{ id }` com texto `{ name, type?, description }`; importador lendo `disease` do `conditionsdiseases.json`; filtro `DMG`/`XDMG`.
- [x] A tag de Loucura do 5.1 em `SRD_FIXES`; tipo novo ligado em todos os lugares; teste de carregamento.
- [x] Conferir nos PDFs, frase por frase.

### Task 2: armadilhas e perigos

- [x] Schemas de armadilha e perigo (decisões 2 e 3); um importador para `trapshazards.json`.
- [x] `SRD_FIXES` de Falling Net e High Altitude; tipos ligados; teste de carregamento.
- [x] Conferir nos PDFs, frase por frase; atualizar o `docs/INDEX.md` e o estado deste plano.
