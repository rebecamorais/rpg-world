# Criaturas do SRD em arquivo (#287, parte 1: só os dados)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** **aprovado pela Rebeca em 08/12**, as quatro tarefas, com as decisões 3, 4, 6 e 7 corrigidas e os requisitos abaixo. É o próximo passo da ordem aprovada em 05/12 (itens mágicos, depois as criaturas, depois armadilhas, perigos e doenças, #372), escrito por um lote sem acompanhamento. **Tarefa 1 feita em 08/12** (as 137 criaturas de ND 0 a 1 do 5.1, conferidas no PDF). **Tarefa 2 feita em 08/12** (as 322 criaturas do 5.1, conferidas no PDF). **Tarefas 3 e 4 feitas em 08/12, num PR só** (as 336 criaturas do 5.2.1, conferidas no PDF, e a conferência de covil nos dois PDFs): o plano está entregue. Só os dados; o combate e a ficha ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11). **Depois (08/12):** o [fechamento do SRD](2026-12-08-fechamento-do-srd.md) trouxe a Mosca Gigante do 5.1 (p. 222, que o 5etools guarda no DMG sem a flag), e o 5.1 passou a 323.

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

- **SRD 5.1:** 322 criaturas no `bestiary-mm.json` com `srd: true` (de 450), mais o Avatar of Death (`bestiary-dmg.json`). Nenhuma com nome diferente do SRD (o PDF só põe alguns títulos em ordem de índice: "Gnome, Deep (Svirfneblin)"; decisão 10).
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
- Ações de covil e efeitos regionais (decisão 3), conferidos na tarefa 4. Os quadros `variant` entram tarefa a tarefa, conferidos no PDF (decisão 4).
- Traduções: pelo Weblate, como os outros arquivos.

## Tarefas

Cada tarefa é um PR.

### Task 1: schema e as criaturas de ND 0 a 1 do 5.1

- [x] Mover `unprompt`, `unlink`, `withoutNotes` e `render` de `5etools-rules.ts` para um módulo comum, sem mudar o que o glossário gera (rodar `npm run content:rules` e conferir que nada muda). Feito no PR das doenças (`5etools-common.ts`).
- [x] `creature.schema.ts` com as formas do levantamento, e teste unitário com uma criatura de cada forma. Feito com as formas que existem até o ND 1 (Ankheg, enxame, Drow, Grimlock, resistência com nota, correções da errata, caixa de variante); Werebear, bruxa e dragão entram nos testes da tarefa 2, junto com as criaturas deles.
- [x] `5etools-creatures.ts` e `import-5etools-creatures.ts`, com a lista `IGNORED` dos campos de índice do 5etools.
- [x] Importar só ND 0 a 1 do 5.1 (137 criaturas), ligar o tipo novo (`source.json`, `notice.ts`, `package.json`, índice, NOTICE) e o teste de carregamento.
- [x] Conferir no PDF do SRD 5.1, por script: cada linha de estatística (tipo, CA, PV, deslocamento, atributos, salvaguardas, perícias, resistências, imunidades, sentidos, idiomas, ND, nomes dos blocos) e cada frase dos blocos de texto. Diferenças em `SRD_FIXES`, `SRD_FIELD_FIXES` e `SRD_NAME_FIXES`.

### Task 2: o resto do 5.1

- [x] Importar as 322 do MM e o Avatar of Death, com conjuração e ações lendárias.
- [x] Conferir no PDF do SRD 5.1, como na tarefa 1.
- [x] `npm run content:saved-keys` não muda (criaturas não são salvas na ficha hoje); conferir.

### Task 3: o 5.2

- [x] Importar as 330 do XMM e as 6 do XPHB e do XDMG: iniciativa, ações bônus, conjuração por `displayAs`, deslocamento alternativo e à escolha, tamanho duplo, `gear` com a chave do item, "DM" → "GM".
- [x] Conferir no PDF do SRD 5.2.1, como na tarefa 1.
- [x] Com o Avatar of Death e a Giant Fly do 5.2 no arquivo, devolver aos dois itens o "(see the accompanying stat block)" do PDF (decisão 28 dos itens mágicos).

### Task 4: conferência final e docs

