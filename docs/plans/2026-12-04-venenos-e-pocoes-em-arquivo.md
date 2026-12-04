# Venenos, navios, Poção de Cura e Pergaminho de Magia em arquivo (#281 e #280, primeiro passo)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** parte 1 entregue (#353). Só os dados; a ficha e a Mochila ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` os itens do SRD que o importador deixava de fora por virem do livro do mestre (DMG de 2014, XDMG de 2024):

- **#281, inteira:** os 14 venenos nas duas edições e os 6 navios de 2014.
- **#280, primeiro passo:** a família da Poção de Cura (4) e a do Pergaminho de Magia (10), nas duas edições. Os outros itens mágicos do SRD (cerca de 300 por edição) continuam de fora.

**Por quê:** o filtro do importador pedia `source === PHB|XPHB`, a flag do SRD igual a `true` e raridade "none". Com isso o catálogo não tinha nenhuma poção, e os venenos e navios do SRD 5.1 não existiam.

**Arquitetura:**

- `isCommonSrdItem` virou `isSrdItem` (`scripts/content/5etools-items.ts`): aceita o livro do jogador e o do mestre de cada edição, a flag como `true` ou como texto, todo item comum, e item mágico só se o nome estiver em `MAGIC_ITEMS` (lista fechada, as duas famílias).
- **Nome do SRD:** quando a flag é texto, o nome e o id saem dela (`Lolth's Sting` vira `Spider's Sting`, id `spider-s-sting`). `SRD_NAMES` cobre o caso em que a flag é `true` mas o SRD usa outro nome (as poções de 2024). Se o nome do 5etools sobrar no texto de um item renomeado, o importador para.
- **Texto do SRD:** `SRD_FIXES`, no molde do glossário (`5etools-rules.ts`), por nome do 5etools. Se o trecho a trocar sumir do 5etools, o importador para. `unseenListedItems` para o importador se um nome das três listas não aparecer mais.
- **Schema** (`item.schema.ts`), três campos opcionais: `rarity`, `attunement` e `poisonType`. Item mágico com campo que o importador não conhece (cargas, bônus…) para o importador, para nada sumir sem aviso quando a lista crescer.
- Nenhum tipo de conteúdo novo: o índice e o NOTICE gerados não mudaram.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `items.json` do 5etools fixado (v2.38.0), conferido nos PDFs oficiais: [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) e [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## O que entrou

| Edição         | Antes | Depois | Novos                                                      |
| -------------- | ----- | ------ | ---------------------------------------------------------- |
| SRD 5.1 (2014) | 251   | 285    | 34: 14 venenos, 6 navios, 4 poções de cura, 10 pergaminhos |
| SRD 5.2 (2024) | 216   | 244    | 28: 14 venenos, 4 poções de cura, 10 pergaminhos           |

- **Venenos (os mesmos 13 nas duas edições, mais um):** Assassin's Blood, Burnt Othur Fumes, Crawler Mucus, Essence of Ether, Malice, Midnight Tears, Oil of Taggit, Pale Tincture, Purple Worm Poison, Serpent Venom, Torpor, Truth Serum, Wyvern Poison. O 14º é **Drow Poison** no 5.1 e **Spider's Sting** no 5.2.
- **Navios (só 5.1):** Galley, Keelboat, Longship, Rowboat, Sailing Ship, Warship. No 5.2 eles já estavam no catálogo (vêm do XPHB).
- **Poções:** 5.1: Potion of Healing, Potion of Greater Healing, Potion of Superior Healing, Potion of Supreme Healing. 5.2: Potion of Healing, Potion of Healing (greater), Potion of Healing (superior), Potion of Healing (supreme).
- **Pergaminhos:** 5.1: Spell Scroll (Cantrip) e (1st Level) a (9th Level). 5.2: Spell Scroll (Cantrip) e (Level 1) a (Level 9).

`saved-content-keys.json` ganhou as 62 chaves. Nenhuma chave antiga mudou.

**Diferença para a lista da #281:** nenhuma nos itens. Um detalhe: no 5.1 a flag do Crawler Mucus é o texto `"Crawler Mucus (Contact)"` (o título do veneno no SRD 5.1, com o tipo). O importador tira o tipo do nome; a issue só citava o nome diferente no 5.2.

## Conferência nos PDFs (03/12)

Os dois PDFs foram baixados do D&D Beyond e o texto extraído com `pypdf` (o `pdftotext` não está na máquina). Um script comparou os arquivos gerados com o texto do PDF, ignorando maiúsculas, pontuação, quebras de linha e hifenização. Para cada item novo:

- **Venenos, 5.1 (p. 204):** nome, tipo e preço na tabela "Poisons", e o título "Nome (Tipo)" da descrição. 14 de 14. Todas as frases das descrições estão no PDF.
- **Venenos, 5.2.1 (p. 197 e 198):** nome, preço e tipo no título ("Crawler Mucus (200 GP)", "Contact Poison"). 14 de 14. Todas as frases estão no PDF; a única que o script não achou (Midnight Tears, "Any effect that ends the Poisoned condition neutralizes this poison.") é cortada pela quebra de página e foi lida a olho.
- **Navios, 5.1 (p. 72):** nome e preço na tabela "Waterborne Vehicles", os 6. O peso do Rowboat (100 lb.) e o texto do Keelboat e do Rowboat estão em "Rowed Vessels" (p. 71).
- **Poção de Cura, 5.1:** 50 gp e 1/2 lb. na tabela "Adventuring Gear" (p. 69). Raridade e dados das quatro na tabela "Potions of Healing" (p. 234).
- **Poção de Cura, 5.2.1:** 1/2 lb. e 50 GP na tabela "Adventuring Gear" (p. 95), texto da poção comum (p. 99), raridade e dados das quatro na tabela de "Potions of Healing" (p. 236).
- **Pergaminho de Magia, 5.1 (p. 242):** raridade, CD e bônus de ataque de cada nível na tabela "Spell Scroll". O SRD 5.1 não dá preço.
- **Pergaminho de Magia, 5.2.1:** 30 GP (Cantrip) e 50 GP (Level 1) na tabela "Adventuring Gear" (p. 95); raridade, CD e bônus de cada nível na tabela de "Spell Scroll" (p. 244).
- **"Lolth"** não aparece no PDF do 5.2.1, e "Lolth" e "Carrion" não aparecem nos textos gerados.

**O que não é frase literal do SRD** (conferido, e mantido de propósito; decisão 4):

- Poções maior, superior e suprema, nas duas edições: "You regain 4d4 + 4 hit points when you drink this potion." O SRD tem uma frase geral ("You regain hit points when you drink this potion. The number of hit points depends on the potion's rarity…") e a tabela. O 5etools junta as duas por poção. Os dados de cada uma foram conferidos na tabela. A poção comum tem texto literal nas duas edições (o do equipamento, p. 68 no 5.1 e p. 99 no 5.2.1). Uma exceção pequena: "The potion's red liquid glimmers when agitated." é a frase do SRD sem o começo "Whatever its potency,".
- Pergaminhos: a frase com a CD e o bônus de ataque do nível. No 5.1 é redação do 5etools ("A spell cast from this scroll has a save DC of 13 and an attack bonus of +5."). No 5.2 a frase é a do SRD para Cantrip e Level 1 (p. 99), com os números da tabela nos níveis 2 a 9. Os números foram conferidos na tabela.

**O que não foi conferido:** as traduções em português (não existe SRD oficial em pt). O peso de 1/2 lb. das poções maior, superior e suprema de 2024 não está no SRD (decisão 6).

### Onde o texto do 5etools não era o do SRD

| Item                       | 5etools                                                                       | SRD (o que ficou)                                                                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crawler Mucus (5.1)        | nome "Carrion Crawler Mucus"; "dead or incapacitated carrion crawler"         | "Crawler Mucus"; "dead or incapacitated crawler"                                                                                                                            |
| Crawler Mucus (5.2)        | nome e texto com "Carrion Crawler Mucus"                                      | "Crawler Mucus"                                                                                                                                                             |
| Spider's Sting (5.2)       | nome e texto com "Lolth's Sting"                                              | "Spider's Sting"                                                                                                                                                            |
| Rowboat (5.1)              | "lakes and rivers, If going" (erro de digitação)                              | "lakes and rivers. If going"                                                                                                                                                |
| Potion of Healing (5.1)    | "You regain 2d4 + 2 hit points when you drink this potion."                   | o texto do equipamento (p. 68): "A character who drinks the magical red fluid in this vial regains 2d4 + 2 hit points. Drinking or administering a potion takes an action." |
| Spell Scroll (5.1)         | "written as a mystical cipher"                                                | "written in a mystical cipher"                                                                                                                                              |
| Spell Scroll (5.1)         | "The DC is 11." (um número por nível)                                         | "The DC equals 10 + the spell's level."                                                                                                                                     |
| Spell Scroll (5.1)         | frase a mais: "Once the spell is cast, … the scroll itself crumbles to dust." | removida (o SRD só tem a primeira, "…and it crumbles to dust")                                                                                                              |
| Spell Scroll (5.1), copiar | "succeed on a DC 11 Intelligence (Arcana) check."                             | "succeed on an Intelligence (Arcana) check with a DC equal to 10 + the spell's level."                                                                                      |
| Spell Scroll (5.2)         | "you make a DC 11 ability check…"                                             | "you make an ability check… The DC equals 10 plus the spell's level."                                                                                                       |
| Spell Scroll (5.2), copiar | "When a level 1 spell is copied in this way, … DC 11 Intelligence (Arcana)."  | "When a spell is copied in this way, … check with a DC equal to 10 plus the spell's level."                                                                                 |
| Poções maiores (5.2)       | "Potion of Greater Healing"                                                   | "Potion of Healing (greater)", como na tabela do SRD 5.2.1 (decisão 1)                                                                                                      |

## Decisões

Do Claude (conferir):

1. **Nome das poções de 2024 pela tabela do SRD 5.2.1:** "Potion of Healing (greater)", "(superior)" e "(supreme)", com os ids `potion-of-healing-greater` etc. O 5etools chama de "Potion of Greater Healing" e marca a flag como `true`. No 5.1 o SRD escreve "Greater healing" na tabela "Potion of…", então lá o nome do 5etools vale (`potion-of-greater-healing`). **É a decisão que mais pede conferência:** a chave é salva na ficha e não muda depois. A alternativa é manter o nome do 5etools nas duas edições; o custo da escolha feita é um apelido quando as tags `{@item Potion of Greater Healing|XDMG}` virarem clicáveis.
2. **Um item por nível de pergaminho e por potência de poção,** como no 5etools, e não um item "Spell Scroll" com tabela. Cada um tem raridade, preço e números próprios, e a pessoa guarda na mochila o pergaminho de um nível. Os nomes "Spell Scroll (Cantrip)" e "Spell Scroll (Level 1)" são do SRD 5.2.1 (p. 95); os dos níveis 2 a 9 seguem o mesmo molde. No 5.1 os nomes "(1st Level)" são do 5etools: o SRD 5.1 só tem a linha "1st" na tabela.
3. **A fórmula volta a ser fórmula.** Onde o 5etools trocou "10 + nível da magia" por um número (teste para conjurar acima do nível, cópia para o grimório), o texto ficou com a frase do SRD.
4. **A linha da tabela fica no texto do item.** A frase com os dados da poção e a frase com a CD e o bônus do pergaminho não são literais do SRD, mas dizem só o que a linha da tabela diz. Sem elas o item não teria seus números, porque o schema não tem dado de cura nem CD.
5. **Categoria `gear` para poção e pergaminho** (tipos `P` e `SC` do 5etools). O SRD lista os dois na tabela de equipamento de aventura, e criar categoria nova pede texto e ícone na Mochila. Na importação completa dos itens mágicos a categoria pode mudar (a chave não muda).
6. **Peso de 1/2 lb. nas quatro poções de 2024,** como no 5etools. O SRD 5.2.1 só dá o peso da poção comum (tabela de equipamento). No 5.1 só a comum tem peso, também como no 5etools.
7. **Schema:**
   - `rarity`: lista fechada (`common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact`), opcional. Sem o campo, o item é comum (não mágico). "varies" e "unknown" do 5etools não entram: são de grupos e variantes, que ficam para a importação completa.
   - `attunement`: `true` ou ausente, no molde de `stealthDisadvantage`. Nenhum item deste PR usa. Quem pode sintonizar ("by a cleric") é texto e vai para o arquivo de textos na importação completa, sem renomear o campo; hoje o importador para se encontrar essa restrição.
   - `poisonType` (`contact`, `ingested`, `inhaled`, `injury`): não estava na issue. Entrou porque o tipo faz parte do veneno no SRD (coluna da tabela no 5.1, linha do título no 5.2) e o texto da descrição não o repete.
   - Cargas e variantes genéricas (+1, +2, +3) ficaram de fora, como pedido.
8. **O tipo sai do nome no 5.1:** a flag `"Crawler Mucus (Contact)"` vira o nome "Crawler Mucus", igual à tabela do SRD 5.1 e ao 5.2. O tipo fica em `poisonType`, como nos outros 13.
9. **Navios só com preço (e peso do Rowboat).** Velocidade, tripulação, CA e PV do 5etools vêm da tabela do DMG, que não está no SRD 5.1; a velocidade da tabela do SRD (p. 72) não tem campo no schema, como já acontece com os navios do 5.2.
10. **Nomes em português feitos à mão,** como no plano dos itens (`2026-11-02-itens-e-mochila.md`): o teste `items-pt.unit.test.ts` exige nome em pt para todo item. Os navios do 5.1 usam os nomes que o 5.2 já tinha. Os outros são tradução do Claude, a rever: Sangue de Assassino, Fumaça de Othur Queimado, Muco de Rastejador, Veneno Drow, Essência de Éter, Malícia, Lágrimas da Meia-Noite, Óleo de Taggit, Tintura Pálida, Veneno de Verme Púrpura, Veneno de Serpente, Ferrão de Aranha, Torpor, Soro da Verdade, Veneno de Wyvern, Poção de Cura (Maior, Superior, Suprema), Pergaminho de Magia (Truque, 1º Nível…). As descrições em pt ficam para o Weblate.
11. **Teste novo pelo carregador** (`dmg-items-content.unit.test.ts`): os 14 venenos com tipo, os navios, as raridades iguais às tabelas e nenhum outro item com raridade. Ele segura uma edição à mão ou um item mágico que entre sem passar pela lista.

## O que fica para depois

- **Mochila (PR da ficha):** a lista de adicionar item mostra todo o catálogo, então os 62 itens novos **já aparecem** na Mochila, na categoria "Equipamento de aventura" (navios em veículos), sem raridade nem tipo de veneno na tela. O `ItemDto` não leva os campos novos. Mostrar raridade, sintonização e tipo, e talvez filtrar itens mágicos, fica para o PR da ficha. Dois efeitos na tela que este PR já causa, sem mudar código de tela: o texto da lista ainda diz "itens comuns do SRD", e a menção à Poção de Cura na descrição do Kit de Herbalismo de 2024 passa a abrir a dica do item.
- **Resto da #280:** os outros itens mágicos do SRD (313 + 41 variantes no 5.1, 320 + 51 no 5.2), com cargas, variantes genéricas, restrição de sintonização e os nomes que o SRD troca (13 no 5.1 e 14 no 5.2: Handy Haversack, Efficient Quiver, Mysterious Deck…). O caminho da flag como texto já está pronto; falta aumentar `MAGIC_ITEMS` ou tirar a lista.
- **Usar a poção:** curar ao beber e gastar o item é da ficha. Em 2014 beber é uma ação e em 2024 é ação bônus; as duas regras estão no texto da poção comum, não em dado.
- **Tags clicáveis:** `{@creature drow}`, `{@creature purple worm}` e `{@spell zone of truth}` continuam nos textos como tags, sem link.
- **Traduções** das descrições pelo Weblate.

## Tarefas

### Tarefa 1: conversão e schema

- [x] Testes em `scripts/content/5etools-items.unit.test.ts`: item comum do livro do mestre, flag como texto (nome e id do SRD), tipo fora do nome no 5.1, nome do 5etools recusado quando sobra no texto, trecho a trocar que sumiu, tipo do veneno, lista de itens mágicos (as duas famílias entram, os outros não), raridade, sintonização, campo desconhecido, nome das poções de 2024 e redação do pergaminho nas duas edições.
- [x] Testes em `item.schema.unit.test.ts`: os três campos.
- [x] `rarity`, `attunement` e `poisonType` em `item.schema.ts`.
- [x] `isSrdItem`, `MAGIC_ITEMS`, `SRD_NAMES`, `SRD_FIXES` e `unseenListedItems` em `5etools-items.ts`.

### Tarefa 2: importar e conferir

- [x] `npm run content:items`, `content:index`, `content:notice` (os dois sem mudança) e `content:saved-keys` (62 chaves novas).
- [x] Nomes em pt dos 62 itens.
- [x] Conferência nos dois PDFs por script (seção acima).
- [x] Teste pelo carregador: `src/backend/shared/content/dmg-items-content.unit.test.ts`.
- [x] Snapshot de `content-characterization.unit.test.ts` atualizado (só a contagem e o hash da lista de itens mudam).

### Tarefa 3: docs

- [x] Este plano e `docs/INDEX.md` ("Regras do jogo" e a tabela de planos).
