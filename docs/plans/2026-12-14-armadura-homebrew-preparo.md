# Armadura homebrew: o que falta antes

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-14
**Estado:** A1 a A4 e as fórmulas de classe feitos em 16/12 ([A1 e A2](#entregue-a1-e-a2-1612), [A3, A4 e fórmulas](#entregue-a3-a4-e-as-fórmulas-de-classe-1612)); A5 em 17/12 ([armadura e escudo homebrew](#entregue-a5-armadura-e-escudo-homebrew-1712)); AC-M em 17/12 ([armadura e escudo mágicos do SRD](#entregue-ac-m-armadura-e-escudo-mágicos-do-srd-1712)). **FICHA-12 aprovada pela dona em 14/12** (abaixo): a CA passa a ser calculada, num PR próprio, com valor manual explícito. Feito no código de 14/12 (`feat/homebrew-magias`); decisões do Claude a conferir.
**Liga:** [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (decisão 4: sem armadura no recorte), [mapa de classes](../class-sheet-map.md#decisões) (FICHA-12: CA, preencher ou só dica?).

## Resposta curta

Armadura homebrew correta ainda não dá: em 14/12 nada no código calculava a CA a partir dos itens, e os dados do SRD nem dizem se uma armadura é leve, média ou pesada. A FICHA-12 foi decidida (calcular, com manual explícito), e a peça que falta é a mesma de antes: um cálculo da CA pelos itens equipados.

## Como era em 14/12

- **A CA é um número que a pessoa digita** (`ac` em `shared/systems/dnd5e/types.ts`, 10 por padrão), editado em `CombatStatsSection.tsx`. Nenhum código calcula CA; Defesa sem Armadura e Armadura Arcana existem só no texto do mapa de classes.
- **Equipar armadura não muda número nenhum.** `equipped` só gera as ações das armas e entra nas rolagens.
- **Dados do SRD** (`item.schema.ts`): categoria `armor` ou `shield`; `ac`, `strength` e `stealthDisadvantage` opcionais. **Sem leve/média/pesada e sem limite de Destreza** nas duas edições. `ac` é a CA base na armadura e o bônus no escudo (`shield` tem `ac: 2`). A armadura mágica +1/+2/+3 tem só raridade e `appliesTo`: o +N está só no nome. No 5.2 várias armaduras mágicas (Placas Anãs, Cota Élfica…) não têm `ac` própria.
- **Proficiência em armadura** é guardada por tipo (`ARMOR_IDS = light, medium, heavy, shield`, em `proficiencies.ts`); sem o tipo no item, o app não confere a proficiência como faz com armas (`isProficientWith`).
- **O homebrew** só aceita `weapon` e `gear`; `toHomebrewItemDto` fixa `ac: null`.

## O primeiro passo, que não depende da dona

Um cálculo puro e uma tabela, que **não escrevem nem mostram nada** (o mesmo padrão de `weapon-bases.ts`):

1. `shared/systems/dnd5e/armor-bases.ts`: a tabela `ARMORS` (`id → { type, base? }`) de toda armadura do SRD e das variantes mágicas, e o limite de Destreza por tipo (leve sem limite, média 2, pesada 0; igual em 2014 e 2024, a conferir no PDF de cada SRD no marco A1). Um teste falha se uma armadura com `ac` (ou variante) de qualquer edição ficar fora.
2. `ItemDto.armorType`, preenchido pela tabela no catálogo (o par do `weaponCategory`).
3. `shared/systems/dnd5e/armor-class.ts`: `suggestArmorClass({ equipped, attributes, edition })` → valor e partes (base, Destreza limitada, escudo), resolvendo variantes pela base; `null` quando não dá para decidir (duas armaduras equipadas, item desconhecido). Testes de unidade e de propriedade.

Ele não muda valor salvo, tela nem schema: é a base da A4.

## Marcos, do menor ao maior

| Marco | O quê                                                                               | Depende de    | Muda a tela? |
| ----- | ----------------------------------------------------------------------------------- | ------------- | ------------ |
| A1 ✓  | Tabela `ARMORS` e `armorType` no item do SRD                                        | nada          | não          |
| A2 ✓  | `suggestArmorClass` puro (base, Destreza limitada, escudo, variantes)               | A1            | não          |
| A3 ✓  | Proficiência em armadura conferida pelo tipo (aviso, como a arma sem proficiência)  | A1            | aviso só     |
| A4 ✓  | A CA calculada na ficha, com valor manual explícito e volta ao calculado (FICHA-12) | A2            | sim          |
| A5    | Armadura e escudo homebrew (categoria, bloco `armor`, formulário)                   | A2, A4        | sim          |
| A6    | Fórmulas de classe (✓), +N mágico; Armadura Arcana fica manual (decisão da dona)    | A4 e decisões | sim          |

## Testes que cada marco pede

- **A1:** toda armadura com `ac` (ou variante pela `appliesTo`) das duas edições está na tabela; tipo e limite conferidos no PDF (Couro 11 leve, Peitoral 14 média, Placas 18 pesada; o escudo +2).
- **A2:** unidade e propriedade: leve soma toda a Destreza; média no máximo +2; pesada nada; escudo +2 por cima; Destreza negativa reduz também na leve; duas armaduras ou item desconhecido dão `null`; 2014 e 2024 dão o mesmo para as mesmas peças; variante mágica do 5.2 sem `ac` usa a base. _(Entregue diferente: veja [A1 e A2](#entregue-a1-e-a2-1612).)_
- **A3:** armadura sem proficiência avisa nas duas edições; escudo sem proficiência também.
- **A4:** toda ficha existente fica com o número digitado como valor manual (a CA de ninguém muda no deploy); sem manual, a CA é a calculada; voltar ao calculado apaga só o manual; a tela diz qual dos dois vale.
- **A5:** o schema recusa CA fora de faixa e tipo inventado; o item homebrew equipado entra no `suggestArmorClass` como o do SRD; a armadura homebrew estragada (`homebrew.invalid`) fica de fora do cálculo e diz por quê, como a arma e a magia.
- **Regressão:** a CA digitada de toda ficha existente não muda sozinha em nenhum marco antes da A4.

## FICHA-12: o que a dona decidiu (14/12)

1. **A CA é calculada sozinha**, num PR próprio, a partir do que está equipado: armadura, escudo, limite de Destreza por tipo, diferenças entre 2014 e 2024 e as mecânicas que a ficha já tem.
2. **Um valor manual explícito vence o calculado**, e a tela mostra qual dos dois está valendo, com um jeito de voltar ao calculado (o mesmo padrão da FICHA-11 para o ataque e a CD de magia).
3. **Proficiência segue a regra da edição, e não muda a CA por conta própria.** A conferir no PDF de cada SRD antes do marco A3: em 2014, armadura sem proficiência dá desvantagem e impede conjurar, sem mudar a CA; em 2024 vale o mesmo para a armadura, mas o escudo sem treino não soma o bônus. Só o que o livro diz entra no cálculo.
4. **A armadura homebrew usa o mesmo cálculo** (marco A5), sem caminho próprio.

O que muda nos marcos: a A4 deixa de esperar decisão (é "calculado, com manual explícito"); a A3 passa a ter efeito na CA só no caso do escudo de 2024, se o PDF confirmar.

**Migração da CA existente:** toda ficha tem hoje um número digitado. Ao ligar o cálculo, esse número vira o valor manual (nada muda sozinho para ninguém); quem quiser o calculado escolhe voltar a ele. Um teste confere que nenhuma ficha existente muda de CA no deploy.

**Respondido pela dona em 16/12** ([decisões](2026-12-16-decisoes-da-dona.md)): as fórmulas de classe são as que o SRD da edição confirma, uma base por vez (AC-F); a Armadura Arcana e parecidas ficam no valor manual (AC-E); a armadura base e o bônus mágico viram dados (AC-M).

**Estava em aberto para a A4** (respondido em [A3, A4 e fórmulas](#entregue-a3-a4-e-as-fórmulas-de-classe-1612), menos o +N): que fórmulas de classe entram (Defesa sem Armadura do bárbaro e do monge, Resiliência Dracônica, o estilo de luta Defesa); como fica a Armadura Arcana sem "magia ativa"; onde o +N mágico de armaduras e escudos entra nos dados (hoje só no nome).

## Depois: a armadura homebrew

Uma mudança em `homebrew-item.ts` e `dnd5e-homebrew-items.ts`, com testes: `category: 'armor' | 'shield'` e um bloco `armor: { type, ac, strength?, stealthDisadvantage? }` (escudo: só o bônus), passado pelo DTO. Cada valor alimenta o `suggestArmorClass` e a conferência de proficiência; nenhum é enfeite.

## Decisão do Claude

Não comecei o primeiro passo nesta noite: a prioridade era fechar a verificação dos PRs do homebrew e a #400, e o passo não entrega nada à pessoa sozinho. Ele é pequeno (uma tabela, um cálculo, testes) e pode entrar num PR próprio a qualquer momento.

## Entregue: A1 e A2 (16/12)

`armor-bases.ts`, `ItemDto.armorType` e `armor-class.ts`. Nada na tela nem no banco mudou, e a CA da ficha continua a digitada.

- **Conferido nos PDFs:** a tabela de armaduras é a mesma no SRD 5.1 (p. 63-64) e no 5.2.1 (p. 92). Em 2024 o escudo só soma para quem tem treino; em 2014 a falta de proficiência não muda a CA. Por isso `suggestArmorClass` recebe `shieldTraining`.
- **No lugar de `null`, o motivo.** Sem resposta, o resultado diz por quê (`several-armors`, `several-shields`, `unknown-armor`) e quais itens, para a A4 poder explicar.
- **Variante sem `ac` não usa uma base adivinhada.** As Placas Anãs de 2024 podem ser meia armadura ou placas, e a Armadura +1 pode ser qualquer uma: o item não diz qual, então a CA fica desconhecida. Perguntar a armadura base à pessoa fica para a A4 ou a A6.
- **O que existe e não é somado sai com nome** (`notCounted`): o bônus mágico da armadura e do escudo (a maioria pede sintonização, que a ficha não guarda), a Defesa sem Armadura, a Resiliência Dracônica, o Cajado do Poder e o escudo sem treino em 2024. Ainda não aparecem (A6): o que a ficha não equipa (Anel de Proteção), o estilo de luta Defesa e a arma Defensora, que divide o bônus a cada turno.
- **Para quem for fazer a A4:** um item equipado que saiu do catálogo não chega ao cálculo, então a tela precisa avisar.

## Entregue: A3, A4 e as fórmulas de classe (16/12)

A CA da ficha é calculada ou digitada, e a ficha diz qual das duas vale. Sem migração.

**English summary.** A sheet's AC is either calculated (`system_data.acAutomatic: true`) or typed (`ac`). Every sheet from before this change has no mark, so it stays manual with its number. The calculated number is never stored: `sheetArmorClass` (`shared/systems/dnd5e/sheet-armor-class.ts`) is the one function that answers, on the screen and on the server. Class formulas (Unarmored Defense, Draconic Resilience) are in; untrained armor warns. What can't be calculated says why and shows as unknown, never as an old number.

### A regra que não pode quebrar

1. `ac` é só o último número **digitado**. O cálculo nunca escreve nele.
2. `acAutomatic: true` é a única marca do automático. Sem ela, ou com qualquer outro valor, vale `ac`.
3. O número calculado **não é guardado em lugar nenhum**, então não há cópia para ficar velha. Quem mostra a CA calcula na hora, com `sheetArmorClass`: o Status, a barra do alto, a Batalha, a prévia da aparência, a ficha que o mestre abre, e a linha do combate do mestre e a do jogador (no servidor, em `src/backend/contexts/combat/dnd5e/sheet-armor-classes.ts`).

### Quem fica como

| Ficha                                                                                                | CA                                                                                                 |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| De antes (a CA 10 que ninguém mudou também)                                                          | manual, o mesmo número                                                                             |
| Nova, personagem ou NPC                                                                              | automática; digitar deixa manual                                                                   |
| Salva por um app antigo, que só manda `ac`                                                           | manual                                                                                             |
| Duplicada                                                                                            | como a original                                                                                    |
| Da demonstração                                                                                      | manual                                                                                             |
| Automática, e o servidor volta para antes da primeira entrega (a de [expandir](#ordem-das-entregas)) | manual, com o último número digitado (10 numa ficha nova); é preciso escolher o automático de novo |

### As regras, conferidas nos PDFs

| Regra                                                                                    | SRD 5.1                                                        | SRD 5.2.1                       |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| Só uma base de CA por vez; a pessoa escolhe                                              | cada característica diz a que a CA é igual; multiclasse, p. 57 | p. 7, p. 25 e glossário, p. 177 |
| Bárbaro: 10 + DES + CON, com escudo                                                      | p. 8                                                           | p. 29                           |
| Monge: 10 + DES + SAB, sem armadura e sem escudo                                         | p. 26                                                          | p. 50                           |
| Feiticeiro dracônico: 13 + DES (nível 1) / 10 + DES + CAR (nível 3)                      | p. 45                                                          | p. 69                           |
| Uma armadura e um escudo por vez                                                         | p. 62-64                                                       | p. 92                           |
| Sem proficiência ou treino na armadura: desvantagem em FOR e DES, sem conjurar, CA igual | p. 62 (escudo também)                                          | p. 92 e glossário, p. 177       |
| Escudo sem treino não soma                                                               | não existe                                                     | p. 92                           |
| Cota Élfica conta como treinada                                                          | p. 220                                                         | p. 220                          |
| Criatura ou monstro é treinado com a própria armadura                                    | p. 257 ("Assume that a creature is proficient with its armor") | p. 92                           |

### Decisões

- **Entre as bases possíveis vale a maior.** No empate, a da classe. A que perdeu aparece em "Não entra na conta", com o total que daria; a do monge com escudo também, com o motivo.
- **Sem edição a ficha não segue a classe** (a mesma regra das salvaguardas e proficiências), então a fórmula não entra. A tela diz que é por isso.
- **Duas classes no mesmo campo:** nenhuma fórmula entra, porque a ficha não sabe o nível de cada uma, e o treino com armadura não é conferido, porque a ficha não sabe qual classe dá qual: nenhum escudo deixa de somar e nada avisa "sem treino" (a ordem das classes no texto não muda a CA). A tela diz as duas coisas.
- **Treino** é o do cartão Proficiências, com o que a pessoa ligou ou desligou. Classe que não é do SRD não dá treino: o aviso diz onde marcar. NPC é treinado com o que veste, nas duas edições (5.1 p. 257, 5.2.1 p. 92).
- **Subclasse escrita que os livros não têm** ("Magia Selvagem", ou o nome de 2014 numa ficha de 2024): a fórmula que ela poderia deixar de fora é dita, com o nome escrito, e o cartão pede atenção. O mesmo vale para a ficha sem edição e para as duas classes, quando a fórmula fica de fora.
- **Item homebrew estragado equipado** (salvo pela metade, como equipamento sem CA): a CA automática fica desconhecida, com o nome do item, e nunca vira 10 + DES. Na mochila sem equipar, não muda nada.
- **Equipar enquanto a ficha salva:** o toque em `updated_at` vale só para fichas automáticas, e o salvamento já tenta de novo quando a linha muda no meio. Um teste de integração salva a CA digitada e equipa ao mesmo tempo: as duas coisas ficam, e a CA digitada vale.
- **Dado salvo que não se lê** (proficiências de outro formato): a CA automática fica desconhecida, com o motivo; a manual não muda.
- **Sem resposta, o motivo e os itens:** duas armaduras ou escudos, armadura sem base conhecida, item equipado que saiu do catálogo (pode ser uma armadura), atributo que não é número, inventário ou classe que não carregou (a classe só quando mudaria o número). A CA fica vazia na ficha e "—" no combate.
- **Equipar avisa o combate.** O banco só avisa quando a linha da ficha muda, então equipar, desequipar ou remover toca `updated_at` das fichas automáticas. Não muda a revisão da ficha.
- **O nome da subclasse vale em qualquer idioma do conteúdo.** Antes só o do leitor e o inglês: a mesma ficha daria duas CAs, uma para a jogadora em português e outra para o mestre em inglês ou para o servidor. Vale também para as caixinhas da subclasse e para as rolagens.
- **CA digitada 0 é "sem CA digitada"** e vale 10, na ficha e no combate (`storedArmorClass`). A ficha já abria assim; o combate mostrava 0. Nenhuma ficha muda o que mostra ao abrir.
- **O jogador só calcula as próprias fichas.** O combate dele lê só as linhas que são dele (`isMine`); a CA de outra ficha automática não é calculada nem vai para ele. O mestre calcula todas as que vê.
- **O mestre lê o homebrew equipado pelo jogador** pela ficha (`character_homebrew_entries`, RLS), e vê a mesma CA que o dono. Item equipado que ninguém mais consegue ler deixa a CA sem número para os dois, nunca o número sem ele.
- **Só o dono mexe no inventário da ficha** (casos de uso e RLS). O baú da mesa é da mesa e não se equipa; o que sai dele para a ficha passa pelo dono, que avisa o combate. Não há outro caminho que mude o que a ficha veste sem aviso.
- **Armadura Arcana e outros efeitos são manuais.** Conhecer ou preparar a magia não muda nada; a tela diz.

### Fora, e por quê

- **Estilo de luta Defesa:** a ficha não guarda o estilo escolhido.
- **+N mágico:** aparece pelo nome em "Não entra na conta". É o próximo trabalho.
- **Nome da subclasse de 2024 em português:** "Feitiçaria Dracônica" entrou em `content/dnd5e/srd-5.2/i18n/pt/classes.json` (o arquivo segue para o Weblate pela `main`, como diz [traducoes-comunitarias.md](2026-10-15-traducoes-comunitarias.md)). As outras subclasses de 2024 sem nome em português seguem como estão.

### Ordem das entregas

1. **Expandir** (primeiro commit do ramo, um PR próprio, um deploy antes): o servidor passa a guardar e aceitar `acAutomatic` (schema, entidade, mapeador, caso de uso), sem tela e sem mudar ficha nenhuma. Ele vira o ponto de volta: se a entrega seguinte precisar ser desfeita, este servidor não apaga a marca ao salvar, e a ficha automática continua automática.
2. **O resto** (fórmulas, CA na ficha e no combate, telas), depois que o primeiro estiver no ar.

**O `ac` de uma ficha automática que nunca teve número digitado** continua 10. Guardar ali a CA calculada daria a quem voltasse para antes da etapa 1 um número que parece atual e não é; com a etapa 1 no ar, voltar não chega a esse ponto. Decidido pelo Claude, a conferir.

### Para a A5

`sheetArmorClass` recebe `{ ref, equipped, item }`: basta o item homebrew chegar com `category`, `ac` e `armorType`. O estragado (`homebrew.invalid`) precisa virar um motivo próprio. Editar uma armadura homebrew não toca a ficha, então o combate aberto só muda na próxima leitura; se isso incomodar, avise também ao salvar o item.

## Entregue: A5, armadura e escudo homebrew (17/12)

**English summary.** Homebrew items gain the categories `armor` and `shield`, each with its own strict part (`armor: { type, ac, magicBonus?, strength?, stealthDisadvantage? }`, `shield: { bonus, magicBonus? }`). The DTO fills the same fields an SRD armor has (`ac`, `armorType`, `strength`, `stealthDisadvantage`) plus `acBonus`, so the sheet's AC goes through the same `sheetArmorClass` path; a property test checks that a homebrew twin of every SRD armor and shield gives the same AC in every class, edition, level, training and score combination. A damaged armor or shield makes the AC unknown with its own reason. A tab from before this change can't turn an armor into gear (400). No migration.

### O que entrou

- **Schema por categoria** (`shared/systems/dnd5e/homebrew/homebrew-item.ts`): cada categoria tem a sua parte e nenhuma outra. Armadura: categoria leve, média ou pesada, CA base de 1 a 30, bônus mágico de 1 a 10, Força mínima de 1 a 30 e desvantagem em Furtividade. Escudo: bônus de 1 a 10 e o mágico. Sem limite de Destreza próprio: ele sai da categoria, como no livro (leve toda, média até +2, pesada nada; SRD 5.1 p. 63, SRD 5.2.1 p. 92). Escudo não tem Força nem Furtividade, como nenhum escudo do SRD.
- **Cada campo faz alguma coisa ou é lembrete.** CA, categoria e bônus entram na conta; a categoria também decide o treino (o aviso de armadura sem treino vale igual ao do SRD). Força e Furtividade aparecem nos detalhes do item, como os do SRD; o texto do formulário diz o que a Força faz ("o deslocamento cai 10 pés", 5.1 p. 63, 5.2.1 p. 92). A descrição nunca é lida pelo app.
- **O mesmo caminho do SRD.** `toHomebrewItemDto` preenche `ac`, `armorType`, `strength`, `stealthDisadvantage` e `acBonus`; `suggestArmorClass` soma o bônus como parte própria ("Bônus mágico"), depois da armadura e depois do escudo. O escudo de 2024 sem treino não soma, e o bônus dele também não.
- **Estragada:** a armadura ou o escudo com dado que não passa no schema continua armadura (a parte diz o que é quando a categoria não dá para ler), mas a CA fica desconhecida com o motivo `damaged-item` e o nome do item. Somar sem ela daria um número que o personagem não tem. Arma estragada não muda a CA. No formulário, o que não dá para ler fica vazio e é pedido, nunca um padrão inventado.
- **O formulário** de item mostra só os campos da categoria escolhida. Editando uma armadura ou um escudo, só dá para trocar entre os dois.
- **Aba antiga:** a aba aberta antes desta mudança mostra a armadura como "Outro item" (o ícone e a etiqueta de item comum) e abre o formulário de item comum. Salvar dali mandaria a armadura sem os números, então o servidor recusa trocar uma armadura ou escudo por outra categoria (`homebrew_error_armor_category`, 400) e nada se perde. A versão velha é recusada antes, como desatualizada (409). Nenhuma tela quebra.
- **Combate aberto:** editar uma armadura homebrew avisa os combates em que um personagem da pessoa a veste equipada (o mesmo toque em `updated_at` de equipar, `announceItemChange`), e a próxima leitura já tem o número novo.
- **CA que não dá para calcular na tela:** se o cálculo quebrar com dado salvo inesperado, a ficha mostra a CA automática como desconhecida (`unreadable-data`), e a manual continua o número digitado (pedido do coordenador em 17/12).

### Decisões do Claude

- **Sem limite de Destreza explícito.** O livro não tem armadura com outro limite; um campo a mais seria um jeito de contradizer a categoria. Se a dona quiser, entra depois sem mudar o que está salvo.
- **O bônus mágico homebrew vale enquanto equipado.** A ficha não guarda sintonização; quem cria a armadura decide se põe o bônus. O texto do campo diz "sempre somado enquanto está equipado".
- **Faixas:** CA de 1 a 30 e bônus de 1 a 10. Largas o bastante para qualquer mesa e ainda uma CA; fora delas é erro de digitação.
- **Armadura ou escudo não vira arma nem item comum** depois de salvo. É o que protege a aba antiga; quem quiser outro tipo cria outro item.

## Entregue: AC-M, armadura e escudo mágicos do SRD (17/12)

**English summary.** The SRD's magic armor and shields now count in the calculated AC. The bonus comes from structured data (`MAGIC_ARMOR_BONUS`, checked against each item's text in both books by a test), and the item's own `attunement` decides whether it is added: a bonus that needs attunement is named, never added, because the sheet doesn't keep attunement. A generic magic armor ("+1 Armor", Mithral, Adamantine, the resistance armors, the 2024 Dwarven Plate, Elven Chain and Demon Armor) is made of an armor the person chooses, among the ones the item's `appliesTo` accepts, never guessed from a name. The choice is the inventory entry's own column, `inventory_items.base_item_ref` (the base's full key; `item_ref` stays the plain catalog key), added by `20261217120000_inventory_item_base.sql` in a PR of its own that ships first. Stacks are unique on `(container_id, item_ref, base_item_ref)`, so the choice moves, merges, undoes, duplicates and goes to the party chest with the entry, and every read composes each entry by its own item and base. Dropping the old `UNIQUE(container_id, item_ref)` is a deliberate exception to RULES_REFERENCE §9, for the owner to accept at merge.

### O que entrou

- **O bônus é dado, não texto.** `armorBonusOf` dá `{ value, attunement? }` pelo id e pela `attunement` do item. Somado só quando vestir ou empunhar basta: +N Armor (5.1 p. 208, 5.2.1 p. 210), +N Shield (5.1 p. 242, 5.2.1 p. 243), Dwarven Plate (5.1 p. 220, 5.2.1 p. 219), Elven Chain (5.1 p. 220, 5.2.1 p. 220), Glamoured Studded Leather (5.1 p. 224, 5.2.1 p. 223). Com sintonização, a CA da armadura conta e o bônus fica fora com o motivo (`magic-attunement`): Demon Armor (5.1 p. 218, 5.2.1 p. 218), Dragon Scale Mail (p. 219 nos dois), Shield of the Cavalier (5.2.1 p. 243), Staff of Power (5.1 p. 243, 5.2.1 p. 245). Continuam fora, como antes: Arrow-Catching Shield (só contra ataques à distância), Defender (dividido a cada turno), anéis e mantos.
- **A armadura de que é feita.** A entrada guarda a chave da base em `base_item_ref` (`dnd5e:srd-5.1:item:chain-mail`); `item_ref` fica a chave do item, sem sufixo (o banco recusa `@`). A leitura compõe cada entrada pelo seu item e a sua base (`madeOf`, `itemsOfEntries`, em `src/backend/contexts/items/dnd5e/armor-base.ts`), na mochila, no baú da mesa, na CA do combate e na CA da tela (que liga cada entrada pelo id): "+1 Armor (Chain Mail)", a CA, o tipo, a Força e a Furtividade da cota, o bônus do item. Mithral tira a Força e a desvantagem (5.1 p. 231, 5.2.1 p. 231). As opções (`armorBase.options`, as chaves completas) são as armaduras comuns do mesmo livro que o `appliesTo` aceita (`only`, `except`). Uma base que o item não aceita é recusada ao gravar (`ITEM_BASE_NOT_ALLOWED`, nos dois casos de adicionar, baú da mesa incluído, e ao escolher) e, se chegar ao banco por outro caminho, ignorada ao ler: o item volta a pedir a escolha.
- **Sem a escolha, a CA não tem número** (`choose-base`), nunca um palpite. A escolha está no diálogo da CA, onde ele diz que falta, e nos detalhes do item na mochila; não aparece numa ficha só de leitura.
- **Escolher** é `PATCH /api/characters/:id/inventory/items/:itemId` com `{ armorBase: <chave da base>, key }`, uma chamada só à função do banco `set_inventory_item_base`: a única muda no lugar (mesmo id, equipada como estava, nunca bate no limite de 500); de uma pilha, uma sai para a pilha daquela base (nova, ou junta numa que já existe), e as outras ficam, não mais equipadas. O pedido repetido com a mesma chave devolve a mesma entrada, mesmo quando ela se juntou a outra (`write_operations.result_id`).
- **Duas +1 de armaduras diferentes** são duas entradas; duas iguais se juntam.
- **Ao mover** para outro personagem ou para o baú da mesa, a escolha vai junto, porque está na entrada (as funções do banco de mover, juntar e duplicar copiam `base_item_ref`); o baú mostra "+1 Armor (Chain Mail)". Duplicar a ficha e desfazer uma remoção também levam a escolha.
- **A CA nunca quebra a ficha:** se o cálculo jogar um erro com dado inesperado, a CA automática fica desconhecida (`unreadable-data`).

### Decisões do Claude

- **A escolha numa coluna da entrada (desenho B), não na ref.** A primeira versão punha a base na ref (`…:1-armor@chain-mail`); a revisão pediu a coluna, para `item_ref` continuar a chave do catálogo (o que lista as chaves salvas, as ações geradas e as consultas por item não precisam saber de sufixo). `base_item_ref` é uma coluna de identidade que muda: só `set_inventory_item_base` a altera (um gatilho recusa qualquer outro UPDATE dela, inclusive pela Data API, e um CHECK confere o formato). Mudá-la toma `FOR UPDATE` na linha, que conflita com o `FOR KEY SHARE` do atalho do gatilho de limite: uma soma concorrente espera, e o limite de 500 continua certo (teste de corrida no PR da migration).
- **Exceção à §9 do RULES_REFERENCE (dona aceita no merge).** A migration apaga a `UNIQUE(container_id, item_ref)` depois de criar, na mesma transação, o índice único novo `(container_id, item_ref, base_item_ref) NULLS NOT DISTINCT`. Um servidor antigo que use `ON CONFLICT (container_id, item_ref)` falharia; por isso as funções do banco foram trocadas na mesma migration com as mesmas assinaturas (o app antigo continua funcionando), e um teste confere que toda função que fala de `item_ref` em `inventory_items` também fala de `base_item_ref` (lista explícita de exceções). `move_inventory_item` não tem chamador no app, só a Data API, e foi trocada também.
- **Ordem do deploy.** O PR da migration (`feat/armadura-base-coluna`) entra primeiro e só depois de um `deploy-migrations` verde entra este. **Volta atrás (rollback):** um servidor de antes ignora `base_item_ref`: mostra a entrada como "+1 Armor", pedindo a escolha (sem número, nunca um número errado), e não perde nada; nada é gravado ao ler.
- **As ações e as rolagens só leem pilhas sem base.** As ações geradas se chamam `gen:<chave do item>:<forma>` (`GENERATED_ACTION_ID`, `ITEM_KEY`), sem a base. Hoje só armaduras têm base, e elas não geram ações; **antes de existir arma +1 com base escolhida**, o id da ação gerada e a `ITEM_KEY` das ações precisam levar a base, senão duas armas de bases diferentes viram uma ação só.
- **`MAGIC_ARMOR_BONUS` fica no código**, não no `items.json`: o teste "o bônus da armadura mágica é o que o texto dela diz" confere cada valor com o texto do item nas duas edições, e a tabela de CA (`src/backend/contexts/items/dnd5e/armor-base.unit.test.ts`) confere a soma de cada item com a página.
- **Escudo sem número não é +2.** O catálogo dá ao escudo mágico genérico ("+1 Shield") o número do Escudo do mesmo livro (2; 5.1 p. 242, 5.2.1 p. 243); um escudo que chegue sem número (homebrew ou dado que não diz) deixa a CA desconhecida (`unknown-armor`), nunca soma um +2 suposto.
- **Sintonização não é guardada.** O padrão honesto é não somar e dizer por quê; quem estiver sintonizado define a CA à mão.
- **Barding** (5.1 p. 71, 5.2.1 p. 100) também aceita escolher a armadura, como os dados dizem (`appliesTo` armor); o peso fica sem número, porque o livro dá o dobro da armadura e a ficha não calcula isso (por isso a Barda não herda o peso da base: `weight` só vem da base num item mágico, e a Barda não é).

### Fora, e por quê

- O peso de uma armadura mágica genérica é o da base; o da Mithral, que o livro não dá, fica vazio.
- **Aba aberta de antes** (servidor novo): lê a entrada "+1 Armor (Chain Mail)" com a CA da cota, mas calcula com o código dela, que não soma o bônus (mostra 16 onde agora é 17, ou a Dwarven Plate de 2014 com o +2 citado como fora da soma) e não tem onde escolher a armadura. O combate usa o cálculo do servidor. Nada é gravado errado: a escolha só passa pela rota nova, e recarregar corrige.