- [x] Conferir nos PDFs se algum bloco imprime ações de covil e quantas ações lendárias no covil (decisão 3).
- [x] Atualizar o `docs/INDEX.md` (regras do jogo e tabela de planos) e o estado deste plano.

## O que a conferência da tarefa 1 achou (08/12)

Dois scripts compararam as 137 criaturas com o texto do PDF do SRD 5.1: um refaz cada linha de estatística a partir dos dados e a procura no bloco da criatura; o outro procura cada frase dos blocos de texto. Tudo o que sobrou foi resolvido assim:

- **Errata do Monster Manual que o SRD não tem** (o 5etools segue a errata; vale o PDF): PV do Duergar (4d8 + 8, p. 305), etiqueta `shapechanger` do Imp e do Quasit (p. 277 e 273), "that aren't silvered" na resistência do Imp, "Claws (Bite in Beast Form)" do Quasit, os idiomas do Esqueleto e do Zumbi ("knew in life", p. 346 e 356), o Luring Song da Harpia, a Shadow Stealth da Sombra e três frases menores. Cada troca diz a página e para a importação se o 5etools mudar.
- **Caixas de variante (decisão 4):** até o ND 1, o SRD 5.1 imprime duas: "Insect Swarms" (p. 390-391) e "Diseased Giant Rats" (p. 378). Os quatro enxames da primeira (besouros, centopeias, aranhas, vespas) são criaturas com `variantOf: 'swarm-of-insects'`, conferidos contra o bloco de base e a caixa; a segunda vai no texto do Rato Gigante (`variants`), com a frase do ND que o 5etools perde. As caixas do Monster Manual que o SRD não imprime (Familiars, Summon Mephits, Drow Magic Armor, Giant Lizard Traits, Psychic Gray Ooze, Satyr Pipes, Warhorse Armor, Customizing Dragons) ficam fora, numa lista do importador; uma caixa que não está na lista para a importação.
- **Falsos alarmes** do script de frases: quebras de página no meio da frase (Armadura Animada, Javali, Drow, Hiena Gigante, Vespa Gigante, Tubarão de Recife).

Decisões do Claude, **aprovadas pela Rebeca em 08/12** (valem para as próximas tarefas):

8. **Erros de digitação óbvios do PDF não são copiados.** "has following" (Acólito), "an 20-foot" (filhotes de dragão de latão e de cobre), "make on a" (Imp), "its takes" (Monstro da Ferrugem): o texto fica como o 5etools corrige. A regra muda, a mecânica não.
9. **O enxame de uma caixa de variante é uma criatura**, com o campo `variantOf`, e não um texto no Enxame de Insetos: o combate vai precisar de um bloco de cada um para adicionar, e o 5etools já monta esse bloco a partir do SRD.
10. **Nome na ordem de leitura.** O PDF do 5.1 põe alguns títulos em ordem de índice ("Gnome, Deep (Svirfneblin)"); o arquivo guarda "Deep Gnome (Svirfneblin)", o nome que o próprio SRD usa no texto e no 5.2. O id não muda.
11. **Alinhamento como texto** ("any alignment", "neutral evil") e as etiquetas do tipo como dado em inglês (`shapechanger`), como o resto do conteúdo; a tradução das etiquetas fica com a tela que as mostrar.

## O que a conferência da tarefa 2 achou (08/12)

O 5etools tem 323 blocos no Monster Manual com a flag do SRD; o PDF do SRD 5.1 imprime **322**: o Súcubo e o Íncubo são um bloco só ("Succubus/Incubus", p. 349). As 137 criaturas da tarefa 1 continuam iguais, campo a campo. Os mesmos dois scripts da tarefa 1, agora com a frase procurada só no bloco da própria criatura, conferiram as 322. Sobraram só os erros de digitação da decisão 8 e três linhas esperadas (o rótulo "Damage Resistance" no singular do Arquimago e o deslocamento dos enxames, que vem da caixa).

**Diferenças de mecânica** (o 5etools segue a errata do Monster Manual ou erra; vale o PDF, cada troca com a página e parando a importação se o 5etools mudar):

