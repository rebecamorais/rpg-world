# Criaturas do SRD em arquivo (#287, parte 1: só os dados)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** **aprovado pela Rebeca em 08/12**, as quatro tarefas, com as decisões 3, 4, 6 e 7 corrigidas e os requisitos abaixo. É o próximo passo da ordem aprovada em 05/12 (itens mágicos, depois as criaturas, depois armadilhas, perigos e doenças, #372), escrito por um lote sem acompanhamento. Nada foi implementado. Só os dados; o combate e a ficha ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` as fichas de criatura do SRD das duas edições, no molde dos outros arquivos do SRD, para que o combate da mesa possa depois oferecer "adicionar criatura do SRD" (o terceiro item da #287, fora deste plano).

**Por quê:** hoje o mestre monta cada PdM ou monstro à mão. É o maior volume de conteúdo do SRD e o último grande bloco de dados antes das telas.

**Arquitetura:** a dos outros importadores do 5etools.

- `scripts/content/5etools-creatures.ts` com a conversão pura (e teste unitário) e `scripts/content/import-5etools-creatures.ts` com o executor, como `import-5etools-conditions.ts`: filtra por livro e flag (`BOOKS`: `srd-5.1` → `MM`/`srd`, `srd-5.2` → `XMM`/`srd52`), ordena por id, valida com `z.array(creatureDataSchema).parse`, escreve `<fonte>/creatures.json` e `<fonte>/i18n/en/creatures.json` com `writeFormatted`, e cria `i18n/pt/creatures.json` vazio só se não existir.
- `shared/systems/dnd5e/content/creature.schema.ts` com `creatureDataSchema`, `creatureTextSchema` e `creatureTranslationSchema` (`.partial()`), no molde de `rule.schema.ts`. Ids por `contentIdFromName`.
- Texto por `renderEntries` (`scripts/content/5etools-spells.ts`). As funções de limpeza de `5etools-rules.ts` (`unprompt`, `unlink`, `withoutNotes`, `render`) saem para um módulo comum em vez de serem copiadas.
- Campo desconhecido para a importação (`checkFields` com lista `IGNORED`), como nos itens e no glossário. Nome e texto que o SRD escreve diferente vão por `SRD_NAMES` e `SRD_FIXES`, que param quando a troca deixa de achar o texto. "DM" vira "GM" em todo texto (decisão 26 dos itens).
- Ligação de um tipo novo: `types` e `credits` nos dois `source.json`, `TYPE_NAME` em `scripts/content/notice.ts`, script `content:creatures` no `package.json`, depois `content:index` e `content:notice`, teste de carregamento em `src/backend/shared/content/` no molde de `rules-content.unit.test.ts`, e o `docs/INDEX.md`.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `bestiary/bestiary-mm.json` e `bestiary/bestiary-xmm.json` do 5etools fixado (v2.38.0), conferidos nos PDFs oficiais: [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) e [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## O que o 5etools tem (levantamento de 08/12, v2.38.0)

- **SRD 5.1:** 322 criaturas no `bestiary-mm.json` com `srd: true` (de 450), mais o Avatar of Death (`bestiary-dmg.json`). Nenhuma com nome diferente do SRD.
- **SRD 5.2.1:** 330 no `bestiary-xmm.json` com `srd52: true` (de 503), mais 4 invocações de magia do `bestiary-xphb.json` (Animated Object, Draconic Spirit, Giant Insect, Otherworldly Steed) e 2 do `bestiary-xdmg.json` (Avatar of Death, Giant Fly).
- **ND:** 0 (29/29), 1/8 (18/19), 1/4 (32/32), 1/2 (33/27), 1 (25/27), 2 (41/42), e cerca de 144/154 do 3 ao 30.
- 37 nomes só no 5.1 (Orc, Gnoll, Thug, Veteran, Androsphinx…) e 45 só no 5.2 (Goblin Warrior, Tough, Pirate, Sphinx of Valor, dinossauros…). Nenhuma entrada SRD usa `_copy`.
- **Formas que pedem cuidado:** CA com origem e com condição (Ankheg: 14 de armadura natural, 11 caído; só no 5.1); deslocamento com condição (`fly 90 (hover)`), alternativo (Werebear) e à escolha (Swarm of Insects, 5.2); ND com covil (`lair`), coven das bruxas, e `xpLair` no 5.2; tamanho duplo (`S`/`M`, 36 no 5.2); resistências com nota (`from nonmagical attacks`); conjuração que no 5.2 aparece como ação, ação bônus, reação ou lendária (`displayAs`).
- **Só no 5.2:** `initiative`, `bonus` (58), `treasure`, `gear` (45), `legendaryActionsLair` (27).
- **Fora do SRD no 5etools:** os `legendaryGroup` (ações de covil e efeitos regionais, em `legendarygroups.json`) não têm flag do SRD em nenhuma das duas edições; os `variant` do 5.1 incluem textos de outros livros (Customizing Dragons, do FTD, ×40; New Giant Options, do SKT, ×6).

## Decisões

Aprovadas pela Rebeca em 08/12; a 3, a 4, a 6 e a 7 foram corrigidas por ela.

1. **Um arquivo `creatures.json` por fonte**, não `monsters.json` como a issue escreve: o SRD 5.2 chama tudo de criatura (animais e PdMs no mesmo bloco), e o tipo (`beast`, `humanoid`…) já separa.
2. **Mecânica como dado, texto como texto.** CA, PV (média e fórmula), deslocamentos, atributos, salvaguardas, perícias, sentidos, Percepção passiva, idiomas, ND, resistências e imunidades são dados; traços, ações, ações bônus, reações e ações lendárias ficam como blocos de texto com nome, em `i18n/en/`. A ficha e o combate decidem depois o que viram botões.
3. **Ações de covil e efeitos regionais entram só se o PDF do SRD os imprime.** A falta da marca do 5etools não prova que não estão no SRD: a tarefa 4 confere cada criatura com covil no PDF. O que o SRD imprime entra com a criatura; o que não imprime fica fora. A criatura sempre guarda o ND com covil e o número de ações lendárias no covil, que estão no bloco.
4. **Os quadros `variant` do 5.1 são conferidos um a um no PDF, nesta parte.** Os que o SRD 5.1 imprime e cabem nos dados (texto com nome, ligado à criatura) entram; os de livro pago (Customizing Dragons, New Giant Options) ficam fora; os duvidosos vão para uma lista no fim deste plano, sem parar a importação.
5. **Invocações de magia e criaturas do livro do mestre entram** (as 4 do XPHB, o Avatar of Death e a Giant Fly), porque estão no SRD e as magias já em arquivo as citam.
6. **`gear` do 5.2 aponta para a chave do item** (`dnd5e:srd-5.2:item:<id>`) quando o item está em `items.json`; o importador para se não achar. Cada referência que não acha é investigada: nada some em silêncio, e nenhum item fora do SRD entra só para a referência fechar.
7. **As tags de bloco de estatística (`{@hit}`, `{@atk}`, `{@h}`, `{@recharge}`, `{@actSave…}`) ficam no texto como vêm.** Hoje `shared/content/tags.ts` não as mostra direito (`{@hit 14}` vira "14", `{@h}` some); ensinar isso é outro PR, independente e compatível, que o Claude faz sozinho. Nenhuma tela mostra criaturas antes dele.

**Requisitos (dona, 08/12):**

- Os PDFs oficiais do SRD mandam; o 5etools só traz os dados. As contagens deste plano são o esperado, a conferir no PDF.
- Conferir todo campo mecânico, não só nome, CA, PV e ND: CA com condição, deslocamentos, resistências e imunidades com nota, conjuração, salvaguardas, iniciativa, tamanho, tipo de ação, ações lendárias e o que só existe numa edição.
- Edições separadas: nada do 5.2 no 5.1 e vice-versa. Saída determinística, ids estáveis.
- Importação por partes não apaga o que já entrou: a tarefa 2 roda o importador inteiro, e o teste de carregamento falha se uma criatura já servida sumir.
- Testes de regressão para as formas raras do bloco e as diferenças conhecidas do 5etools. Campo mecânico desconhecido para a importação.
- Conferir índice, créditos, NOTICE e o carregamento.

## Fora deste PR

- Escolher uma criatura do SRD ao adicionar participante no combate (terceiro item da #287), e qualquer mudança de tela.
- As tags de bloco de estatística em `shared/content/tags.ts` (decisão 7).
- Ações de covil, efeitos regionais e quadros `variant` (decisões 3 e 4).
- Traduções: pelo Weblate, como os outros arquivos.

## Tarefas

Cada tarefa é um PR.

### Task 1: schema e as criaturas de ND 0 a 1 do 5.1

- [ ] Mover `unprompt`, `unlink`, `withoutNotes` e `render` de `5etools-rules.ts` para um módulo comum, sem mudar o que o glossário gera (rodar `npm run content:rules` e conferir que nada muda).
- [ ] `creature.schema.ts` com as formas do levantamento, e teste unitário com uma criatura de cada forma (Ankheg, Werebear, Swarm of Insects, uma bruxa, um dragão).
- [ ] `5etools-creatures.ts` e `import-5etools-creatures.ts`, com a lista `IGNORED` dos campos de índice do 5etools (`*Tags`, `conditionInflict*`, `savingThrowForced*`, `miscTags`, `soundClip`, `hasFluff*`, `referenceSources`, `otherSources`, `basicRules*`, `reprintedAs`, `group`, `dragonAge`, `dragonCastingColor`, `familiar`, `altArt`, `attachedItems`, `alias`, `hasToken`, `page`).
- [ ] Importar só ND 0 a 1 do 5.1 (137 criaturas), ligar o tipo novo (`source.json`, `notice.ts`, `package.json`, índice, NOTICE) e o teste de carregamento.
- [ ] Conferir no PDF do SRD 5.1, por script: nome, CA, PV, ND e cada frase dos blocos de texto. Diferenças em `SRD_FIXES`.

### Task 2: o resto do 5.1

- [ ] Importar as 322 do MM e o Avatar of Death, com conjuração e ações lendárias.
- [ ] Conferir no PDF do SRD 5.1, como na tarefa 1.
- [ ] `npm run content:saved-keys` não muda (criaturas não são salvas na ficha hoje); conferir.

### Task 3: o 5.2

- [ ] Importar as 330 do XMM e as 6 do XPHB e do XDMG: iniciativa, ações bônus, conjuração por `displayAs`, deslocamento alternativo e à escolha, tamanho duplo, `gear` com a chave do item, "DM" → "GM".
- [ ] Conferir no PDF do SRD 5.2.1, como na tarefa 1.

### Task 4: conferência final e docs

- [ ] Conferir nos PDFs se algum bloco imprime ações de covil e quantas ações lendárias no covil (decisão 3).
- [ ] Atualizar o `docs/INDEX.md` (regras do jogo e tabela de planos) e o estado deste plano.
