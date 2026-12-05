# Itens mágicos do SRD em arquivo (#280, partes 2 a 4)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** aprovado em 04/12; parte 2 entregue (#357), importada e conferida nos PDFs. Parte 3 com decisões 10 a 14 aprovadas pela Rebeca em 05/12, importada e conferida nos PDFs em 05/12, no #373 (decisões 15 a 20 aprovadas pela Rebeca em 05/12, com ressalvas na 18 e na 19). Parte 4 sem tarefas ainda: saem agora, com o que a parte 3 ensinou. Ordem aprovada em 05/12: parte 3, parte 4, depois as criaturas (#287) e as armadilhas, perigos e doenças (#372), só dados. Só os dados; a ficha e a Mochila ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` os itens mágicos do SRD que o primeiro passo deixou de fora (o #353 trouxe só a Poção de Cura e o Pergaminho de Magia). São cerca de 300 por edição, então o trabalho vai em três PRs, um por parte, cada um no molde do #353: importar, conferir nos PDFs, decisões no plano.

**Por quê:** a #280 pede os itens mágicos do SRD. Sem eles a Mochila não tem anel, varinha, arma +1 nem Bolsa Prestativa, e a ficha não tem de onde tirar cargas e sintonização quando chegar a vez dela.

**Arquitetura:** a mesma do #353 (`scripts/content/5etools-items.ts`).

- `MAGIC_ITEMS` deixa de ser lista de nomes e vira filtro por grupo: cada PR libera um grupo (poções, anéis, varinhas, bastões e cajados; depois armas e armaduras; depois os maravilhosos). Na parte 4 o filtro some e entra todo item mágico do SRD.
- O importador continua parando em campo que não conhece. Os campos mecânicos que o texto já descreve e que a ficha ainda não usa (`attachedSpells`, `resist`, `bonusAc`, `bonusWeapon`, `ability`, `modifySpeed`…) entram numa lista nomeada de "conhecidos, ainda não modelados", com comentário. Um campo novo do 5etools continua parando a importação.
- `SRD_NAMES` e `SRD_FIXES` continuam o caminho para nome e texto que o SRD escreve diferente.
- Conferência nos PDFs por script, como no #353: nome, raridade, sintonização e cada frase da descrição contra o texto do PDF.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `items.json` do 5etools fixado (v2.38.0) e os PDFs oficiais: [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) e [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## O que o 5etools tem (levantamento de 04/12)

Itens com a flag do SRD e raridade diferente de "none", no DMG (5.1) e no XDMG (5.2):