- **Números:** deslocamento de escavação do Dragão de Latão Adulto (30 pés); +5 e +2 do Veterano Meio-Dragão Vermelho; Arcanismo +18 do Lich; perícias da Bruxa Noturna; Religião +4 do Sacerdote; "+9 to hit" da Mordida e do Ferrão do Verme Púrpura (o 5etools tem +14); CD 21 do Ataque de Asa do Dragão de Prata Adulto; CD 10 do Cavalo-Marinho Gigante; recarga 5–6 da Teia do Ettercap e 6 do Sopro Venenoso do Golem de Ferro; "3/day" do Efreeti.
- **Ataques e regras:** o Multiataque da Marilith ("makes seven attacks") e do Lobisomem; Reactive da Marilith; Ambusher do Doppelganger; Variable Illumination do Fogo-Fátuo; munição não mágica do Monstro da Ferrugem; alcance da Salamandra; "one target" da Doninha; "Sneak Attack" sem "(1/Turn)" do Assassino; ordem das magias do Lich.
- **Resistências e defesas:** os licantropos ("not made with silvered weapons"); CA de armadura escrita como o SRD (Erínia, Gigante de Fogo, Cavaleiro, Veterano); ordem das imunidades do Diabo do Gelo; nota de resistência da Bruxa Noturna.
- **Idiomas:** Alce Gigante ("and Sylvan") e Kraken.
- **Remissões ao Monster Manual:** a mordida dos cinco licantropos liga a regra "Player Characters as Lycanthropes" do Monster Manual; o SRD diz só "cursed with werewolf lycanthropy" (p. 326-328), e o arquivo também.

**Blocos que o SRD não imprime** (ficam fora, numa lista do importador): Turn Immunity do Avatar da Morte (p. 218), Turn Defiance do Ghast (p. 311), Night Hag Items (p. 319). Das 24 caixas de variante que o 5etools traz nessas criaturas, o SRD 5.1 imprime só "Diseased Giant Rats" (tarefa 1); as outras 23 (Customizing Dragons, Genie Powers, Hag Covens, Nonhuman Lycanthropes…) estão na lista do importador como fora do SRD. A caixa "Insect Swarms" o 5etools já traz como os quatro enxames.

**Ações lendárias:** o 5etools não traz o parágrafo de abertura; o importador o escreve como o SRD 5.1 (número de ações, "Only one legendary action option…", "regains spent legendary actions"), com o nome curto que o PDF usa ("the dragon", "the sphinx", o nome próprio sem "The"). O número fica nos dados (`legendaryActions`). **Covil e efeitos regionais:** o SRD 5.1 não imprime nenhum; o ND "em coven" das bruxas vem de uma caixa que o SRD não tem e fica fora.

**Casos especiais:** o Avatar da Morte tem PV em palavras ("half the hit point maximum of its summoner") e ND "—": os dois ficam só no texto, sem número nos dados (XP 0). O alinhamento com chance do Gigante das Nuvens sai como o PDF ("neutral good (50%) or neutral evil (50%)"). A conjuração que o 5etools esconde (`hidden`) não é impressa.

**Correções de redação** (decisão 8, sem mudar mecânica): "an 60-foot", "has following", "its takes", "make on a", "Strength and succeeding", o ponto que falta no Cloaker, a posição do asterisco do Arquimago. O texto fica como o 5etools corrige.

## O que a conferência das tarefas 3 e 4 achou (08/12)

O 5etools marca 336 criaturas do SRD 5.2.1 (330 do Monster Manual, as 4 que as magias do livro do jogador invocam e o Avatar of Death e a Giant Fly do livro do mestre). O PDF imprime **336 blocos**, com os mesmos nomes, nos dois sentidos. Dois scripts conferiram cada linha de estatística (tipo, CA, iniciativa, PV, deslocamento, os seis atributos com modificador e salvaguarda, perícias, resistências, imunidades, equipamento, sentidos, idiomas, ND com XP no covil e bônus de proficiência, parágrafo lendário, nomes dos blocos) e cada frase dos blocos, só no bloco da própria criatura. Sobrou zero frase; das linhas, só os erros do próprio PDF abaixo.

