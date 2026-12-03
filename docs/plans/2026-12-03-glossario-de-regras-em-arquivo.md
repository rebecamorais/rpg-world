# Glossário de regras, ações e estados em arquivo (#286, parte 1)

> **Para agentes:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** em revisão. Só os dados; a ficha e as telas ficam para depois, quando todo o conteúdo do SRD estiver em arquivo (decisão da Rebeca, 30/11).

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
6. **Duas correções sobre o 5etools, conferidas no PDF:** no 5.1, Grapple e Shove perdem a frase "You succeed automatically if the target is incapacitated.", que vem da errata do PHB e não está no SRD 5.1 (p. 95–96). Se o 5etools tirar a frase, o importador para. E a tabela de Carrying Capacity (5.2) trocava o número por um campo de digitar do 5etools (`{@dice #$prompt_number…$# × 7.5|Str. × 7.5}`); fica o texto que o SRD imprime, `Str. × 7.5`.
7. **O importador para em campo que não conhece**, como os outros.
8. **Textos:** nome e descrição, com as tags do 5etools, como as condições. Em `pt` os arquivos nascem vazios (`{}`); as traduções vêm pelo Weblate.

## Conferência no PDF

Textos extraídos dos PDFs oficiais (`SRD_CC_v5.2.1.pdf` e `SRD5.1-CCBY4.0.pdf`). Em vez de só uma amostra, cada frase dos textos do 5etools (sem as tags) foi procurada no texto do PDF, ignorando maiúsculas, pontuação e quebras de linha: 693 frases no 5.2 e 264 no 5.1.

**Lista de verbetes do Glossário (5.2.1, p. 176–191).** Os 115 nomes do `rules.json` aparecem todos como título de verbete. O glossário do PDF também tem: as 12 ações marcadas `[Action]` (Attack, Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study, Utilize), as 15 condições `[Condition]` (já em `conditions.json`), Bloodied e Concentration (estados), Surprise (o estado Surprised do 5etools), Opportunity Attacks (a ação Opportunity Attack), os 4 sentidos e os 5 perigos `[Hazard]` (fora do escopo). Nenhum outro verbete ficou de fora.

**Ações do 5.2.** As 12 `[Action]` do glossário e da tabela Actions (p. 9–10) batem com o 5etools. As outras 5 que o 5etools marca como SRD não são verbetes `[Action]`, mas o texto está no SRD: Opportunity Attack (verbete Opportunity Attacks), End Concentration (verbete Concentration), Escape a Grapple (Grappled, "Ending a Grapple"), Two-Weapon Fighting (propriedade Light, p. 89) e Don or Doff a Shield (tabela de armaduras: "Shield (Utilize Action to Don or Doff)"; o 5etools escreve "as an action").

**Ações do 5.1** ("Actions in Combat", p. 93–94, e o resto do capítulo de combate): as 10 da seção (Attack, Cast a Spell, Dash, Disengage, Dodge, Help, Hide, Ready, Search, Use an Object) mais Opportunity Attack, Two-Weapon Fighting, Grapple, Escape a Grapple, Shove ("Contests in Combat"), Stabilize a Creature, Other Activity ("Other Activity on Your Turn"), End Concentration (Concentration, p. 102) e Don or Doff a Shield ("Getting Into and Out of Armor").

**Textos conferidos um a um**, todos iguais ao PDF salvo as diferenças abaixo: Bloodied, Heroic Inspiration, Emanation [Area of Effect], Carrying Capacity (com a correção da decisão 6), Concentration (5.1 e 5.2), Surprised (5.1 e 5.2), Passive Perception, Dash, Help, Influence, Opportunity Attack, Grapple e Shove (5.1).

**Diferenças que ficam**, de forma e não de regra:

- O 5etools escreve "DM" e "Dungeon Master" onde o SRD escreve "GM" (as magias de 2024 já são assim).
- Remissões ao livro em vez do SRD: `{@book chapter 2|XPHB|2}`, "see the appendix", "in the Player's Handbook", "Dungeon Master's Guide", "Monster Manual".
- 5.2: Hide diz "conceal yourself" (SRD: "hide yourself"); Carrying Capacity "determines … lift or push" (SRD: "determine … lift, or push"); Don or Doff a Shield "as an action" (SRD: "Utilize Action"); End Concentration em segunda pessoa.
- 5.1: Opportunity Attack tem a redação do PHB ("everyone is constantly watching for enemies to drop their guard… The attack interrupts the provoking creature's movement"), com a mesma regra do SRD.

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

- [x] **Passo 1: testes que falham:** id pelo nome com a etiqueta entre colchetes; o dado com `prompt_number` vira o texto do SRD; tempo das ações (`action`, `bonus`, `reaction`, `free`, `varies`, e para em outro); veja também só do mesmo livro; a frase da errata sai no 5.1 e o importador para se ela sumir; para em campo que não conhece; `isSrdRule` recusa o livro cruzado e o DMG.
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