| Grupo                                      | 5.1 | 5.2 | Parte              |
| ------------------------------------------ | --- | --- | ------------------ |
| Poção de Cura e Pergaminho de Magia        | 14  | 14  | 1, entregue (#353) |
| Poções, anéis, varinhas, bastões e cajados | 100 | 105 | **2**              |
| Armas e armaduras mágicas com item base    | 39  | 34  | 3                  |
| Variantes genéricas (`magicvariants.json`) | 41  | 51  | 3                  |
| Maravilhosos e o resto                     | 147 | 153 | 4                  |
| Renomeados pelo SRD                        | 13  | 14  | 4                  |

- **Variantes genéricas:** as armas e armaduras +1, +2 e +3, a Armadura de Resistência e parecidas, que o 5etools guarda como molde aplicado a cada item base.
- **Renomeados:** Apparatus of Kwalish → Apparatus of the Crab, Deck of Many Things → Mysterious Deck (só 5.2), Heward's Handy Haversack → Handy Haversack, as Quaal's Feather Token → Feather Token… Todos são maravilhosos. O caminho da flag como texto já funciona; falta tirar o nome antigo do texto (`SRD_FIXES`).
- **Sintonização com restrição** (texto): 27 itens no 5.1 e 23 no 5.2, de "by a druid" a "outdoors at night". Uma do 5.2 traz uma tag (`{@item Belt of Dwarvenkind|XDMG}`).
- **Cargas:** 48 itens no 5.1 e 51 no 5.2. Todo `charges` é número; `recharge` é sempre `dawn`; `rechargeAmount` é dado (`{@dice 1d6 + 1}`) ou número, e falta nos itens que não recarregam.

## O que entrou na parte 2

| Edição         | Antes | Depois | Novos                                           |
| -------------- | ----- | ------ | ----------------------------------------------- |
| SRD 5.1 (2014) | 285   | 385    | 100: poções, anéis, varinhas, bastões e cajados |
| SRD 5.2 (2024) | 244   | 349    | 105: poções, anéis, varinhas, bastões e cajados |

- `saved-content-keys.json` ganhou as 205 chaves; nenhuma antiga mudou.
- Cajados: categoria `weapon`, com o dano do bordão; no 5.2 com a maestria do bordão (Topple). O teste de maestria agora conta as 38 armas da tabela sem os cajados mágicos.
- No 5.1 os anéis de comando elemental se chamam "Ring of Air Elemental Command"; no 5.2, "Ring of Elemental Command (Air)". Ids diferentes por edição, como os nomes.

## Conferência da parte 2 nos PDFs (04/12)

Os dois PDFs foram baixados do D&D Beyond e o texto extraído com `pypdf`. Um script (fora do repositório) comparou cada item novo com o texto do PDF, ignorando maiúsculas, pontuação, quebras de linha, hifenização e o cabeçalho das páginas:

- **Nome:** todos os 205 estão no PDF, menos os dos grupos (abaixo).
- **Raridade e sintonização,** pela linha logo abaixo do nome ("Ring, rare (requires attunement)"): todos batem, menos o Cajado do Definhamento de 2024 (corrigido) e os grupos. O Anel da Natação e o Anel de Andar sobre a Água foram lidos a olho (o script pegava a linha do item seguinte).
- **Cada frase da descrição** (sem as linhas de tabela): todas estão no PDF depois das trocas da tabela abaixo, menos as dos grupos e uma do Anel das Estrelas Cadentes de 2014 (decisão 9).

### Onde o texto do 5etools não era o do SRD

| Item                             | 5etools                                                                   | SRD (o que ficou)                                        |
| -------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| Ring of Spell Storing (5.1, 5.2) | "chosen by the DM"                                                        | "chosen by the GM"                                       |
| Wand of Wonder (5.1, 5.2)        | "the DM randomly determines", "An object of the DM's choice"              | "the GM", "the GM's choice"                              |
| Ring of the Ram (5.1)            | "charges to make a ranged spell attack against one creature"              | "charges to attack one creature"                         |
| Rod of Lordly Might (5.1)        | "damage roll made with it"; "the target rakes"                            | "damage rolls made with it"; "the target takes"          |
| Rod of Lordly Might (5.1)        | "flame tongue as a fiery blade sprouts … (you choose the type of sword)." | "flame tongue, as a fiery blade sprouts … flanged head." |
| Staff of Power (5.1)             | "attack and damage roll"; "the staff regain"                              | "attack and damage rolls"; "the staff regains"           |
| Wand of Fear (5.1)               | "an effect that prevent it"                                               | "an effect that prevents it"                             |
| Potion of Giant Strength (5.2)   | "a sliver of fingernail from a hill giant" (um gigante por poção)         | "a sliver of light resembling a giant's fingernail"      |
| Staff of Withering (5.2)         | sintonização "by a cleric, druid, or warlock"                             | "Requires Attunement", sem restrição (p. 249)            |

### Defeito achado na conferência

As 20 poções e os 20 anéis de resistência saíam com a descrição `{#itemEntry Potion of Resistance}`: o 5etools guarda o texto do grupo uma vez só (`itemEntry`, em `items-base.json`), com `{{item.resist}}` no lugar do tipo de dano. O importador agora troca a referência pelo texto preenchido (`withItemEntries`) e para em grupo ou campo de molde que não conhece.

## Decisões

Do Claude (conferir):

1. **Três PRs, por grupo de item,** e não um só. Cada parte tem de 70 a 300 itens somando as duas edições, e a conferência nos PDFs é por frase. Um PR de 600 itens seria difícil de revisar. A ordem vai do mais simples (poções, anéis…: quase só texto) para o mais trabalhoso (maravilhosos, com os renomeados e os itens com tabelas).
2. **Sintonização com restrição no arquivo de textos,** campo `attunementBy` ("by a druid"), porque é frase e precisa de tradução. Nos dados `attunement: true` continua igual, como o schema já prometia ("sem renomear o campo"). A tag do 5.2 fica no texto, como nas descrições.
3. **Cargas nos dados:** `charges` (número) e `recharge` (`{ at: 'dawn', amount?: '1d6 + 1' }`). É o que a ficha vai precisar para os contadores (#213), e o 5etools já dá separado. O texto do item continua dizendo o mesmo. Item com cargas que não recarregam fica só com `charges`.
4. **Sem categoria nova:** poção continua `gear` (decisão 5 do #353); anel, varinha e bastão vão para `other`; cajado segue o item base (o 5etools marca como arma, com dano). Categoria nova pede rótulo e ícone na Mochila (`item-visuals.ts`, `messages/`), e isso é tela: fica para o PR da ficha, que pode mudar a categoria sem mudar a chave.
5. **Campos mecânicos não modelados** (bônus de CA, de ataque, resistências, magias que o item conjura, velocidade, atributo fixo…) ficam só no texto nesta rodada. Cada um vira dado quando a ficha precisar dele; o importador os lista pelo nome para nenhum campo novo passar sem aviso.
6. **Mesma regra de texto do #353:** onde o 5etools não tem a frase do SRD, vale a redação do PDF, por `SRD_FIXES`. Onde o 5etools juntou uma tabela do SRD numa frase por item (como nas poções), a frase fica se disser só o que a linha da tabela diz.
7. **Nomes em português feitos à mão,** como no #353: o teste `items-pt.unit.test.ts` exige nome em pt para todo item. São tradução do Claude, a rever; as descrições em pt ficam para o Weblate.

8. **Grupos que o SRD escreve como uma entrada só, com tabela,** viram um item por linha, como a Poção de Cura no #353: Potion of Resistance e Ring of Resistance (um por tipo de dano), Potion of Giant Strength (um por gigante), Wand of the War Mage (+1, +2, +3) e Ring of Elemental Command (um por plano). O texto de cada um é o do 5etools, que troca a tabela pela linha do item ("resistance to acid damage", "+1 bonus"), como na decisão 4 do #353. **É a decisão que mais pede conferência,** porque a chave é salva na ficha:
   - Nomes: os do 5etools ("Potion of Acid Resistance", "+1 Wand of the War Mage", "Ring of Air Elemental Command" no 5.1 e "Ring of Elemental Command (Air)" no 5.2), porque o SRD não dá nome por linha. A exceção é a força de gigante de 2024: a tabela do SRD 5.2.1 nomeia cada poção, "Potion of Giant Strength (hill)", e esse nome ficou, como a Poção de Cura (greater). O gelo e a pedra dividem uma linha na tabela ("(frost or stone)"); aqui são dois itens, "(frost)" e "(stone)".
   - A alternativa é um item por grupo, com a tabela no texto. Custa a ficha não saber qual resistência ou qual bônus o item dá.
9. **Ball Lightning do Anel das Estrelas Cadentes de 2014:** o 5etools troca a tabela de dano por "(4 spheres = 2d4, …)". Ficou assim, porque diz só o que a tabela diz.

Da parte 3 (escritas e aprovadas pela Rebeca em 05/12, com as tarefas):

10. **Variante genérica vira um item só, sem item base.** "+1 Weapon", "Flame Tongue" e "Armor of Fire Resistance" entram uma vez cada, e não uma vez por arma ou armadura que aceitam. É como o SRD escreve ("Weapon (any sword)"), mantém as chaves salvas poucas e estáveis (cerca de 40 no 5.1 e 51 no 5.2, contra milhares) e deixa para a ficha a escolha da arma base. O item genérico fica com a categoria (`weapon`, `armor`), sem dano nem CA, que vêm da base. **É a decisão que mais pede conferência,** porque a chave é salva na ficha. A alternativa, um item por combinação ("Flame Tongue Longsword"), é o que o 5etools mostra no site, mas o SRD não dá esses nomes.
11. **O que a variante aceita como base vai para os dados,** campo `appliesTo` (`kind`: `weapon`, `armor`, `shield` ou `ammunition`; `only?`: ids de item base ou um grupo, `sword`, `axe`, `simple`, `martial`, `slashing`), traduzido do `requires`/`excludes` do 5etools. A ficha vai precisar dele para oferecer só as bases que valem; sem ele a informação some, porque a linha "Weapon (any sword)" do SRD não está na descrição. O importador para em `requires` que não sabe traduzir.
12. **"+1, +2 ou +3" é um item por bônus,** como na decisão 8: "+1 Weapon", "+2 Weapon", "+3 Weapon" (e Armor, Shield, Ammunition), cada um com a sua raridade, nomes do 5etools. O "(\*)" que o 5etools põe em alguns nomes genéricos ("+1 Shield (\*)", "Arrow of Slaying (\*)") sai do nome.
13. **Arma ou armadura mágica com nome e item base** (Dagger of Venom, Sun Blade, Dwarven Thrower, as Dragon Scale Mail de 2024) herda o dano, as propriedades, a CA e, no 5.2, a maestria da base, como os cajados na parte 2. Item com nome e sem base no 5etools (as Dragon Scale Mail e os escudos de 2014) fica com o que o próprio item traz.
14. **O mesmo item pode ser nomeado numa edição e genérico na outra:** Demon Armor, Dwarven Plate, Elven Chain, Oathbow, Hammer of Thunderbolts, Plate Armor of Etherealness e as Armor of Vulnerability são itens com nome em 2014 e variantes em 2024. Cada edição segue o seu livro; os ids já são separados por edição.

Da parte 3, tomadas na implementação e aprovadas pela Rebeca em 05/12 (a 18 e a 19 com ressalva):

15. **Cargas sorteadas quando o item é achado ficam só no texto:** a Lâmina da Sorte (1d4 − 1 em 2014, 1d3 em 2024) e a Ladra de Nove Vidas (1d8 + 1) não ganham `charges`. O contador da ficha precisa de um número, que a pessoa sorteia uma vez; o texto já diz o dado. A alternativa é aceitar dado em `charges`, que a ficha teria de tratar à parte.
16. **`appliesTo` lista ids de item base, e não grupos** (`sword`, `axe`). A decisão 11 deixava os dois; com ids a ficha não precisa saber o que é "espada", e um teste confere que todo id existe no mesmo arquivo e é do tipo da variante. Quando a variante aceita todo item do tipo, fica só `kind` (com `except` para o que o 5etools deixa de fora). Só arma, armadura, escudo e munição são base: o Cajado arcano de 2024 tem categoria de arma simples no 5etools, mas é foco.
17. **Onde a linha de base do SRD não é a do 5etools, vale a do SRD** (`SRD_BASES`): em 2014 a Arma +1, +2 e +3 e a Arma Cruel são "Weapon (any)", com a rede, e a Flecha Assassina é "Weapon (arrow)", sem os virotes.
18. **Barding fica de fora:** o 5etools o guarda como variante genérica, mas ele é equipamento comum do SRD 5.1, não item mágico. Está em "O que fica para depois". **Ressalva aprovada:** a Barda entra como equipamento comum antes de dar o conteúdo do SRD por completo.
19. **A Armadura de Mithral de 2014 cancela a Força e a desvantagem em Furtividade da base,** e os dados ainda não têm como dizer isso: fica no texto, e o PR da ficha precisa ler daí quando usar `appliesTo` (achado da revisão final). O importador para em qualquer outra variante que cancele um campo da base (`CANCELS_BASE`). A de 2024 não cancela nada nos dados do 5etools; o texto diz o mesmo. **Ressalva aprovada:** fica no texto agora, mas quando a ficha passar a aplicar as propriedades dos itens mágicos a exceção ganha forma estruturada nos dados, sem a ficha interpretar texto livre.
20. **A arma mágica não entra na lista de proficiência:** o seletor de armas da ficha listava todo item de categoria arma, e a parte 3 punha ali "Arma +1" e "Espada Vorpal". O item agora diz se é mágico (`magic`, pela raridade) e o seletor mostra só as armas comuns. É a única mudança de tela deste PR, para não piorar o que já existia (os cajados mágicos da parte 2 também apareciam).

## O que fica para depois

- **Barding (SRD 5.1):** equipamento comum que o 5etools guarda em `magicvariants.json`, ainda fora do catálogo de 2014 (decisão 18). Entra antes de dar o conteúdo do SRD por completo.
- **Mithral na ficha:** quando a ficha aplicar as propriedades dos itens mágicos, a exceção da Armadura de Mithral (sem Força mínima e sem desvantagem em Furtividade) vira dado estruturado, não leitura do texto (decisão 19).
- **Ajustes pequenos da revisão final:** nomes em pt como "Resistência a Dano Força" ficam para o Weblate. Os outros dois entraram no #373 depois da revisão: `matches()` para em `requires`/`excludes` com lista (o 5etools já usa, fora do SRD), em vez de deixar passar sem casar; e o `SRD_BASES` da Flecha Assassina guarda o `requires` que o 5etools tem hoje (`upstream`) e para se ele mudar.
- **Mochila e ficha:** mostrar raridade, sintonização e cargas, filtrar itens mágicos, gastar e recuperar carga. Os itens novos já aparecem na lista de adicionar item da Mochila assim que entram, como aconteceu no #353.
- **Grupos do 5etools** (`itemGroup`: Bag of Tricks, Ioun Stone, Figurine of Wondrous Power…): a parte 4 decide se entram como um item por variante (como as poções) ou um item com tabela, depois de olhar o PDF.
- **Tags clicáveis** (`{@spell}`, `{@item}`, `{@creature}`) e **traduções das descrições.**

## Tarefas

As tarefas 1 a 4 são da parte 2 (entregue); as tarefas 5 a 8 são da parte 3. A parte 4 ganha tarefas agora, com o que a parte 3 ensinou.

### Tarefa 1: schema e conversão da parte 2

- [x] Testes em `item.schema.unit.test.ts`: `charges` (inteiro ≥ 1), `recharge` (`at: 'dawn'`, `amount` opcional) e `attunementBy` no texto.
- [x] Testes em `scripts/content/5etools-items.unit.test.ts`: poção, anel, varinha, bastão e cajado entram; arma mágica e maravilhoso ainda não; cargas com e sem recarga; recarga em número e em dado; sintonização com restrição vai para o texto; campo conhecido e não modelado não para; campo desconhecido para.
- [x] `charges`, `recharge` e `attunementBy` em `item.schema.ts`.
- [x] Em `5etools-items.ts`: o filtro por grupo no lugar de `MAGIC_ITEMS`, a lista de campos não modelados, cargas e sintonização com restrição.

### Tarefa 2: importar a parte 2

- [x] `npm run content:items`, `content:index`, `content:notice` e `content:saved-keys` (só acrescenta chaves).
- [x] Nomes em pt dos itens novos.
- [x] Snapshot de `content-characterization.unit.test.ts` (contagem e hash da lista de itens).
- [x] Teste pelo carregador no molde de `dmg-items-content.unit.test.ts`: raridade e cargas de uma amostra fixa (Ring of Protection, Wand of Magic Missiles, Staff of the Magi) nas duas edições.

### Tarefa 3: conferir nos PDFs

- [x] Script (fora do repositório, como no #353): nome, raridade, sintonização, cargas e cada frase da descrição de cada item novo contra o texto dos dois PDFs.
- [x] Cada diferença vira uma linha de `SRD_FIXES` ou uma decisão neste plano, com a página do PDF.
- [x] Tabela "Onde o texto do 5etools não era o do SRD" neste plano, como no #353.

### Tarefa 4: docs

- [x] Este plano (Estado, o que entrou, conferência) e `docs/INDEX.md` ("Regras do jogo", linha dos itens, e a tabela de planos).

## Parte 3: armas e armaduras mágicas

### Levantamento (05/12)

No 5etools fixado (v2.38.0), com a flag do SRD e raridade diferente de "none":

| Grupo                                                          | 5.1 | 5.2 |
| -------------------------------------------------------------- | --- | --- |
| Armas, armaduras e escudos com nome (`items.json`)             | 34  | 29  |
| Variantes genéricas (`magicvariants.json`, flag em `inherits`) | 40  | 51  |

- **Com nome:** em 2014 as Dragon Scale Mail e os escudos não têm item base no 5etools; em 2024 todos têm.
- **Variantes:** +1, +2 e +3 de arma, armadura, escudo e munição; as Armor of Resistance (uma por tipo de dano); Adamantine e Mithral Armor; as espadas (Flame Tongue, Frost Brand, Vorpal Sword…); Berserker Axe, Giant Slayer, Vicious Weapon. Em 2024 entram também Energy Bow, Weapon of Warning e Ammunition of Slaying, e os itens da decisão 14.
- **A conferir no PDF:** a Weapon of Warning de 2014 não tem a flag do SRD no 5etools; a tarefa 7 confere se o SRD 5.1 a tem.

### O que entrou na parte 3 (05/12)

| Edição         | Antes | Depois | Novos                                                      |
| -------------- | ----- | ------ | ---------------------------------------------------------- |
| SRD 5.1 (2014) | 385   | 459    | 74: 34 armas e armaduras com nome e 40 variantes genéricas |
| SRD 5.2 (2024) | 349   | 429    | 80: 29 com nome e 51 variantes genéricas                   |

- `saved-content-keys.json` ganhou as 154 chaves (888 itens); nenhuma antiga mudou.
- A arma ou armadura com nome já vem do 5etools com o dano, as propriedades, a CA e a maestria da base; a importação só confere (decisão 13). A Lâmina Solar causa dano radiante, então o importador agora conhece todos os tipos de dano do 5etools.
- A variante genérica fica com `appliesTo` e sem dano nem CA. Em 2024 a Língua Flamejante aceita qualquer arma corpo a corpo; em 2014, só espada, como cada livro escreve.

### Conferência da parte 3 nos PDFs (05/12)

O mesmo script das partes 1 e 2 (fora do repositório, `pypdf`), mais a linha de base de cada variante ("Weapon (any sword)") contra o `appliesTo`:

- **Nome, raridade e sintonização:** batem em todos os itens com nome. Os grupos que o SRD escreve como uma entrada só (Arma, Armadura, Escudo e Munição +1, +2 ou +3; Armadura de Resistência; Cota de Escamas de Dragão; Armadura de Vulnerabilidade) foram lidos a olho: raridade e sintonização batem com a linha de cada um.
- **Cada frase da descrição:** todas estão no PDF depois das trocas abaixo, menos as frases de grupo que trocam a tabela pela linha do item (decisões 8 e 12) e a da Armadura de Placas Etérea de 2014, em que o SRD escreve "which last" e ficou "which lasts".
- **Linha de base:** bate em todas as variantes depois da decisão 17.
- **Arma de Alerta:** não está no SRD 5.1; só no 5.2.1.

#### Onde o texto do 5etools não era o do SRD

| Item                                                                                  | 5etools                                                                         | SRD (o que ficou)                                                                 |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Mace of Smiting (5.1)                                                                 | "an extra 7 bludgeoning damage, or an extra 14" e uma nota de que o SRD diz 2d6 | "an extra 2d6 bludgeoning damage, or 4d6" (p. 229)                                |
| Sword of Life Stealing (5.1)                                                          | "an extra 10 necrotic damage"; "You also gain 10 temporary hit points"; nota    | "an extra 3d6 necrotic damage, provided that…"; "equal to the extra damage dealt" |
| Sword of Sharpness (5.1)                                                              | "an extra 14 slashing damage"; "the DM"; "the sword's command"; nota            | "an extra 4d6 slashing damage"; "the GM"; "the sword's command word" (p. 246)     |
| Vicious Weapon (5.1)                                                                  | "the target takes an extra 7 damage"; nota                                      | "your critical hit deals an extra 2d6 damage" (p. 248)                            |
| Demon Armor (5.1)                                                                     | "attack and damage rolls"                                                       | "attack rolls and damage rolls" (p. 219)                                          |
| Vorpal Sword (5.1, 5.2), Ammunition of Slaying (5.2)                                  | "the DM"                                                                        | "the GM"                                                                          |
| Arma e Munição +1, +2, +3 (5.2)                                                       | "attack and damage rolls"; a munição com o preço "(200 GP)"                     | "attack rolls and damage rolls", sem o preço (pp. 209 e 253)                      |
| Armadura +1, +2, +3 (5.2)                                                             | "bonus to AC"                                                                   | "bonus to Armor Class" (p. 210)                                                   |
| Dwarven Thrower, Hammer of Thunderbolts, Quarterstaff of the Acrobat, Sun Blade (5.2) | "has Thrown", "with Finesse"                                                    | "has the Thrown property", "with the Finesse property"                            |
| Mithral Armor (5.2)                                                                   | "A mithral chain shirt or breastplate can be worn under normal clothes."        | "Armor made of this substance can be worn under normal clothes." (p. 231)         |

### Tarefa 5: schema e conversão da parte 3

- [x] Testes em `item.schema.unit.test.ts`: `appliesTo` (decisão 11) aceita `kind` e `only`, recusa `kind` desconhecido.
- [x] Testes em `scripts/content/5etools-items.unit.test.ts`: arma com nome herda dano, propriedades e maestria da base (Dagger of Venom nas duas edições); armadura com nome herda a CA (Dwarven Plate de 2014); variante vira um item com `appliesTo` e sem dano (Flame Tongue, +1 Weapon, Armor of Fire Resistance); "(\*)" sai do nome; `requires` desconhecido para a importação; maravilhoso ainda não entra.
- [x] `appliesTo` em `item.schema.ts`.
- [x] Em `5etools-items.ts`: o grupo de armas e armaduras no filtro (`M`, `R`, `LA`, `MA`, `HA`, `S` com raridade), a herança do item base, a leitura de `magicvariants.json` (`fetchJson`) e a tradução de `requires`/`excludes` para `appliesTo`.

### Tarefa 6: importar a parte 3

- [x] `npm run content:items`, `content:index`, `content:notice` e `content:saved-keys` (só acrescenta chaves; nenhuma antiga muda).
- [x] Nomes em pt dos itens novos (decisão 7).
- [x] Snapshot de `content-characterization.unit.test.ts`.
- [x] Teste pelo carregador numa amostra fixa nas duas edições: Sun Blade (dano e sintonização), +2 Armor (raridade e `appliesTo`), Flame Tongue (`appliesTo` de espada).

### Tarefa 7: conferir nos PDFs

- [x] Script (fora do repositório, como nas partes 1 e 2): nome, raridade, sintonização e cada frase da descrição de cada item novo contra o texto dos dois PDFs, mais a linha "Weapon (any sword)" contra o `appliesTo`.
- [x] Cada diferença vira uma linha de `SRD_FIXES` ou uma decisão neste plano, com a página do PDF.
- [x] Itens do SRD que o 5etools não marca (Weapon of Warning de 2014, se estiver no PDF) entram por uma lista nomeada, como `SRD_UNRESTRICTED_ATTUNEMENT`.
- [x] Tabela "Onde o texto do 5etools não era o do SRD" da parte 3 neste plano.

### Tarefa 8: docs

- [x] Este plano (Estado, o que entrou, conferência, decisões que mudaram) e `docs/INDEX.md` ("Regras do jogo", linha dos itens, e a tabela de planos).
