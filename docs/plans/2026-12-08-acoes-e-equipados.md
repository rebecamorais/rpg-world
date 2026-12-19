# Itens equipados e ações com fórmula (#365, etapa 3 de 8 do épico #362)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** tarefas 1 a 6 feitas em 08/12 (branch `feat/acoes-e-equipados`, sem PR), sob a aprovação do épico #362 e do desenho pela dona. Fonte de verdade: o [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), seções 5 e 6 (e 1 a 4 para o motor, já na `main` pela #363), e o aceite da #365. As decisões de arquitetura do desenho estão encerradas; este plano só decide o que o desenho deixou para a implementação (decisões do Claude, que a dona pode rever no PR).

**Objetivo:** o estado "equipado" nas pilhas da mochila (migration só de adição) e as ações: geradas das armas equipadas, com id estável, e salvas pela pessoa em `system_data.actions`, validadas no servidor pelo motor de dados, com o ciclo de vida das tabelas das seções 5 e 6. Edição na Mochila.

**Por quê:** a aba Batalha (#366) e a rota de rolagem (#364) rolam as ações; elas precisam existir, sobreviver a salvar a ficha e ser recusadas quando a fórmula é inválida.

**Fora desta issue:** aba Batalha (#366), rolar (#364), CA automática (FICHA-12), slots, tela para mover itens entre lugares (não existe hoje; a função do banco fica pronta).

## O que existe hoje (levantamento de 08/12, `origin/main`)

- **Mochila:** `containers` e `inventory_items` (`20261102201453_inventory.sql`), `UNIQUE (container_id, item_ref)`, RLS por `private.can_write_container`. Mover é trocar `container_id` (o plano da mochila diz isso), mas o app não tem tela nem função para mover; não há função para juntar pilhas nem para mover parte de uma pilha.
- **Desfazer:** a tela chama `add_inventory_item_once(container, ref, quantity, key)` (`20261115131834_concurrent_writes.sql`), que soma numa pilha que já existe.
- **Duplicar:** `duplicate_character` (`inventory.sql`, seção 6) copia `item_ref` e `quantity`.
- **Ficha:** `system_data` passa pelo `dnd5eSheetMapper` e pelo `toJSON` da entidade; uma chave que o mapper não lê **some** no próximo salvar (achado da #304 no teste de ida e volta). Por isso `actions`, `hiddenActions` e `settings` precisam entrar no mapper e na entidade.
- **Salvar a ficha:** o rascunho vai pela barra de salvar com a `revision`; `saveNow` salva sem revisão e, num campo do rascunho, faz o próximo Salvar dar conflito (409).
- **Itens:** o `items.json` não diz se a arma é simples ou marcial nem se é corpo a corpo ou à distância (risco anotado no plano do motor). A proficiência em arma é por categoria (`simple`, `martial`, `martial-light`, `martial-finesse-light`) ou pelo id da arma (`effectiveProficiencies`).
- **Motor (#363):** `parseFormula`, `saveFormula`/`readSavedFormula` (`v: 1`), `principalDie`, `checkDiceLimits` (com fator 2 para o crítico), `attackAbility`, `ROLL_TAGS`.

## Decisões de implementação (Claude)

1. **Migration** `20261208120000_inventory_equipped.sql`, idempotente (pode rodar duas vezes, para o teste que roda a migration de novo numa transação desfeita):
   - `ADD COLUMN IF NOT EXISTS equipped boolean NOT NULL DEFAULT false`. Com padrão constante o Postgres (11+) não reescreve a tabela: as linhas que existem leem `false` sem `UPDATE`.
   - Um gatilho `BEFORE INSERT OR UPDATE OF container_id, equipped` (`private.keep_equipped_with_owner`) garante as regras em qualquer caminho, inclusive um `UPDATE` direto de `container_id`: no baú da mesa nunca fica `true`; ao trocar de dono (outro personagem ou o baú), vira `false`. Dentro do mesmo personagem, mantém.
   - `add_inventory_item_once(uuid, text, integer, uuid, boolean)`: versão nova, com `p_equipped` **obrigatório**, ao lado da de quatro parâmetros (que fica igual, para o app publicado). Obrigatório e não `DEFAULT`, para o PostgREST não achar duas funções candidatas quando o app velho chama com quatro argumentos. Numa pilha que já existe, `equipped` fica `true` se qualquer uma estava (o mesmo personagem; o gatilho cuida do baú).
   - `move_inventory_item(p_owner_id, p_item_id, p_container_id, p_quantity, p_key)`: mover a pilha inteira ou parte dela, juntando com a pilha do mesmo item no destino. Implementa as linhas de mover e juntar da tabela da seção 5. Fica sem tela nesta issue (a tela de mover não existe); o teste de integração é o uso.
   - Juntar pilhas, ao pé da letra do desenho: `true` só se o destino é do mesmo personagem e qualquer uma das duas estava equipada; senão `false`, também a pilha do destino que já estava equipada noutro personagem (ver "Para a dona").
   - Mover mais do que cabe (a soma passaria de 9999) é recusado (`item_quantity_limit`), em vez de cortar como o `add_inventory_item`: mover não pode perder itens.
   - `duplicate_character` passa a copiar `equipped` (`CREATE OR REPLACE`, mesma assinatura).
   - Grants iguais às funções vizinhas (`REVOKE ... FROM PUBLIC, anon`; `GRANT EXECUTE ... TO authenticated, service_role`); o gatilho é `SECURITY DEFINER` com `search_path = ''` e sem `EXECUTE` para ninguém, como os outros gatilhos.
2. **Equipar pela API:** `PATCH /api/characters/:id/inventory/items/:itemId` aceita também `{ equipped }`. O caso de uso recusa item que não é arma, armadura ou escudo (`character_error_item_not_equippable`, 400) e item desconhecido no catálogo. O desfazer manda `equipped` junto (`POST .../items` com `equipped?`), pela função nova. O baú da mesa não muda.
3. **Ações em `shared/systems/dnd5e/actions/`** (dentro do sistema; a catraca não muda):
   - `action-ids.ts`: `generatedActionId(itemRef, form)` e `parseGeneratedActionId`, com `form` `melee | ranged | thrown`.
   - `weapon-bases.ts`: a tabela das armas do SRD com dano (as 59 do 5.1 e as 61 do 5.2): categoria (`simple`/`martial`) e arma base (a Lâmina Solar é uma espada longa). Um teste falha se uma arma com dano das duas fontes ficar fora da tabela. Arma à distância: tem `A` (munição) ou é o dardo (arma simples à distância, sem munição, com acuidade e arremesso); desde 16/12 (#419) a própria tabela diz corpo a corpo ou à distância, e a exceção do dardo saiu. Tabela no sistema em vez de campo novo no importador: o importador do 5etools tem `SRD_FIXES` e um campo novo mexeria em todos os `items.json`, para um dado que é pequeno e fixo.
   - `generated-actions.ts`: `generateActions(item, { weaponProficiencies, attributes })` → as ações de uma arma (uma por forma, versátil como segunda linha de dano do `melee`), `PROF` só com proficiência (categoria, arma base, `martial-light`, `martial-finesse-light`), atributo por `attackAbility` (acuidade com `ability: 'auto'`; as armas de monge da ficha de Monge também, pelas Artes Marciais: em 2014 a espada curta e as armas simples corpo a corpo sem duas mãos nem pesada, em 2024 as simples corpo a corpo e as marciais corpo a corpo leves; a armadura e o escudo, que tiram o benefício, ainda não são conferidos), dano `<dados> + <atributo>` com o tipo. Item sem `damage` (rede, variante genérica "+1 Weapon") não gera nada.
   - `effective-attack.ts` (F13): a fórmula que vale numa ação. Gerada com `ability: 'auto'`: troca a tag pelo maior entre FOR e DES na hora. Salva: a fórmula escrita, sempre; o `ability` nunca entra.
   - `action-lifecycle.ts`: `actionsOnSheet({ entries, saved, hidden, ... })` → as ações que a Batalha mostraria e as "ações sem item" da Mochila, com as regras da tabela "Ciclo de vida" da seção 6. A #366 usa a mesma função.
   - `saved-actions.ts`: o schema Zod de `actions` e `hiddenActions` (forma, limites) e `validateSavedActions` (fórmulas pelo motor: acerto `attack` com exatamente um dado principal; dano sem modo, conferido também depois do crítico; `replaces` bem formado). Limites: 50 ações, nome de 1 a 60 caracteres, até 4 linhas de dano, 200 ids ocultos.
4. **Onde salvar as ações:** pelo rascunho da ficha (barra de salvar, com `revision`), como os outros campos da ficha. As ações são parte da ficha (sobem a `revision`), e `saveNow` num campo da ficha faz o próximo Salvar dar conflito. O equipar é da mochila e salva na hora, como o resto da mochila.
5. **Servidor:** `UpdateCharacterUseCase` aceita `actions` e `hiddenActions` (lista inteira, como `dismissedChoices`) e recusa a fórmula inválida com `character_error_action_invalid` (400, com `index`, `field` e o `code` do motor nos detalhes). `settings` entra no mapper e no `toJSON` (sobrevive ao salvar), sem edição nesta issue.
6. **Tela:** na Mochila do personagem (não no baú da mesa), os detalhes de uma arma, armadura ou escudo ganham o botão "Equipado"; a linha e o quadrado mostram um selo. Os detalhes de uma arma listam as ações (geradas e salvas ligadas a ela) com "Ajustar", "Ocultar"/"Mostrar" (gerada) e "Apagar" (salva), e "Nova ação". Um card "Ações sem item" abaixo da mochila lista as salvas sem `itemRef`, as do item que saiu da mochila e as de item desconhecido, com "Nova ação". O diálogo da ação valida no navegador pelo mesmo motor e mostra o erro pelo código; o seletor FOR/DES troca a tag dentro do texto (F13).

## Ciclo de vida → teste

| Tabela       | Linha                                    | Teste                                                                                                             |
| ------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| equipped (5) | mover no mesmo personagem: mantém        | integração `inventory-equipped`: "mover para outro lugar do mesmo personagem mantém"                              |
| equipped (5) | baú da mesa ou outro personagem: `false` | integração: "mover para o baú da mesa desequipa", "mover para outro personagem desequipa", "UPDATE direto também" |
| equipped (5) | parte da pilha                           | integração: "mover parte: a nova linha segue o destino, a de origem mantém"                                       |
| equipped (5) | juntar pilhas                            | integração: "juntar no mesmo personagem", "juntar no baú da mesa"                                                 |
| equipped (5) | remover e desfazer                       | integração: "desfazer devolve equipado" (função nova) e unidade do caso de uso                                    |
| equipped (5) | duplicar                                 | integração `duplicate-character`: "copia equipped"                                                                |
| ações (6)    | cada linha                               | unidade `action-lifecycle.unit.test.ts`, um teste por linha                                                       |

## Tarefas

### Task 1: migration e funções do banco

- [x] Testes primeiro (`inventory-equipped.integration.test.ts`): cada linha da tabela do `equipped`; a migration não muda nenhuma linha (roda de novo numa transação desfeita e compara `inventory_items` e `characters` de um dono antes e depois); grants (anon não executa as funções novas).
- [x] `equipped` copiado ao duplicar (no mesmo `inventory-equipped.integration.test.ts`).
- [x] Migration; `lib/types/database.ts` com a coluna e as funções.

### Task 2: equipar pela API

- [x] Testes do repositório, do caso de uso (categoria, item desconhecido, dono) e da rota.
- [x] `InventoryEntry.equipped`, `setEquipped`, `addItem(..., equipped)`, schemas e rota.

### Task 3: ações no sistema

- [x] Testes: ids; tabela das armas cobre as duas fontes; geração (acuidade, distância, arremesso, versátil, `PROF` só com proficiência, dardo, item sem dano); F13; ciclo de vida (uma por linha); validação (tag desconhecida, fora dos limites, dano que passa do limite no crítico, acerto sem d20, `replaces` mal formado, ids repetidos).
- [x] Código em `shared/systems/dnd5e/actions/`.

### Task 4: ficha guarda as ações

- [x] Testes: mapper e `toJSON`; caso de uso aceita e recusa; schema da API; ida e volta (`supabase-character.repository.integration.test.ts`) com `actions`, `hiddenActions` e `settings`.
- [x] Entidade, mapper, `CharacterUpdates`, schema, erro novo e mensagem.

### Task 5: Mochila

- [x] Testes de componente (`dnd5e/BackpackActions.unit.test.tsx`): equipar, só nas categorias certas, não no baú; ações da arma; ajustar copia a fórmula padrão e grava com `replaces`; ocultar; fórmula inválida mostra o erro e não grava; ações sem item com apagar.
- [x] Componentes e textos em `messages/en.json` e `messages/pt.json`.
- [x] Conferir no app, nos dois temas e no celular.

### Task 6: docs e conferência

- [x] `docs/INDEX.md`: este plano e a linha de "Dados e rolagens".
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run knip`, unidade inteira, integração e e2e pela fila; revisão independente.

## Na execução

- **Fronteira do sistema:** os componentes novos da Mochila que leem as regras de D&D ficam em `src/frontend/components/character/inventory/dnd5e/` (a catraca libera a pasta `dnd5e`); o `Backpack.tsx` só os monta, por um contexto (`item-extras.tsx`) que o baú da mesa não fornece.
- **Fórmulas na tela:** mostradas com as tags do idioma (`toLocalized`, novo em `tag-aliases.ts`: `DEX` vira `DES` em `pt`) e gravadas canônicas.
- **Erro ao salvar:** `character_error_action_invalid` com `index`, `field`, `line` e `diceCode` (não `code`, que no corpo da resposta é o do conflito 409).
- **Uma função que devolve uma linha vazia** chega pela Data API como uma linha de nulos, não `null` (teste de `move_inventory_item` com dono errado).
- **Baselines:** as quatro da Mochila (`sheet-inventory`, claro e escuro, desktop e celular) mudaram só pelo card "Ações sem item"; atualizadas pelo `npm run test:visual -- --update-snapshots`, e as outras 18 seguem iguais.
- **Revisão independente (08/12):** procederam e foram corrigidos: o acerto salvo agora é conferido também com vantagem (`1d20 + 99d6` passava ao salvar e falhava ao rolar com vantagem); `move_inventory_item` junta as pilhas quando outra transação cria a do destino no meio (antes dava erro de UNIQUE); o gatilho também não deixa equipar na algibeira; o tipo do dano salvo é um dos `DAMAGE_TYPES`; o botão de equipar se chama "Equipar {nome}" com `aria-pressed` (antes dizia "Equipado" nos dois estados). Não corrigidos, anotados: a repetição de uma mudança de lugar com a mesma chave, depois de a pilha inteira ir para outro dono, devolve vazio (a função não tem uso no app ainda); um item que saiu do conteúdo não mostra o botão de desequipar (a API aceita); a tela não avisa antes de passar de 50 ações ou 200 ocultas (o servidor recusa).

## Para a dona

1. **Juntar pilhas noutro personagem:** segui o desenho ao pé da letra: ao mover uma pilha para outro personagem que já tem o mesmo item equipado, a pilha juntada fica **desequipada** ("senão `false`"). Se a intenção era manter o equipado de quem recebe, é uma linha no `move_inventory_item`.
2. **Card "Ações sem item" sempre visível** na Mochila, com "Nova ação" (para o Ataque Desarmado e outras sem item); o desenho só fala das ações cujo item saiu. Mudou as baselines da Mochila.
3. **Onde as ações salvam:** pelo rascunho e a barra de Salvar, como os outros campos da ficha; equipar salva na hora, como o resto da mochila.
4. **Mover sem tela:** `move_inventory_item` existe no banco e tem testes, mas o app ainda não tem tela de mover entre lugares.
5. **Arma simples ou marcial** vem de uma tabela no sistema (`weapon-bases.ts`), não do importador; um teste falha se uma arma nova com dano ficar de fora.
