# Completude do SRD: regras gerais do 5.1, Inspiração, Multiclasse e lista de entregas

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** decisões SRD-D1 a SRD-D5 **aprovadas pela Rebeca em 08/12** e entregues nesta branch (`feat/srd-completude`, sem PR). Só dados, testes e docs; a ficha, a criação e as telas não mudam.

**Objetivo:** fechar o que faltava do SRD em arquivo depois do [fechamento do SRD](2026-12-08-fechamento-do-srd.md): as regras gerais do SRD 5.1 (que não tem glossário), a Inspiração de 2014, a Multiclasse das duas edições, a conferência da tabela de bugigangas e a lista final de entregas de dados da dona ([srd-o-que-falta](2026-11-26-srd-o-que-falta.md#quando-o-conteúdo-do-srd-está-pronto-dona)).

**Arquitetura:** a dos importadores do 5etools, sem JSON gerado editado à mão.

- `scripts/content/5etools-book-rules.ts`: `SRD_SECTIONS` diz quais seções do texto dos livros do 5etools (`data/book/book-phb.json`, `book-dmg.json`, `book-mm.json`, `book-xphb.json`) viram verbetes `rule`, com o título que o PDF imprime e a lista `omit` do que fica de fora (o que o SRD não imprime e o que já está em outro arquivo). O caminho e cada omissão precisam ser achados uma vez só; se o 5etools mudar, a importação para.
- `scripts/content/5etools-book-rules-fixes.ts`: `SECTION_FIXES`, 177 trocas pela redação do PDF (173 em 38 seções do 5.1, 4 na Multiclasse do 5.2), aplicadas antes do `toGm`, com `unusedSectionFixes` conferido pelo importador.
- `npm run content:rules` escreve `rules.json` nas duas fontes: no 5.1, as 47 seções; no 5.2, os 115 verbetes do glossário e a Multiclasse (116).
- `renderEntries` (`5etools-spells.ts`) passa a aceitar células numéricas e linhas recuadas (`{ type: 'row' }`) das tabelas dos livros.

**Tecnologia:** TypeScript, zod, vitest. Fonte: o 5etools fixado (v2.38.0), conferido nos PDFs oficiais.

## Os PDFs (proveniência)

Os mesmos do [fechamento do SRD](2026-12-08-fechamento-do-srd.md#os-pdfs-do-srd-proveniência), guardados em `~/.cache/rpg-world/srd/` com o texto extraído por pypdf: SRD 5.1 (`sha256 2504d2a0…f0`, 403 páginas) e SRD 5.2.1 (`sha256 8974902d…87`, 364 páginas). Os títulos das seções do 5.1 foram tirados pelo tamanho da fonte (GillSans 25,9/18/13,9/12 pt = níveis 1 a 4), porque o PDF do 5.1 não tem sumário.

## Decisões

Da dona (08/12):

- **SRD-D1:** fechar a lista de entregas de dados: o que está integrado, o que falta e o que fica de fora de propósito, sem "a decidir". A lista está abaixo e em [srd-o-que-falta](2026-11-26-srd-o-que-falta.md#quando-o-conteúdo-do-srd-está-pronto-dona).
- **SRD-D2:** Inspiração do SRD 5.1 em arquivo, separada da Inspiração Heroica de 2024; só conteúdo.
- **SRD-D3:** Multiclasse das duas edições como referência, sem criação, progressão nem espaços de magia na ficha.
- **SRD-D4:** as regras gerais do SRD 5.1 que se aplicam, auditadas no próprio PDF, sem repetir o que já está em outro arquivo.
- **SRD-D5:** a tabela de bugigangas do SRD 5.1, se ela estiver no SRD 5.1.

Do Claude (conferir):

1. **Seções do 5.1 em `rules.json`, tipo `rule`.** O `rules.json` era só o glossário de 2024. O 5.1 não tem glossário; o equivalente dele são as seções do PDF. Um verbete por seção de nível 2 do PDF (Cover, Resting, The Environment…), com as subseções dentro do texto ("Short Rest. …"), e o id pelo título do PDF (`contentIdFromName`). Não há tipo novo: o leitor de regras é um só, e a tag `{@variantrule}` continua apontando para `rule`. Não juntei dados novos ao schema (capítulo, página): nenhum leitor precisa deles hoje.
2. **Inspiração (2014) = `srd-5.1/rules.json#inspiration`** (p. 59–60, com "Gaining Inspiration" e "Using Inspiration"); a de 2024 continua `srd-5.2/rules.json#heroic-inspiration`. Ids diferentes de propósito: são regras diferentes (ganho pelo GM por interpretação × Inspiração Heroica do glossário). Teste novo garante que nenhuma edição tenha a id da outra.
3. **Multiclasse = `multiclassing` nas duas fontes**, texto e tabelas (pré-requisitos e proficiências do 5.1, espaços de magia combinados das duas). Diferenças de edição que ficam: no 5.1 meia classe arredonda para baixo, no 5.2.1 para cima; o 5.1 tem Channel Divinity e Unarmored Defense, o 5.2.1 tem Armor Class e Cantrips. As duas edições do SRD tiram a linha do Cavaleiro Místico e do Trapaceiro Arcano (um terço dos níveis), que não estão no SRD; o 5etools a tem e o importador a tira.
4. **O texto vem dos livros do 5etools, corrigido pelo PDF**, e não transcrito do PDF: assim ficam as tags (`{@condition}`, `{@spell}`, `{@item}`…), as listas e as tabelas, como em todo o `content/`. A troca é por `SECTION_FIXES`, frase a frase. O fornecedor `5etools` em `providers.json` diz agora que essas seções saem do texto dos livros, só as que o PDF imprime.
5. **O que já está em outro arquivo fica fora do texto** (`omit`): as ações (Opportunity Attacks, Two-Weapon Fighting, Grappling, Shoving, Other Activity on Your Turn, toda "Actions in Combat"), os estados (Surprise, Concentration), os sentidos da p. 86 (Blindsight, Darkvision, Truesight) e o Tremorsense da p. 257, os itens (cada armadura, ferramenta e arma especial, e as tabelas de preço de armaduras, armas, ferramentas, montarias e venenos), os idiomas (as duas tabelas), as armadilhas, doenças e venenos de exemplo, os Itens Sentientes de exemplo e o Orbe do Domínio Dracônico. Um teste falha se uma dessas subseções voltar ao texto. **Exceção:** "Stabilizing a Creature" fica em Damage and Healing, porque a ação `stabilize-a-creature` só tem os dois últimos parágrafos.
6. **Remissões a livros pagos viram o nome da seção do SRD**, como na decisão 6 do fechamento. O próprio PDF do 5.1 cita o Player's Handbook 11 vezes, 10 delas nas regras de monstro (p. 254–259: "See the Player's Handbook for…"); elas viram "See “Alignment”", "see “Damage and Healing”", "“Spellcasting”", "“Actions in Combat”", "“Making an Attack”", "“Movement”", "“Movement and Position”", "“Using Ability Scores”", "“Equipment”" e "“Creature Size”". "Chapter N" do livro vira o nome da seção ("“Equipment”", "“The Environment”") ou sai, como o PDF faz.
7. **Diferenças de forma que ficam:** as tabelas seguem a forma do 5etools (Ability Scores and Modifiers em quatro colunas, Skills como tabela e não lista, "Distance Traveled per Minute"); "rest-time" e outros travessões do 5etools; a Schools of Magic é uma lista. Os valores de toda tabela foram conferidos célula a célula.

## Auditoria das seções do SRD 5.1

Todas as seções de nível 1 e 2 do PDF, na ordem dele. "Em arquivo" = já estava antes deste plano; "entra" = este plano; "fora" = não entra, com o motivo.

| Seção do PDF (página)                                                               | Situação                                                                                                                                           |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Races (3–7)                                                                         | em arquivo (`species.json`)                                                                                                                        |
| Classes, Barbarian a Wizard (8–55)                                                  | em arquivo (`classes.json`, `optional-features.json`)                                                                                              |
| Beyond 1st Level (56), com a Character Advancement                                  | entra (`beyond-1st-level`; sem "Tiers of Play", que o SRD não tem)                                                                                 |
| Multiclassing (56–58)                                                               | entra (`multiclassing`, SRD-D3)                                                                                                                    |
| Alignment (58–59)                                                                   | entra (`alignment`, com o texto pré-errata do PDF)                                                                                                 |
| Languages (59)                                                                      | entra o parágrafo (`languages`); as tabelas são `languages.json`                                                                                   |
| Inspiration (59–60)                                                                 | entra (`inspiration`, SRD-D2)                                                                                                                      |
| Backgrounds (60), regras gerais                                                     | entra (`backgrounds`); o Acólito é `backgrounds.json`                                                                                              |
| Equipment (62): moedas e câmbio                                                     | entra (`equipment`)                                                                                                                                |
| Selling Treasure (62)                                                               | entra (`selling-treasure`)                                                                                                                         |
| Armor (62–64)                                                                       | entra (`armor`: proficiência, categorias, vestir e tirar); cada armadura e a tabela são `items.json`                                               |
| Weapons (64–66)                                                                     | entra (`weapons`: proficiência, propriedades, improvisadas, prateadas); a tabela e as armas especiais são `items.json`                             |
| Adventuring Gear (66–70)                                                            | em arquivo (`items.json`, descrições e kits)                                                                                                       |
| Tools (70–71)                                                                       | entra o parágrafo (`tools`); cada ferramenta e a tabela são `items.json`                                                                           |
| Mounts and Vehicles (71–72)                                                         | entra o texto (`mounts-and-vehicles`); as tabelas são `items.json`                                                                                 |
| Trade Goods (72)                                                                    | em arquivo (`items.json`, mercadorias)                                                                                                             |
| Expenses (72–74), com Self-Sufficiency                                              | entra (`expenses`); a tabela de comida tem linhas que são itens, como o PDF                                                                        |
| Feats (75)                                                                          | entra a regra (`feats`); o Agarrador é `feats.json`                                                                                                |
| Using Ability Scores (76–83), as seis seções                                        | entra (`ability-scores-and-modifiers`, `advantage-and-disadvantage`, `proficiency-bonus`, `ability-checks`, `using-each-ability`, `saving-throws`) |
| Time, Movement (84–85)                                                              | entra (`time`, `movement`: ritmo de viagem, terreno difícil, escalar, nadar, saltar)                                                               |
| The Environment (86–87)                                                             | entra (`the-environment`: queda, sufocamento, visão e luz, comida e água, objetos); os sentidos são `senses.json`                                  |
| Resting, Between Adventures (87–89)                                                 | entra (`resting`, `between-adventures`)                                                                                                            |
| The Order of Combat (90–91), com o quadro Combat Step by Step                       | entra (`the-order-of-combat`, `combat-step-by-step`); Surprise é o estado `surprised`                                                              |
| Movement and Position (91–92)                                                       | entra (`movement-and-position`)                                                                                                                    |
| Actions in Combat (93–94)                                                           | em arquivo (`actions.json`)                                                                                                                        |
| Making an Attack (94–96)                                                            | entra (`making-an-attack`); ataque de oportunidade, duas armas, agarrar e empurrar são `actions.json`                                              |
| Cover (96)                                                                          | entra (`cover`)                                                                                                                                    |
| Damage and Healing (96–98)                                                          | entra (`damage-and-healing`)                                                                                                                       |
| Mounted Combat, Underwater Combat (99)                                              | entra (`mounted-combat`, `underwater-combat`)                                                                                                      |
| Spellcasting: What Is a Spell?, Casting a Spell (100–104), com The Schools of Magic | entra (`what-is-a-spell`, `casting-a-spell`); Concentration é o estado `concentration`                                                             |
| Spell Lists (105–113)                                                               | em arquivo (`classes` de cada magia em `spells.json`)                                                                                              |
| Spell Descriptions (114–194)                                                        | em arquivo (`spells.json`)                                                                                                                         |
| Traps (195–198)                                                                     | entra a regra (`traps`: armadilhas em jogo, CDs e dano); os exemplos são `traps.json`                                                              |
| Diseases (199)                                                                      | entra o parágrafo (`diseases`); os exemplos são `diseases.json`                                                                                    |
| Madness (201–202)                                                                   | entra (`madness`, com as três tabelas)                                                                                                             |
| Objects (203)                                                                       | entra (`objects`)                                                                                                                                  |
| Poisons (204–205)                                                                   | entra a regra (`poisons`: os quatro tipos); a tabela e os exemplos são `items.json`                                                                |
| Magic Items (206–207): Attunement, Wearing and Wielding Items, Activating an Item   | entra (`attunement`, `wearing-and-wielding-items`, `activating-an-item`)                                                                           |
| Magic Items A–Z (207–251)                                                           | em arquivo (`items.json`)                                                                                                                          |
| Sentient Magic Items (251–252)                                                      | entra (`sentient-magic-items`)                                                                                                                     |
| Artifacts (252–253)                                                                 | em arquivo: a seção é só o Orbe do Domínio Dracônico (`items.json#orb-of-dragonkind`); o SRD não tem as regras gerais de artefato                  |
| Monsters (254–260), com o quadro Modifying Creatures, e Legendary Creatures         | entra (`monsters`, `modifying-creatures`, `legendary-creatures`); o Tremorsense da p. 257 é `senses.json`                                          |
| Monsters A–Z, Appendix MM-A, MM-B (261–403)                                         | em arquivo (`creatures.json`)                                                                                                                      |
| Appendix PH-A: Conditions (358–359)                                                 | em arquivo (`conditions.json`)                                                                                                                     |
| Appendix PH-B: Fantasy-Historical Pantheons (360–362)                               | fora: decisão de 26/11 ([srd-o-que-falta](2026-11-26-srd-o-que-falta.md), (D)); não serve à ficha                                                  |
| Appendix PH-C: The Planes of Existence (363–365)                                    | fora de propósito: cosmologia, não é regra de mesa; nenhuma tag do 5.1 aponta para ela                                                             |

**Partes do texto do 5etools que o SRD 5.1 não imprime** (e por isso não entram): "Tiers of Play", "Starting Equipment" da Multiclasse, o quadro "Tika and Artemis", "Variant: Equipment Sizes", "Activity While Traveling", "Social Interaction", "Variant: Playing on a Grid", "Describing the Effects of Damage", "The Weave of Magic", "Finding a Hidden Object", "Magic Item Formulas", "Purchasing Poison", "Crafting and Harvesting Poison", "Characteristics" dos Itens Sentientes, a linha da Sanidade na Loucura e a do Dungeon Master's Guide no quadro Modifying Creatures.

## Excluído, com a prova

- **Tabela de bugigangas do SRD 5.1 (SRD-D5): não existe.** O PDF do 5.1 diz "trinket" só três vezes: em Selling Treasure (p. 62, "your treasures and trinkets"), na magia Prestidigitation (p. 170) e nas regras de monstro (p. 260, "additional gear and trinkets"). Não há tabela. A tabela de bugigangas é do **SRD 5.2.1** (p. 26–27, "Trinkets", 1d100) e **já está em arquivo**: `srd-5.2/items.json#trinket`, com as 100 linhas. Nada entra.
- **Linha do Cavaleiro Místico e do Trapaceiro Arcano na Multiclasse (5.1 e 5.2.1):** não está em nenhum dos dois PDFs (p. 58 e p. 25–26).
- As partes da lista acima, que o PDF não imprime.

## Como foi conferido

Dois scripts (fora do repositório, como no fechamento):

1. **Do arquivo para o PDF:** cada frase do texto gerado, sem as tags (pelo `stripTags`), procurada no texto do PDF ignorando maiúsculas, pontuação, quebras de linha e hifenização, e lendo "DM" como "GM". A posição de cada frase fica perto das outras do mesmo verbete, para que uma frase curta não ache outro capítulo. Para cada frase que faltava, o script mostrava o trecho do PDF entre as duas frases vizinhas encontradas; cada troca foi escrita a partir desse trecho e lida ao lado do PDF.
2. **Do PDF para o arquivo:** cada frase do PDF dentro da faixa de páginas de cada verbete, procurada no texto gerado. Foi assim que apareceram as partes que o 5etools não tem ou guarda em outro lugar: "Combat Step by Step", "Self-Sufficiency", "The Schools of Magic" (a abertura), "Modifying Creatures", a primeira frase de Attunement, "With a penalty, it is possible to deal 0 damage…" e "Choose your languages from the Standard Languages table…".
3. **Tabelas:** cada célula procurada no PDF na faixa do verbete.

Depois das trocas, as únicas frases que não batem são as das remissões trocadas pela decisão 6 e as tabelas (forma, não valor). A revisão independente achou mais três pontos partidos por ponto (Multiclassing, Monsters), um travessão e a segunda tag do XPHB na Multiclasse de 2024; corrigidos, e um teste agora barra `{@book}` e frase partida por ponto nessas seções.

## Lista de entregas de dados (SRD-D1)

**Integrado na `main`:** magias, itens (comuns, venenos, navios, Barda e todos os mágicos), condições com o efeito da Exaustão, classes com subclasses e tabelas, raças/espécies, antecedentes, talentos, características opcionais, idiomas, maestria de armas, glossário de regras de 2024, ações, estados, sentidos, doenças, armadilhas, perigos, criaturas (com as tags de bloco de estatística) e a tabela de bugigangas de 2024 (`items.json#trinket`), nas duas edições quando o SRD tem.

**Pendente (este plano, branch `feat/srd-completude`):** as 47 seções de regras do SRD 5.1 (com a Inspiração de 2014) e a Multiclasse das duas edições. Com ela integrada, **as entregas de dados do SRD estão completas.**

**Fora de propósito:**

- SRD 5.1: Panteões (PH-B) e Planos de Existência (PH-C), pelos motivos da auditoria.
- SRD 5.2.1: o texto corrido dos capítulos fora do glossário ("Playing the Game", p. 5–20; "Character Creation" além da Multiclasse: Level Advancement e Starting at Higher Levels; a abertura de "Equipment", "Magic Items" e "Monsters"; "Gameplay Toolbox"). O glossário de 115 verbetes já tem cada termo que esses capítulos definem, e os números (níveis, espaços, preços, CD) estão nas classes, itens e criaturas. Entram se uma tela precisar deles.
- Traduções em português dos arquivos novos: nascem vazias (`{}`) e vêm pelo Weblate; o app mostra o inglês enquanto isso.

**Funções que dependem disto (não entram aqui):** criar e subir de nível com multiclasse, somar espaços de magia de várias classes e as proficiências parciais (#181, fases 4 e 5; #175 cita a multiclasse); o campo de Inspiração na ficha (#283, parte de ficha); tags `{@variantrule}` clicáveis e uma tela de regras (#286, parte 2). Hoje nenhum leitor de catálogo lê `rules.json`; a multiclasse está só como texto, e a criação precisará dos pré-requisitos e proficiências como dado quando a #181 chegar lá.

## Desvios conhecidos

- **Tags `{@quickref}`** (Cover, difficult terrain, Vision and Light) continuam texto simples; "cover" já teria verbete, mas as outras duas são subseções dentro de `movement`/`the-environment` e não têm id próprio.
- **Food, Drink, and Lodging** (em `expenses`) repete preços de comida que também são itens, como o PDF imprime.
- **"this book"** fica onde o PDF do 5.1 o imprime (Modifying Creatures).
- O espanhol e o sueco não ganham arquivo: só `en` e `pt` são servidos.

## Tarefas

### Task 1: seções dos livros

- [x] `5etools-book-rules.ts` (`SRD_SECTIONS`, busca por caminho, `omit` por título ou legenda, `UNTITLED_TABLE`), testes em `5etools-book-rules.unit.test.ts`.
- [x] `renderEntries` com células numéricas e linhas recuadas.
- [x] `import-5etools-rules.ts` lê os quatro livros e escreve `rules.json` nas duas fontes.

### Task 2: texto pelo PDF

- [x] `SECTION_FIXES` (5.1 e 5.2), conferido nos dois sentidos e nas tabelas.

### Task 3: manifesto, NOTICE e índice

- [x] Tipo `rule` no `source.json` do 5.1 (créditos `5etools`/en e `rpg-world-community`/pt), descrição do 5etools em `providers.json`, `TYPE_NAME.rule = 'regras'`, `content:index` e `content:notice`.

### Task 4: testes pelo carregador

- [x] Contagens (5.1: 47, 5.2: 116), Inspiração por edição, Multiclasse nas duas, nenhuma subseção repetida de ações, estados e sentidos, nenhuma `{@book}` nem frase partida por ponto nas seções.

### Task 5: documentação

- [x] Este plano, a lista de entregas em [srd-o-que-falta](2026-11-26-srd-o-que-falta.md#quando-o-conteúdo-do-srd-está-pronto-dona) e o INDEX.