**Formato do 5.2.1:** as linhas impressas ficam como o PDF ("Lawful Evil", "Swim 40 ft.", "Cold, Lightning"). Dados novos: `initiative` (o bônus: Destreza mais o bônus de proficiência uma ou duas vezes, como o 5etools marca), `xpInLair`, `legendaryActionsInLair`, `gear` (chave do item e quantidade), `typeChoices` (Corcel de Outro Mundo) e `speed.choice` (Enxame de Insetos). As ações bônus têm o seu campo, e a conjuração vai entre as ações, as ações bônus, as reações ou as ações lendárias, onde o PDF a imprime (`displayAs`). O parágrafo lendário é o do 5.2.1 ("Legendary Action Uses: 3 (4 in Lair)…"), com o nome curto que o PDF usa ("the mummy" no Mummy Lord, "the sphinx" nas esfinges).

**Diferenças de mecânica** (vale o PDF, cada troca com a página):

- **Dano:** Golpe da Árvore Desperta 14 (3d6 + 4), Bico do Bico-de-Machado 6 (1d8 + 2); o Objeto Animado diz "(Medium or smaller)" no primeiro dano.
- **Salvaguarda e tipo:** Destreza +2 do Enxame de Ratos; etiqueta "(Druid)" do Druida.
- **Alinhamento:** o Djinni é "Neutral" (o 5etools tem Caótico e Bom).
- **Magia com nome de livro pago:** "Melf's Acid Arrow" vira "Acid Arrow", e a lista do Dragão Negro segue a ordem do PDF.
- **Criaturas invocadas:** o dano e a cura que dependem do nível da magia guardam a rolagem do 5etools e, como texto mostrado, as palavras do PDF ("1d8 plus the spell's level").

**Correções de redação** (sem mudar mecânica): Basilisco ("in the Cone"), Morcego (sem "to hit"), Diabrete ("game statistics"), Íncubo e Súcubo ("it is wearing", "shape-shifts into"), Coruja e Rato ("an Opportunity Attack"), Investida do Dragão Negro Adulto ("moves"), Cão Intermitente ("Blink Dog; understands").

**Erros do próprio PDF, que o arquivo não copia** (o dado segue a regra do SRD, e a linha não fica no texto):

- Arquimago: "Initiative +7 (17)" e "XP 8,000". Pela regra do próprio SRD, Destreza +2 com o bônus de proficiência +4 dá +6, e o ND 12 vale 8.400 XP na tabela do SRD (p. 258). Ficam +6 e 8.400.
- Gosma Cinzenta "Initiative −2 (13)" e Perseguidor Invisível "+7 (22)": o bônus está certo, o valor entre parênteses não (seria 8 e 17). O arquivo guarda só o bônus.
- Pontuação: "Truesight 60 ft., Passive Perception" (Avatar da Morte), "Darkvision 60 ft., Passive Perception" (Mosca Gigante), "CR 3 (700 XP; …)" (Filhote de Dragão Dourado), "Neutral evil" (Avatar da Morte).

**Equipamento:** os 39 itens do Gear existem no `items.json` do 5.2, menos o Símbolo Sagrado, que o SRD descreve como um grupo (Amuleto, Emblema ou Relicário, p. 97): ele fica na linha impressa, sem chave de item. Nenhum item entrou só para a referência fechar.

**Covil e efeitos regionais (decisão 3, tarefa 4):** nenhum dos dois PDFs imprime ações de covil nem efeitos regionais. O SRD 5.2.1 imprime só o que muda no covil dentro do bloco (XP, usos de ação lendária e de Resistência Lendária), e isso está no arquivo; o grupo lendário do 5etools (`legendaryGroup`) fica fora.

**Itens mágicos (decisão 28):** com o Avatar da Morte e a Mosca Gigante no arquivo, o Baralho das Muitas Coisas e a Estatueta de Mosca de Ébano voltam a ter o "(see the accompanying stat block)" do PDF (pp. 232 e 222).

**Para o PR das tags (decisão 7):** além de `{@hit}`, `{@h}` e `{@atk}`, as tags de rolagem guardam o texto mostrado na segunda parte (`{@damage 1d8 + summonSpellLevel|1d8 plus the spell's level}`, `{@dice …|…}`), e `{@actSaveFailBy 5}` é "Failure by 5 or More:"; hoje `shared/content/tags.ts` mostra a primeira parte.
