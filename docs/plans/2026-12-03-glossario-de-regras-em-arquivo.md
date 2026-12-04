# Glossário de regras, ações e estados em arquivo (#286, parte 1)

> **Para agentes:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** parte 1 entregue (#348). Só os dados; a ficha e as telas ficam para depois, quando todo o conteúdo do SRD estiver em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer para `content/` o Glossário de Regras do SRD 5.2.1, as ações (Atacar, Disparada, Ajudar…) e os estados (Sangrando, Concentração, Surpreso) das duas edições, com o texto em inglês e as tags do 5etools intactas, para que um PR seguinte torne `{@variantrule}`, `{@action}` e `{@status}` clicáveis como já é `{@condition}`.

**Arquitetura:** três tipos de conteúdo novos, um por tag do 5etools: `rule` (`rules.json`, só no 5.2), `action` (`actions.json`) e `status` (`statuses.json`). Pela R2 (#320), cada tipo é um schema, os JSON e uma linha no `source.json`; o índice e o NOTICE são gerados. Um importador só (`npm run content:rules`) lê os três arquivos do 5etools.

**Tecnologia:** TypeScript, zod, vitest, `tsx` para o importador. Fonte: `variantrules.json`, `actions.json` e `status` de `conditionsdiseases.json` do 5etools fixado em `scripts/content/5etools-source.ts` (v2.38.0).

| Fonte   | Glossário (`rules.json`) | Ações (`actions.json`) | Estados (`statuses.json`)              |
| ------- | ------------------------ | ---------------------- | -------------------------------------- |
| SRD 5.1 | não tem glossário        | 19                     | 2 (Concentration, Surprised)           |
| SRD 5.2 | 115                      | 17                     | 3 (Bloodied, Concentration, Surprised) |

Filtro: `source === 'PHB' && srd === true` para o 5.1, `source === 'XPHB' && srd52 === true` para o 5.2 (igual ao `isSrdFeat` e ao `isSrdOptionalFeature`).

**Fora do escopo:** doenças, armadilhas e perigos (Burning, Dehydration, Falling, Malnutrition, Suffocation, que no 5.2.1 são verbetes `[Hazard]` do glossário), os sentidos (Blindsight, Darkvision, Tremorsense, Truesight, também verbetes do glossário, que no 5etools estão em `senses.json`), a Loucura do SRD 5.1, tags clicáveis no `RulesText`, uma tela de consulta, Sangrando no combate e traduções.

## Decisões

Do Claude (conferir):

1. **Estados num arquivo próprio, não em `conditions.json`.** O `conditions.json` alimenta a escolha de condições no combate e as tags (#134); juntar Sangrando e Concentração ali mudaria essas telas, e Sangrando no combate está fora do escopo. Também segue a regra de um arquivo por tag do 5etools: `{@condition}` → `conditions.json`, `{@status}` → `statuses.json`.
2. **Nomes dos arquivos e dos tipos:** `rules.json` (`rule`), `actions.json` (`action`), `statuses.json` (`status`). O id é `contentIdFromName` do nome, com a etiqueta entre colchetes, como a tag o escreve: `{@variantrule Cone [Area of Effect]|XPHB|Cone}` → `cone-area-of-effect`. Um teste confere que toda tag `{@variantrule}`, `{@action}` e `{@status}` dos textos das duas fontes acha a sua entrada (a única exceção é a próxima decisão).
3. **`{@variantrule weapon mastery properties}`** (10 vezes no `classes.json` de 2024) fica sem entrada: no SRD 5.2.1 as maestrias estão no capítulo de Equipamento ("Mastery Properties"), não no glossário, e o 5etools não marca a regra como SRD. O teste lista a exceção.
4. **Só PHB e XPHB.** O 5etools marca como SRD duas entradas do DMG (a ação Activate an Item e a regra Madness), mas o texto que ele traz é o do DMG, que difere do SRD 5.1 em quase toda frase (conferido no PDF, p. 206–207 e 201). Por isso o 5.1 tem 19 ações, não 20. O texto do SRD 5.1 para ativar itens pode entrar com os itens mágicos.
5. **Dados de regra das ações:** `time` (`action`, `bonus`, `reaction`, `free` ou `varies`) e `seeAlso`, só com as ações da mesma fonte (`disarm|dmg`, `mark|dmg` e `shove aside|dmg` caem). O glossário e os estados só têm `id`; a regra está no texto.
6. **Só texto do SRD (licença CC-BY).** O 5etools traz o texto do PHB e do XPHB, com a errata do PHB, e às vezes ele não é o do SRD: frases que só existem no livro, remissões aos livros pagos e aos seus capítulos, e erros de digitação. O importador corrige isso por uma tabela `SRD_FIXES` (`{ from, to }` por edição e por verbete, em `scripts/content/5etools-rules.ts`), sempre com a redação do PDF; `to: ''` tira a frase. Se o `from` sumir do texto do 5etools, ou se a tabela citar um verbete que o 5etools não tem mais, o importador para. Além da tabela: `{@note …}` (nota editorial do 5etools) sai do texto, `{@link texto|url}` vira só o texto, e o dado que pede um número na Carrying Capacity (`{@dice #$prompt_number…$# × 7.5|Str. × 7.5}`) vira o que o SRD imprime, `Str. × 7.5`. Um teste pelo carregador garante que nenhum texto de regra, ação ou estado das duas fontes cita "Player's Handbook", "Dungeon Master's Guide" ou "Monster Manual". A lista completa está em "Conferência no PDF".
7. **O importador para em campo que não conhece**, como os outros.
8. **Textos:** nome e descrição, com as tags do 5etools, como as condições. Em `pt` os arquivos nascem vazios (`{}`); as traduções vêm pelo Weblate.

## Conferência no PDF

Textos extraídos dos PDFs oficiais (`SRD_CC_v5.2.1.pdf` e `SRD5.1-CCBY4.0.pdf`). Em vez de só uma amostra, cada frase dos textos do 5etools (sem as tags) foi procurada no texto do PDF, ignorando maiúsculas, pontuação e quebras de linha: 693 frases no 5.2 e 264 no 5.1.

**Lista de verbetes do Glossário (5.2.1, p. 176–191).** Os 115 nomes do `rules.json` aparecem todos como título de verbete. O glossário do PDF também tem: as 12 ações marcadas `[Action]` (Attack, Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study, Utilize), as 15 condições `[Condition]` (já em `conditions.json`), Bloodied e Concentration (estados), Surprise (o estado Surprised do 5etools), Opportunity Attacks (a ação Opportunity Attack), os 4 sentidos e os 5 perigos `[Hazard]` (fora do escopo). Nenhum outro verbete ficou de fora.

**Ações do 5.2.** As 12 `[Action]` do glossário e da tabela Actions (p. 9–10) batem com o 5etools. As outras 5 que o 5etools marca como SRD não são verbetes `[Action]`, mas o texto está no SRD: Opportunity Attack (verbete Opportunity Attacks), End Concentration (verbete Concentration), Escape a Grapple (Grappled, "Ending a Grapple"), Two-Weapon Fighting (propriedade Light, p. 89) e Don or Doff a Shield (tabela de armaduras: "Shield (Utilize Action to Don or Doff)", que o importador usa no lugar do "as an action" do 5etools).

**Ações do 5.1** ("Actions in Combat", p. 93–94, e o resto do capítulo de combate): as 10 da seção (Attack, Cast a Spell, Dash, Disengage, Dodge, Help, Hide, Ready, Search, Use an Object) mais Opportunity Attack, Two-Weapon Fighting, Grapple, Escape a Grapple, Shove ("Contests in Combat"), Stabilize a Creature, Other Activity ("Other Activity on Your Turn"), End Concentration (Concentration, p. 102) e Don or Doff a Shield ("Getting Into and Out of Armor").

**Como foi conferido.** Um script tira as tags de cada texto gerado (fica o texto que a tag mostra), corta em frases e procura cada frase no texto do PDF, ignorando maiúsculas, pontuação, quebras de linha e hifenização, e tratando "DM" como "GM". Cada frase que não apareceu foi lida ao lado do PDF. Depois das correções abaixo, as que ainda não aparecem são só da extração do PDF (quebra de página no meio da frase, "1½" extraído como "11/2", o travessão, o texto que `{@dice 10 + 2 + 2 + 5|19}` e `{@table …|depends on the armor's category}` mostram), conferidas uma a uma.

**Correções aplicadas (decisão 6).** 5.1, ações (p. 93–96 e 102):

- Cast a Spell: sai "See chapter 10 for the rules on spellcasting." (não está no SRD).
- Dodge: "(as explained in the appendix)" → "(as explained in appendix PH-A)".
- Don or Doff a Shield: sai "A shield can be donned or doffed as an action." (não está no SRD); entra a linha do Shield da tabela Donning and Doffing Armor ("Shield | 1 action | 1 action").
- Grapple: sai "You succeed automatically if the target is incapacitated." (errata do PHB); ", and it must be within your reach" → " and must be within your reach"; "a grapple check, a Strength (Athletics) check" → "a grapple check instead of an attack roll: a Strength (Athletics) check"; "(see the appendix)" → "(see appendix PH-A)"; "Moving a Grappled Target." → "Moving a Grappled Creature.".
- Hide: "following the rules in chapter 7 for hiding" → "following the rules for hiding"; sai "in the Player's Handbook".
- Opportunity Attack: a abertura do PHB ("everyone is constantly watching for enemies to drop their guard. You can rarely move heedlessly past your foes…") → a do SRD ("everyone is constantly watching for a chance to strike an enemy who is fleeing or passing by. Such a strike is called an opportunity attack."); "The attack interrupts the provoking creature's movement, occurring right before…" → "The attack occurs right before…".
- Ready: sai "(explained in chapter 10)"; sai "You have until the start of your next turn to use a readied action." (errata do PHB).
- Shove: sai a frase da errata, como no Grapple; "The target of your shove must be…, and it must be within your reach. You make…" → "The target must be… and must be within your reach. Instead of making an attack roll, you make…"; "If you succeed" → "If you win the contest".

5.2, ações e glossário (p. 176–191, e p. 92 para o escudo):

- Help: sai a `{@note}` "Additionally, the Help action may be used to stabilize a creature." (nota do 5etools).
- Hide: "conceal yourself" → "hide yourself".
- End Concentration: "You can end Concentration" → "The creator can end Concentration".
- Don or Doff a Shield: "A Shield can be donned or doffed as an action." → "Shield (Utilize Action to Don or Doff).".
- Carrying Capacity: "determines" → "determine".
- Challenge Rating: "The Dungeon Master's Guide provides guidance to the DM…" → "\"Gameplay Toolbox\" (\"Combat Encounters\") provides guidance to the GM…".
- Experience Points: "(XP) which are awarded by the Dungeon Master" → "(XP), which are awarded by the Game Master"; sai "The Dungeon Master's Guide provides guidance on awarding XP.".
- Hit Point Dice: "as explained in chapter 2" → "as explained in \"Character Creation.\"".
- Initiative: "The combat rules in chapter 1" → "The combat rules in \"Playing the Game\"".
- Spell: "described in chapter 7" → "described in \"Spells.\"".
- Stat Block: "Med ium" → "Medium"; "detailed in chapter 1" (duas vezes) → "detailed in \"Playing the Game.\""; "detailed in the Monster Manual" → "detailed in \"Monsters.\"".
- Unarmed Strike: "head-butt" → "headbutt".
- Player Character: `{@link player|https://coveryourtracks.eff.org}` (um link do 5etools) → "player".

Os estados (5.1 e 5.2) e as outras ações e verbetes bateram com o PDF sem correção.

**Diferenças que ficam**, de forma e não de regra:

- O 5etools escreve "DM" onde o SRD escreve "GM", como nos outros arquivos do `content/` (classes, itens, magias de 2024). Não é nome de livro; trocar só aqui deixaria os textos desiguais. Fica para uma decisão que valha para todo o conteúdo.
- As tags `{@book …|PHB|…}` que ficam (Attack, Hide no 5.1; Skill no 5.2) mostram o texto do SRD ("Making an Attack", "Unseen Attackers and Targets", "area of specialization"); só o destino da tag aponta para o livro, e ela ainda não é clicável.
- O SRD cita seções suas ("Playing the Game", "appendix PH-A") que o app ainda não tem.

## O que fica para os próximos PRs

- `{@variantrule}`, `{@action}` e `{@status}` clicáveis no `RulesText`, como `{@condition}` (#286).
- Uma tela de consulta do glossário.
- Sangrando no combate.
- Os sentidos, os perigos, as doenças e as armadilhas.
- Traduções pelo Weblate.

## Restrições globais

- Código e comentários em inglês; docs e nomes de teste em português (prática do projeto).
- Nada na ficha, na criação ou em `src/frontend/` muda.
- Depois de rodar o importador: `npm run content:index` e `npm run content:notice`. `content:saved-keys` não se aplica (só magias e itens).
- `i18n/pt/*.json` só é criado se não existir; nunca sobrescrito.

---

### Tarefa 1: schema e conversão

**Arquivos:**

- Criar: `shared/systems/dnd5e/content/rule.schema.ts` (os três tipos e o texto comum)
- Criar: `scripts/content/5etools-rules.ts`
- Teste: `scripts/content/5etools-rules.unit.test.ts`

- [x] **Passo 1: testes que falham:** id pelo nome com a etiqueta entre colchetes; o dado com `prompt_number` vira o texto do SRD; tempo das ações (`action`, `bonus`, `reaction`, `free`, `varies`, e para em outro); veja também só do mesmo livro (e para em livro que não seja o DMG); a frase da errata sai no 5.1 e o importador para se ela sumir; para em campo que não conhece; `isSrdRule` recusa o livro cruzado e o DMG.
- [x] **Passo 2:** o teste falha (módulo não existe).
- [x] **Passo 3:** escrever o schema e a conversão.
- [x] **Passo 4:** o teste passa e `npx tsc --noEmit` não reclama.

### Tarefa 2: importar, registrar e conferir os arquivos

**Arquivos:**

- Criar: `scripts/content/import-5etools-rules.ts`
- Modificar: `package.json` (`content:rules`), `scripts/content/notice.ts` (`rule`, `action`, `status` em `TYPE_NAME`), `content/dnd5e/srd-5.{1,2}/source.json` (tipos e créditos `5etools`/`en` e `rpg-world-community`/`pt`)
- Gerados: `rules.json` (5.2), `actions.json`, `statuses.json` e os `i18n/en` e `i18n/pt` (`{}`) das duas fontes, `src/backend/shared/content/content-index.generated.ts`, `NOTICE.md`
- Teste: `src/backend/shared/content/rules-content.unit.test.ts`

- [x] **Passo 1: testes pelo carregador:** contagens e locales dos três tipos; o veja também aponta para uma ação da mesma fonte; toda tag `{@variantrule}`, `{@action}` e `{@status}` dos textos das duas fontes acha a sua entrada (exceção: maestria de armas).
- [x] **Passo 2:** rodar `npm run content:rules`, depois `content:index` e `content:notice`. Saída: `Rules: SRD 5.2 115 rules, 17 actions, 3 statuses; SRD 5.1 0 rules, 19 actions, 2 statuses, from 5etools v2.38.0`.
- [x] **Passo 3:** os testes de `scripts/content`, `src/backend/shared/content`, `shared/content` e `shared/systems/dnd5e/content` passam.

### Tarefa 3: docs

- [x] Este plano e as linhas no `docs/INDEX.md` ("Regras do jogo" e tabela de planos).
