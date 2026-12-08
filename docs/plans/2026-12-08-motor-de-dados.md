# Motor de dados e regras de rolagem por edição (#363, etapa 1 de 8 do épico #362)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** **tarefas 1 a 6 feitas em 08/12** (branch `feat/motor-de-dados`, sem PR), sob a delegação da Rebeca de 08/12 ("Once the SRD data milestone is integrated and verified, begin #363 … without requesting another approval"). O marco de dados do SRD entrou na `main` com a #389 e a #386 e foi conferido lá no mesmo dia. Fonte de verdade: o [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), seções 1 a 4, e o aceite da #363. Decisões de arquitetura do desenho estão encerradas; este plano só decide o que o desenho deixou para a implementação (decisões de rotina do agente, que a dona pode rever no PR).

**Objetivo:** o motor genérico em `shared/dice/` (gramática fechada, partes com nome, dado sem viés, tipo e modo da rolagem, dado principal, vantagem, mínimo do d20, crítico, limites) e, em `shared/systems/dnd5e/`, as tags de D&D, os aliases de entrada e as regras por edição (meia proficiência, Talento Confiável, faixa de crítico, atributo do ataque, percepção passiva como função pura).

**Por quê:** todas as outras etapas (#364 a #367 e o bot) rolam por este motor e por estas regras. Ele vem primeiro, sozinho, sem rota, banco nem tela.

**Arquitetura:**

- `shared/dice/` é genérico: não sabe o que é D&D, tag, proficiência nem crítico no acerto. Recebe do sistema a lista de tags válidas, um `resolve(tag) → { value, label }`, o `critThreshold` e o pedido de mínimo do d20. Não importa nada de `@shared/systems/` (catraca).
- `shared/systems/dnd5e/dice/` (dentro do módulo do sistema, isento da catraca pela pasta `dnd5e`) fornece as tags canônicas, o `resolve` pela ficha e pela edição, os aliases localizados e o que cada regra da seção 4 soma.
- As regras de meia proficiência continuam onde estão (`class-progression.ts` e `calculations.ts`), agora por edição. Nada que a ficha mostra hoje muda: `getProficiencyBonus` e `calculatePassivePerception` ficam como estão, e a percepção passiva da edição entra como função nova, ainda sem uso na ficha.

**Tecnologia:** TypeScript, vitest, fast-check 4.11.0 (já em `devDependencies`), Stryker (`stryker.config.mjs`). Sem dependência nova.

## O que existe hoje (levantamento de 08/12, `origin/main`)

- **Proficiência:** `getProficiencyBonus(level)` em `shared/systems/dnd5e/calculations.ts:10`, igual nas duas edições. Usada no `CharacterHeader.tsx:145` e por `calculateSkillValue` / `calculateSavingThrow`.
- **Percepção passiva mostrada:** `calculatePassivePerception` (`calculations.ts:55`) = 10 + `calculateSkillValue`, sem meia proficiência. Chamada em `CombatStatsSection.tsx:71`, `VitalsBar.tsx:41`, `combat/domain/gm-row.ts:37` e `parties/domain/role-play-card.ts:41`. O campo salvo `passivePerception` (`types.ts:41`) não é o mostrado. **Nada disso muda nesta issue.**
- **Meia proficiência:** `HALF_PROFICIENCY_FEATURES` (`class-progression.ts:120-124`, só regra de 2014, chaveado pelo id) e `halfProficiencyAt(features, level)`; `getHalfProficiencyBonus` (`calculations.ts:19`). Hoje só os testes os chamam; nenhuma tela usa.
- **Edição:** `Edition = '2014' | '2024'` em `shared/systems/dnd5e/content/editions.ts`; ficha sem edição cai em 2014 (`editionSource`).
- **Ids das características no `classes.json`:** `jack-of-all-trades` (2 nas duas), `remarkable-athlete` (7, **só no 5.1**), `reliable-talent` (11 no 5.1, 7 no 5.2), `superior-critical` (15 nas duas). **Não existe `improved-critical`:** o Crítico Aprimorado está dentro da característica `champion` (nível 3) nas duas fontes, e o Atleta Extraordinário de 2024 também (texto em `i18n/en/classes.json`). Ver "Divergências com o desenho".
- **Itens:** propriedades por código (`F`, `T`, `V`, `A`, `R`, `L`, `H`, `2H`, `LD`, `S`), `range` e `damage.dice` no formato `1d6 + 1`. O schema não diz se a arma é corpo a corpo ou à distância (o dardo é `F`, `T` e tem `range`).
- **Testes:** `.unit.test.ts` ao lado do alvo; propriedades em `<arquivo>.property.unit.test.ts`, geradores em `test/helpers/dnd5e-arbitraries.ts`, semente fixa em `test/setup-unit.ts`. Catraca de imports: `system-boundary.unit.test.ts` + `system-boundary.allowlist.json` (só encolhe). Catraca de chaves salvas: `content/dnd5e/content.unit.test.ts` com `saved-content-keys.json`. Mutação: `stryker.config.mjs` (`mutate`) e `test/mutation-baseline.json`, conferido no CI por `npm run test:mutation:check`.
- **Nomes:** tudo `kebab-case.ts`, alias `@shared/*` → `shared/*`. Código e comentários em inglês; o plano em português.

## Decisões de implementação (Claude)

1. **Arquivos do motor:** `shared/dice/errors.ts`, `parse.ts`, `random.ts`, `roll.ts`, `index.ts`. Os geradores de fórmula para fast-check em `test/helpers/dice-arbitraries.ts`, separados dos de D&D, para o motor não depender do sistema nem nos testes.
2. **Erro tipado:** uma classe `DiceError` com `code` fechado (`'syntax' | 'empty' | 'too-long' | 'too-many-terms' | 'bad-faces' | 'bad-quantity' | 'number-out-of-range' | 'unknown-tag' | 'too-many-dice-in-term' | 'too-many-dice' | 'principal-die-required' | 'mode-not-allowed'`), a posição no texto quando houver e os números do limite. A tela e a rota traduzem pelo `code`; o motor não tem texto para a pessoa.
3. **Maiúsculas no dado:** `d` e `D` valem (`1D20` = `d20`, desenho seção 1). Um trecho `[n]d<faces>` é sempre dado, nunca tag; o resto em maiúsculas é tag. O motor só aceita tag em maiúsculas; minúsculas e traduções passam antes pelo parser do sistema (decisão 6).
4. **Limites conferidos duas vezes:** no parse (quantidade 1..100 por termo, 100 dados no total, 120 caracteres, 12 termos, números 0..999) e de novo depois de crítico e vantagem, com o mesmo `code` e um campo `after: 'critical' | 'advantage'`. A vantagem conta como +1 dado (o segundo d20).
5. **Gerador:** `RandomSource = { uint32(): number }`. O padrão usa `crypto.getRandomValues` (global no Node 20+ e no navegador, sem import de `node:crypto`). `rollDie(faces, source)` rejeita os valores `≥ floor(2^32 / faces) * faces` e tenta de novo. Os testes injetam uma fila de valores ou um gerador com semente.
6. **Aliases localizados:** em `shared/systems/dnd5e/dice/tag-aliases.ts`, uma tabela por idioma servido (`en`, `pt`), sem caixa: `DES`/`des` → `DEX`, `SAB` → `WIS`, `FOR` → `STR`, `INT` → `INT`, `CAR` → `CHA`, `prof` → `PROF`, `nível`/`nivel` → `LEVEL`. É dado de entrada, não texto de tela, por isso não vai para `messages/*.json`; o rótulo traduzido que a tela mostra continua vindo das mensagens, na #366. Um alias que colide com uma tag canônica de outro sentido é recusado por teste (ex.: `CON` é igual nos dois idiomas).
7. **Tags:** `STR DEX CON INT WIS CHA` (modificador), `PROF` (bônus de proficiência) e `LEVEL` (nível do personagem). O `resolve` devolve `{ value, label }` em que `label` é a chave da mensagem (`ability.DEX`), não o texto.
8. **Catraca das tags salvas:** `shared/systems/dnd5e/dice/saved-roll-tags.json`, uma lista de `{ tag, meaning }` (`meaning`: `ability-modifier:DEX`, `proficiency-bonus`, `character-level`). O teste falha se uma tag da lista sumir, mudar de sentido ou se uma tag nova não estiver na lista.
9. **Talento Confiável não vale na passiva:** a passiva não rola d20, e o texto das duas edições fala de "d20 roll". A função da passiva soma só modificador, proficiência, especialização e meia proficiência.
10. **Opção por regra:** as funções recebem `halfProficiency?: Record<ruleId, boolean>` com ligado por padrão, para a #366 e as mudanças de ficha passarem a opção sem mudar a assinatura. Nada lê ou grava `system_data.settings` nesta issue (fora do escopo da #363).
11. **Avisos de "não aplicado":** as regras devolvem códigos (`{ code: 'remarkable-athlete-advantage' }`, `{ code: 'jack-of-all-trades-initiative' }`), sem texto e sem ler condições. Quem monta a soma e a resposta é a #364.
12. **Dano mínimo 0:** a função `displayTotal(type, total)` do sistema corta o dano em 0 e deixa os testes e a fórmula livre negativos (desenho seção 1); o motor devolve a soma inteira.

## Divergências com o desenho (decididas assim; revisáveis no PR)

- **`improved-critical` não existe no `classes.json`.** O desenho diz "Níveis conferidos em `classes.json` de cada fonte (`improved-critical` 3, `superior-critical` 15)", mas o Crítico Aprimorado é o texto da característica `champion` (nível 3). Proposta: a faixa 19–20 vem da subclasse `champion` a partir do nível 3, e 18–20 de `superior-critical`; o mesmo `champion` nível 3 de 2024 dispara o aviso do Atleta Extraordinário. Um teste prende os ids e níveis no conteúdo, para uma reimportação que separe a característica quebrar o teste e não a regra.
- **O Campeão de 2024 não soma nada.** O aceite da issue diz "Bardo, Campeão e Ladino somam o que a tabela da seção 4 diz, nas duas edições"; a tabela diz para o Atleta 2024 "Não é meia proficiência: dá vantagem…", e o desenho (seção 4, F12) manda avisar "vantagem não aplicada". Aqui o teste prova que soma 0 e devolve o código do aviso; o texto do aviso é da #364.
- **Iniciativa.** A tabela da seção 4 põe a iniciativa entre os testes do Pau para Toda Obra de 2014, mas a seção 8 (R3) diz que a iniciativa é a salva, sem somar nada, só com o aviso. Os testes de "iniciativa, 2014 e 2024" da issue provam: nenhuma soma nas duas, aviso só em 2014.
- **Faixa de crítico e roll types.** A issue lista no escopo "atributo do ataque", não a faixa de crítico nem os tipos `check/save/attack/damage/free`, mas os dois estão nas seções 1 e 4 do desenho, que a issue cita como fonte. Entram aqui (Tasks 3 e 5).

## Fora desta issue

- Rota `POST /api/rolls`, autorização, evento da mesa, condições, avisos montados em texto (#364).
- Migration, `equipped`, geração de ações e o que diz se a arma é corpo a corpo ou à distância (#365).
- Telas, aba Batalha, histórico, textos em `messages/` (#366).
- Trocar a percepção passiva mostrada e a opção `system_data.settings.halfProficiency` (vão juntas, com as mudanças de ficha, decisão da dona de 05/12).

## Aceite da #363 → tarefa

| Aceite                                                                                                       | Tarefa                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `shared/dice/` não importa `@shared/systems/dnd5e` (catraca `system-boundary.unit.test.ts`)                  | Task 1 (teste próprio) e todas as outras (catraca roda no CI)                 |
| Fórmula fora da gramática ou dos limites (inclusive depois de crítico e vantagem) é recusada com erro tipado | Task 1 (gramática e limites no parse) e Task 3 (limites depois)               |
| Tag desconhecida é recusada, nunca vale 0; catraca das tags salvas existe                                    | Task 2 (motor recusa) e Task 4 (tags de D&D, aliases, catraca)                |
| Bardo, Campeão e Ladino somam o que a tabela da seção 4 diz, nas duas edições                                | Task 5                                                                        |
| A função da percepção passiva segue a regra da edição; a ficha ainda não a usa                               | Task 5 (função e teste de que a ficha segue com `calculatePassivePerception`) |
| Testes: parser, transformações, limites; gerador injetado; rejeição sem viés; fast-check; por edição         | Tasks 1, 2, 3 e 5                                                             |

## Tarefas

A issue é um PR (regra do épico); as tarefas são commits dentro dele, cada uma com os testes primeiro (TDD).

### Task 1: gramática, parser e limites do texto (`shared/dice/parse.ts`)

- [x] `errors.ts`: `DiceError` e o tipo `DiceErrorCode` (decisão 2).
- [x] Teste primeiro (`parse.unit.test.ts`): aceita `d20`, `1d20`, `1D20` (mesmo nó), `-1d4 + 3`, `2d6 + DEX + 2`, espaços em qualquer lugar; recusa parênteses, `*`, `/`, `!`, `r`, `kh`, faces fora de `2 3 4 6 8 10 12 20 100`, quantidade 0 ou 101, número 1000, tag em minúscula, dois operadores seguidos, operador no fim, texto vazio, 121 caracteres, 13 termos, 101 dados no total. Cada recusa confere o `code`, nunca só "lança".
- [x] `parse(text, { tags })` → `Formula` (lista de termos com sinal: `{ kind: 'dice', count, faces }`, `{ kind: 'number', value }`, `{ kind: 'tag', tag }`). Tag fora de `tags` → `unknown-tag` já no parse (decisão do desenho, F7: nunca vale 0).
- [x] `principalDie(formula)`: o único nó `count 1, faces 20, sinal +`; 0 ou 2+ desses → `null` (desenho seção 1, M3).
- [x] `format(formula)`: texto canônico (`1d20 + DEX + 2`), para salvar.
- [x] Propriedades (`parse.property.unit.test.ts`, com `test/helpers/dice-arbitraries.ts`): `parse(format(f))` é igual a `f` para toda fórmula válida; nenhum texto arbitrário (`fc.string()`) faz o parser lançar outra coisa que `DiceError`; toda fórmula aceita respeita os limites.
- [x] Catraca: em `system-boundary.unit.test.ts`, um caso que exige que nenhum arquivo de `shared/dice/` importe `@shared/systems/` (qualquer sistema), e que nenhum entre na allowlist. Hoje a catraca geral já reprovaria um import novo; o caso próprio deixa a regra do desenho escrita e impede que alguém a "resolva" pela allowlist.

- Na execução: a linha do plano na tabela de planos do `docs/INDEX.md` entrou já no commit da Task 1, porque o gancho de commit roda o `docs-index.unit.test.ts`, que reprova plano fora do índice. `principalDie` devolve o índice do termo na fórmula (não o nó), para a avaliação saber qual termo trocar. Como os espaços são ignorados em qualquer lugar (desenho), `d20 2` é `d202` e cai em `bad-faces`, não em erro de sintaxe; a quantidade acima de 100 já no parse usa `too-many-dice-in-term` (o mesmo código de depois do crítico, decisão 4) e `bad-quantity` fica para 0.

### Task 2: dado sem viés e avaliação com partes (`shared/dice/random.ts`, `roll.ts`)

- [x] Teste primeiro (`random.unit.test.ts`), com fonte injetada: `rollDie(6, fila)` com o primeiro valor acima do limite de rejeição consome o segundo; valores no limite exato; `faces` 2 e 100; o padrão chama `crypto.getRandomValues` (espionado).
- [x] Distribuição: com um gerador de semente fixa (xorshift no próprio teste), 60 000 rolagens de d6, d20 e d100 passam num qui-quadrado com limiar folgado. Determinístico, sem risco de falhar por acaso no CI.
- [x] `evaluate(formula, { resolve, random })` → `RollResult`: cada parte com nome e origem (`{ kind: 'dice', faces, rolls[], subtotal }`, `{ kind: 'tag', tag, label, value }`, `{ kind: 'number', value }`), sinal, `total`. Sem corte de negativo (`1d4 - 3` pode dar −2).
- [x] `resolve` que lança ou devolve não-número → `DiceError('unknown-tag')`; nunca soma 0.
- [x] Propriedades (`roll.property.unit.test.ts`): o total é a soma das partes com sinal; cada dado fica em `1..faces`; mínimo e máximo da fórmula limitam o total.

- Na execução: as fontes de teste (fila de valores, fila por face e o xorshift com semente) ficam em `test/helpers/dice-random.ts`. O teste de distribuição usa o percentil 99,9 do qui-quadrado e prova também que um d6 viciado reprova no mesmo limiar. Uma fonte que devolve algo fora de um inteiro de 32 bits lança `RangeError` (é defeito de quem injeta, não fórmula ruim).

### Task 3: tipo, modo, dado principal e transformações (`shared/dice/roll.ts`)

- [x] `RollType = 'check' | 'save' | 'attack' | 'damage' | 'free'` e `RollMode = 'normal' | 'advantage' | 'disadvantage' | 'critical'`, com a tabela da seção 1 ("Tipo da rolagem"): `check/save/attack` exigem exatamente um dado principal e aceitam `normal/advantage/disadvantage`; `damage` aceita `normal/critical` e trata um d20 como dado de dano; `free` aceita vantagem só com um dado principal, nunca `critical`. Fora disso, `mode-not-allowed` ou `principal-die-required`, **sem rolar** (teste: a fonte injetada não é consumida).
- [x] Teste primeiro, com fila injetada: vantagem pega o maior e desvantagem o menor, com os dois d20 nas partes e o que vale marcado; nada mais muda.
- [x] Mínimo do d20 (`minPrincipal?: { value: 10, reason }`): só no dado principal, depois de vantagem ou desvantagem; o d20 que vale de 9 ou menos vira 10, e a parte guarda `7→10` e o motivo. Nunca se aplica a `damage` nem a outro d20.
- [x] Crítico: só `damage`; dobra a quantidade de todos os termos de dado; números e tags não dobram.
- [x] Marcadores: 20 e 1 naturais só no dado principal (o que vale); `critThreshold` (padrão 20) marca `critical: true` no ataque quando o d20 que vale é ≥ a faixa; o 1 continua só marcador.
- [x] Limites depois das transformações: `60d6` de dano vira 120 no crítico → `too-many-dice-in-term` com `after: 'critical'`; uma fórmula de 100 dados com vantagem → `too-many-dice` com `after: 'advantage'`. Teste de cada um.
- [x] Propriedades: com vantagem, o valor que vale é ≥ cada um dos dois e com desvantagem ≤; o crítico de dano nunca muda números nem tags e dobra exatamente a contagem de dados; com mínimo, o principal nunca fica abaixo de 10.

- Na execução: os marcadores ficam em `RollResult.markers` (`natural20`, `natural1`, `critical`), só quando há dado principal e o tipo não é `damage`; comparam o d20 natural que vale, antes do mínimo (um 1 que o Talento Confiável sobe para 10 continua marcado como 1). A parte do dado principal leva `principal: { kept, natural, minimum? }`, com `kept` o índice em `rolls` do d20 que vale. Vantagem ou desvantagem na fórmula livre sem dado principal é `principal-die-required`. Um `critThreshold` fora de 2..20 lança `RangeError` (defeito de quem chama, como a fonte de aleatoriedade). A ordem da validação é modo, dado principal, limites depois da transformação, tags; só então rola.

### Task 4: tags de D&D e aliases (`shared/systems/dnd5e/dice/`)

- [x] `tags.ts`: `ROLL_TAGS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'PROF', 'LEVEL']` e `resolveTag(sheet)(tag)` → `{ value, label }` pelos atributos da ficha, `getProficiencyBonus(level)` e o nível. Teste com uma ficha de exemplo.
- [x] `tag-aliases.ts` e `toCanonical(text, locale)`: troca os aliases (decisão 6) e as tags canônicas em qualquer caixa por maiúsculas, sem mexer em `d`/`D` dos dados; devolve o texto canônico que vai ser salvo e mandado ao servidor. Teste: `d20 + prof + des` (pt) → `d20 + PROF + DEX`; um alias desconhecido segue como está e o motor o recusa como `unknown-tag` (nunca vira 0).
- [x] `parseFormula(text, locale)` do sistema = `toCanonical` + `parse` com `ROLL_TAGS`, e `SavedFormula = { v: 1, formula }` com o texto canônico (desenho: "toda fórmula salva leva `v: 1`"). Uma `v` desconhecida é recusada.
- [x] Catraca (`tags.unit.test.ts` + `saved-roll-tags.json`, decisão 8): nenhuma tag some, nenhuma muda de sentido, nenhuma nova fica fora da lista.
- [x] O motor recebe as tags só por parâmetro: o teste da Task 1 continua passando sem nenhum import novo em `shared/dice/`.

- Na execução: os rótulos das tags são chaves que já existem nas mensagens (`attributes.DEX`, `characterHeader.proficiencyBonus`, `characterHeader.level`), não `ability.DEX` (que não existe); um teste confere que cada rótulo é chave em `en` e `pt`, e a #366 pode trocar por chaves próprias. Para a tag desconhecida chegar ao motor como `unknown-tag` (e não como erro de sintaxe por estar em minúscula), `toCanonical` põe em maiúsculas toda palavra que não é alias nem o `d` de um dado (`sab` em `en` vira `SAB` e é recusada com a tag no erro). A tabela de `en` fica vazia: as tags canônicas já são os nomes em inglês. A versão desconhecida de uma fórmula salva usa um código novo do `DiceError`, `unknown-version`, para a rota traduzir pelo mesmo erro tipado; a decisão 2 não tinha código para isso. A fórmula salva é lida só com as tags canônicas (`readSavedFormula`), sem aliases. `SavedFormula` não é exportado ainda (o knip reprova export sem uso); a #365 exporta quando usar.

### Task 5: regras por edição e percepção passiva (`shared/systems/dnd5e/`)

- [x] `class-progression.ts`: `HALF_PROFICIENCY_FEATURES` passa a ser por edição, `Record<Edition, Record<featureId, HalfProficiency>>`, com `appliesTo: 'any-check' | 'skill-check'` e `abilities`:
  - 2014: `jack-of-all-trades` (`any-check`, para baixo), `remarkable-athlete` (`any-check`, para cima, FOR/DES/CON).
  - 2024: `jack-of-all-trades` (`skill-check`, para baixo). Sem Atleta.
  - `halfProficiencyAt(features, level, edition)` devolve **as** regras que valem (lista), para o "vale a maior" ficar numa função só. Os testes de hoje (`class-progression.unit.test.ts:286-308`) ganham a edição, e os de 2014 continuam com os mesmos números.
- [x] `shared/systems/dnd5e/dice/check-rules.ts`: `checkBonus({ kind, ability, skill?, tool?, edition, level, features, proficient, expertise, halfProficiency? })` com `kind: 'skill' | 'ability' | 'tool' | 'save' | 'initiative'`, que devolve as partes intrínsecas com nome (atributo, proficiência ou especialização, meia proficiência com o id da regra), o `minPrincipal` do Talento Confiável e os avisos (decisão 11). Regras:
  - meia proficiência nunca em salvaguarda nem em teste que já soma proficiência; duas valendo, vale a maior (Bardo multiclasse Campeão em 2014, testado com features combinadas);
  - Jack 2014 em perícia sem proficiência, atributo puro e ferramenta sem proficiência; Jack 2024 só em perícia sem proficiência (não em atributo puro nem ferramenta);
  - Atleta 2014 em teste de FOR/DES/CON sem proficiência, arredondando para cima; Campeão 2024 nível 3+: nada somado e aviso `remarkable-athlete-advantage` na iniciativa e no Atletismo;
  - Talento Confiável 2014 (nível 11) em teste com proficiência (perícia ou ferramenta); 2024 (nível 7) em teste que usa proficiência de perícia ou ferramenta; nunca em salvaguarda, atributo puro sem proficiência ou iniciativa;
  - iniciativa: sem partes novas (R3: a salva), aviso `jack-of-all-trades-initiative` quando o Jack 2014 valeria.
  - Edição ausente = 2014 (`editionSource`), testado.
- [x] Tabela de testes (`check-rules.unit.test.ts`): Bardo, Campeão, Ladino e uma classe sem regra × perícia, atributo puro, ferramenta, salvaguarda, iniciativa × 2014 e 2024 × níveis antes e no limiar (Bardo 1/2, Campeão 2014 6/7, Campeão 2024 2/3, Ladino 2014 10/11, Ladino 2024 6/7), com as features lidas do `classes.json` de cada fonte, como faz `class-progression.unit.test.ts`. Mais o teste dos ids e níveis no conteúdo (divergência do `improved-critical`).
- [x] `critThreshold({ edition, level, features })`: 20; 19 com `champion` nível 3+; 18 com `superior-critical` nível 15+; vale a menor. Testes de Campeão 3 e 15 nas duas edições, personagem sem Campeão (20). Para quem a faixa vale (armas e Ataque Desarmado, não a fórmula livre) é decisão de quem chama: #364 e #365.
- [x] `attackAbility({ properties, form, choice, attributes })`: acuidade usa o maior entre FOR e DES, ou o escolhido (`'auto' | 'STR' | 'DEX'`); `ranged` usa DES; arremesso sem acuidade usa FOR, também arremessado. `form: 'melee' | 'ranged' | 'thrown'` vem de quem chama, porque o item não diz se a arma é corpo a corpo ou à distância (risco para a #365, abaixo).
- [x] `passive-perception.ts`: `passivePerception({ edition, level, features, wis, proficient, expertise, halfProficiency? })` = 10 + o `checkBonus` de Percepção, com meia proficiência e sem Talento Confiável (decisão 9). Testes: Bardo 2014 e 2024 sem proficiência em Percepção ganha o `(+½)`, Campeão não (Percepção é SAB), Ladino com especialização igual ao de hoje.
- [x] Prova de que a ficha não mudou: `calculatePassivePerception` e `getProficiencyBonus` sem diff, e um teste que confere que `CombatStatsSection`, `VitalsBar`, `gm-row` e `role-play-card` ainda importam `calculatePassivePerception` (ou, mais simples, um teste de propriedade dizendo que a função nova é igual à antiga para toda ficha sem meia proficiência).
- [x] `displayTotal(type, total)` (decisão 12) com teste.

- Na execução: `checkBonus` recebe uma união por `kind` (com o valor do atributo em `score`, que a assinatura do plano não tinha e a parte do atributo precisa); a perícia acha o atributo no `SKILLS_CATALOG` e aceita outro por `ability`. A iniciativa devolve uma parte só, `{ source: 'initiative', value }`, com a iniciativa salva (R3). Além do aviso `jack-of-all-trades-initiative`, o Atleta Extraordinário de 2014 também valeria na iniciativa (é teste de DES), então ganhou o aviso `remarkable-athlete-initiative`, pela regra "nada não aplicado fica implícito"; quando as duas valeriam, avisa só a maior, como na soma. `critThreshold` recebe só `{ level, features }`: as duas edições têm os mesmos ids, níveis e faixas, e os testes passam pelo conteúdo de cada fonte. `attackAbility` empata acuidade em FOR (mesmo valor) e ignora a escolha numa arma sem acuidade. `getHalfProficiencyBonus` e `calculatePassivePerception` ficaram sem diff; a prova de que a ficha não mudou é o teste de propriedade (função nova = antiga sem meia proficiência) mais um teste que confere que as quatro telas e domínios ainda chamam `calculatePassivePerception`. Arquivos: `check-rules.ts`, `attack-rules.ts`, `passive-perception.ts`, `display-total.ts`, com um teste de propriedade de `checkBonus`.

### Task 6: mutação, docs e conferência

- [x] `stryker.config.mjs`: `mutate` ganha `shared/dice/**/*.ts` e `shared/systems/dnd5e/dice/**/*.ts`; `npm run test:mutation:baseline` registra os módulos novos em `test/mutation-baseline.json`. Mutantes sobreviventes em `parse.ts` e `roll.ts` viram teste, não exceção.
- [x] `docs/INDEX.md`: este plano na tabela de planos (o `docs-index.unit.test.ts` reprova plano fora do índice), e uma linha em "Regras do jogo" apontando `shared/dice/` e `shared/systems/dnd5e/dice/`.
- [x] `.agents/rules/MAP_AND_STRUCTURE.md`: `shared/dice/` na seção 3, com a regra "não importa sistema".
- [x] `npm run lint`, `npm run test:unit`, `npx tsc --noEmit`; nada de tela para "conferir no app" nesta etapa, então o PR diz isso e mostra os testes.

- Na execução: a primeira rodada só dos módulos novos (`npx stryker run -m ...`) deixou 44 mutantes vivos; viraram teste (detalhes de cada recusa, empate na vantagem, `resolve` que devolve `undefined`, 100 dados sem vantagem, a mensagem do `DiceError`, uma tag com Z) ou sumiram com código mais simples sem mudar comportamento (o operador no fim já cai no erro de sintaxe do laço; o dado principal compara o texto do termo com `1d20`; o crítico passa um fator para `checkDiceLimits`; `toCanonical` só protege o `d` minúsculo). Ficou um mutante equivalente em `parse.ts` (o valor padrão `''` de `isDigit`: qualquer texto que não é dígito dá o mesmo resultado) e cinco equivalentes em `check-rules.ts` (condições que o tipo já garante). `npm run test:mutation:baseline` completo: 92,4% no total; `roll.ts` 100%, `parse.ts` 99,59%, os módulos de `shared/systems/dnd5e/dice/` 100% menos `check-rules.ts` (96,21%). A linha do plano no índice já tinha entrado na Task 1.

## Riscos para as próximas etapas

- **Corpo a corpo ou à distância:** o `items.json` não tem esse campo (o dardo tem `F`, `T` e `range`). A #365 precisa decidir de onde vem a forma de uso (código de tipo do 5etools no importador, ou lista no sistema); `attackAbility` já recebe a forma pronta.
- **Formato do dano dos itens:** `damage.dice` vem como `1d6 + 1`; o parser aceita esse texto como está, e um teste da Task 4 roda o `damage.dice` e o `versatile` de todas as armas das duas fontes pelo parser, para a #365 não achar surpresa.

## Ordem do resto do épico e o que cada uma usa da #363

| Ordem | Issue | Depende de                          | Usa da #363                                                                                                                                                                                           |
| ----- | ----- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2     | #364  | #363                                | `evaluate` com tipo e modo; `parseFormula` (livre); `checkBonus` para `save:`, `skill:`, `check:` e `initiative`; avisos por código; `displayTotal`; `DiceError` → 400 tipado; o gerador de `crypto`. |
| 3     | #365  | #363 (pode correr junto com a #364) | `parseFormula`/`SavedFormula` com `v: 1` para validar ao salvar; `principalDie`; `ROLL_TAGS` e a catraca; `attackAbility`; `critThreshold`; limites depois do crítico na validação do dano.           |
| 4     | #366  | #364 e #365                         | Só pela rota; no cliente, `toCanonical` e `parseFormula` para a entrada localizada e a validação antes de mandar; `evaluate` com os valores da tela para a rolagem local e o `/demo`.                 |
| 5     | #367  | #364 e #366                         | O `RollResult` (total) para o recibo; o rolador livre do mestre por `parseFormula`.                                                                                                                   |
| 6     | #368  | nenhuma técnica                     | Nada.                                                                                                                                                                                                 |
| 7     | #369  | #368                                | Nada direto (o desenho de segurança cita a rota da #364).                                                                                                                                             |
| 8     | #370  | #364, #368 e #369 aprovada          | Indireto: `/roll` usa `parseFormula` com o `locale` da interação; `/check` usa os mesmos casos de uso da #364.                                                                                        |

A troca da percepção passiva mostrada e a opção `halfProficiency` não têm issue no épico: entram com as mudanças de ficha (decisão da dona, 05/12) e usam `passivePerception` e `checkBonus` desta issue.

## Revisão independente (08/12)

Sem bug no motor nem nas regras. Corrigido depois da revisão: o aviso do Atleta 2024 só vale no Atletismo feito com FOR; `toCanonical` normaliza o texto em NFC e usa os aliases do idioma base (`pt-BR` → `pt`); o `count` da parte do d20 principal com vantagem está documentado (1, com 2 `rolls`); teste do Atleta 2014 em CON. O `level` das regras é o nível da classe única da ficha: uma ficha multiclasse futura tem de passar as características de cada classe já filtradas pelo nível daquela classe (documentado em `RuleContext`).
