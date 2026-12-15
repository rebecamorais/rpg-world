# Homebrew: apagar de vez uma entrada arquivada

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-14
**Estado:** só desenho, nada implementado. É a "política de saída" da decisão 7 da [análise do homebrew](homebrew-gap-analysis.md#decisões-do-claude) (o teto de 1000 entradas contando as arquivadas). Levantamento feito no código de 14/12 (`feat/homebrew-magias`); decisões do Claude a conferir.
**Liga:** [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (D5: ciclo de vida; decisão 7: limites), [homebrew-magias.md](2026-12-13-homebrew-magias.md).

## Por que ainda não

- Ninguém está perto do teto, e a decisão 7 já permite subir o teto numa migração enquanto isso.
- Não há tela para pedir a exclusão.
- A exclusão definitiva toca o compartilhamento futuro (D1, D5) e a exclusão de conta: a dona decide antes (abaixo).

Dá para fazer com segurança no banco; o desenho fica aqui para o PR próprio.

## Onde uma chave ou id de homebrew fica salvo

**Colunas** (uma busca `EXISTS` cobre):

- `inventory_items.item_ref` (TEXT, sem FK): mochila, baús e o baú da mesa. O app não põe homebrew no baú da mesa, mas um membro da mesa pode escrever qualquer chave lá pela Data API.
- `character_spells.spell_ref`.
- `duplicate_character` copia as duas (um gatilho vale para qualquer `INSERT`, venha de função INVOKER ou DEFINER).
- Fichas apagadas (`deleted_at`) mantêm baús e magias: contam como referência.

**Dentro do JSON da ficha** (`characters.system_data`): `actions[].itemRef`, `actions[].replaces` e `hiddenActions[]` (`gen:<itemRef>:<forma>`). Nada quebra sem a entrada: o ciclo de vida das ações já mostra "ação sem item". Ficam de fora da regra.

**Não fica no servidor:** o histórico de rolagens (só no `localStorage`, com nome e chave, e continua legível); o evento da mesa (só transmitido); notas, diário e linhas do combate não guardam chave.

## O desenho (uma migração que só adiciona)

1. **Índices parciais** em `inventory_items(item_ref)` e `character_spells(spell_ref)` onde a chave começa com `dnd5e:homebrew:`. As buscas da função repetem esse predicado (`AND item_ref LIKE 'dnd5e:homebrew:%'`); sem isso o planejador não usa um índice parcial, e os índices de hoje têm a chave na segunda coluna.
2. **Gatilho** `private.guard_homebrew_ref()`, SECURITY DEFINER, `BEFORE INSERT OR UPDATE OF item_ref, container_id` / `spell_ref, character_id` (a chave não muda, `keep_inventory_item_ref`, mas a linha pode ser movida de recipiente, por exemplo do baú da mesa, que não conta, para a mochila do dono, que conta: mover também tem de travar): se a chave é `dnd5e:homebrew:(item|spell):<uuid>`, faz `PERFORM 1 FROM homebrew_entries WHERE id = … AND type = … FOR KEY SHARE` e recusa (`homebrew_entry_not_found`) se não existe. Confere só a existência: a arquivada continua podendo ser copiada e movida (D5, requisito 3).
3. **Função** `public.delete_archived_homebrew_entry(p_id uuid)`, SECURITY DEFINER, `search_path = ''`: trava a linha (`… WHERE id = p_id AND owner_id = auth.uid() AND archived_at IS NOT NULL FOR UPDATE`, o que também barra desarquivar ao mesmo tempo), confere `NOT EXISTS` nas duas colunas **nas linhas em que a chave resolve**: as fichas e os baús do próprio dono, inclusive as fichas apagadas (que podem voltar); recusa com `homebrew_entry_in_use` e apaga. **Não conta** a chave escrita na ficha, no baú ou no baú da mesa de outra pessoa: ela nunca resolve (`character_homebrew_entries` só devolve entradas do dono da ficha), e contá-la deixaria qualquer um que saiba o id (um mestre o vê, um membro da mesa escreve no baú da mesa) impedir para sempre a exclusão. Essas linhas continuam como estão, sem dados, como já ficam hoje (decisão do Claude, revisão de 14/12). Quando houver compartilhamento, as versões adotadas entram nesta conta (HB-X).
4. **Permissões:** como hoje, quem usa o app não tem `DELETE` na tabela; ganha só `EXECUTE` na função.

**Por que é seguro com READ COMMITTED:** toda gravação que pode criar uma referência que resolve (inserir, ou mover uma linha para uma ficha ou baú do dono) passa pelo gatilho e trava a mesma linha da entrada; a função conta só as linhas que resolvem. Se quem insere a chave trava primeiro, a exclusão espera e o `EXISTS` dela (com uma visão nova) vê a referência e recusa; se a exclusão trava primeiro, quem insere espera, não acha mais a linha e o gatilho recusa. Uma FK numa coluna gerada foi descartada: `RESTRICT` travaria a exclusão de conta quando a linha de outra pessoa tem a chave, e `CASCADE` apagaria a linha de outra pessoa calado.

**Efeitos:** a Data API passa a recusar chave homebrew que não existe (aperta a B2); um "desfazer" de remoção depois da exclusão falha, e o app precisa traduzir o erro.

## Como a trava impede uma referência nova durante a exclusão

As duas operações passam pela mesma linha de `homebrew_entries`, com travas que não convivem: o gatilho de quem grava a chave pede `FOR KEY SHARE`; a exclusão pede `FOR UPDATE`. O Postgres deixa só uma das duas segurar a linha; a outra espera o fim da transação da primeira.

1. **A gravação trava primeiro** (alguém põe a magia no grimório). A exclusão espera. Quando a gravação termina, a exclusão segue; no READ COMMITTED cada comando da função vê o que já foi gravado, então o `NOT EXISTS` vê a chave nova e a exclusão é recusada (`homebrew_entry_in_use`).
2. **A exclusão trava primeiro.** O gatilho da gravação espera. Quando a exclusão termina, a linha não existe mais: o `PERFORM … FOR KEY SHARE` não acha nada e a gravação é recusada (`homebrew_entry_not_found`). Se a exclusão foi recusada (havia referência), a linha continua e a gravação segue.
3. **Duplicar ficha** (`duplicate_character`) insere linhas novas: o gatilho vale para elas, então é o caso 1 ou 2.
   3b. **Mover uma linha** (`UPDATE container_id`, permitido a quem escreve nos dois recipientes) do baú da mesa para a mochila do dono: o gatilho de `UPDATE OF container_id` trava, então também é o caso 1 ou 2. Sem ele, a exclusão apagaria a entrada e a mudança gravaria depois uma chave que resolve sem dados (achado da revisão de 14/12).
4. **Desarquivar ao mesmo tempo:** o `FOR UPDATE` da exclusão também barra a edição da linha; quem desarquivar depois acha a linha apagada.

Uma conferência sem trava (ler "ninguém usa", depois apagar) deixaria passar a gravação feita entre as duas: é por isso que só a conferência não basta.

## Quem pode

Só o dono, e só a arquivada: a função confere `owner_id = auth.uid()` e `archived_at IS NOT NULL` na mesma busca que trava. Ninguém ganha `DELETE` na tabela; o mestre e os colegas de mesa não apagam nada. A rota do app chama a função como a pessoa (o `auth.uid()` da sessão; dentro da função SECURITY DEFINER a RLS não vale, e é a conferência do dono que protege), como as outras rotas do homebrew.

## Histórico de rolagens

Não depende da entrada: o histórico fica no navegador, com o nome e a chave de quando rolou, e a mesa recebeu só o evento transmitido. Depois da exclusão, uma rolagem antiga continua lida pelo nome guardado; nada novo rola com a chave (a ficha não a tem mais, condição para apagar).

## Migração e dados que já existem

- A migração só adiciona (índices, gatilho, função), como manda a regra de migrações.
- **Antes de ligar o gatilho**, conferir no banco as chaves homebrew que já não têm entrada (uma busca nas duas colunas). Hoje elas só aparecem se alguém escreveu pela Data API uma chave inventada, ou se a conta dona foi apagada; o gatilho só olha `INSERT` e a mudança da coluna, então essas linhas ficam como estão e continuam aparecendo como item sem dados. O PR registra quantas são em produção antes do deploy (só leitura).
- Os índices parciais são pequenos (só chaves `dnd5e:homebrew:`); criá-los numa tabela grande pede `CREATE INDEX CONCURRENTLY` em migração própria, se a de inventário tiver crescido.

## Testes do PR (integração, no padrão de `supabase-homebrew-entry.repository.integration.test.ts`)

- Arquivada sem referência: apaga. Ativa: recusa.
- Recusa com a chave na mochila, no grimório, num baú e numa ficha apagada do dono.
- Mover, durante uma exclusão, a linha com a chave do baú da mesa para a mochila do dono: uma das duas é recusada, nas duas ordens.
- **Apaga** com a chave só na ficha, no baú ou no baú da mesa de outra pessoa (escrita pela Data API), e essas linhas continuam sem dados, como antes.
- Outra pessoa não apaga; o `DELETE` direto continua dando `42501`.
- Depois de apagar, inserir a chave e `duplicate_character` falham.
- Concorrência: duas conexões `pg` com `BEGIN` explícito (uma trava, a outra tenta inserir), porque o supabase-js não segura uma transação.

## Exclusão de conta hoje

`auth.users` → `profile` → `homebrew_entries` em cascata, e as fichas da pessoa vão junto. As mesas em que ela era mestre ficam (`gm_id` vira nulo), com o baú, enquanto houver jogador ativo; a mesa sem ninguém é apagada. Uma chave dela na ficha ou no baú de outra pessoa fica sem entrada; nunca resolvia (`character_homebrew_entries` só lê entradas do dono da ficha), então aparece como item sem dados e um aviso no log.

## HB-X: o que vale quando houver compartilhamento (dona, 14/12)

Requisito para o desenho do compartilhamento (D1) e da exclusão de conta; nada disso é implementado agora, nem compartilhamento nem versões.

1. **A versão adotada continua usável** depois que quem criou apaga a conta, sujeita aos direitos sobre o conteúdo e às exigências de retenção que se aplicarem.
2. **Sai o que é pessoal:** o nome e os dados de quem criou, e a biblioteca privada original (o que ninguém adotou), como manda a política de exclusão de conta ([exclusao-de-conta.md](2026-11-03-exclusao-de-conta.md)).
3. **A ficha de outra pessoa não quebra** só porque quem criou saiu do RPGWorld.

O que isso muda no desenho daqui:

- Hoje a conta apagada leva as entradas em cascata (`owner_id … ON DELETE CASCADE`), e as fichas de outras pessoas ficariam com a chave sem dados. Com o compartilhamento isso deixa de servir: adotar tem de guardar uma versão (cópia congelada ou entrada sem dono), e a exclusão de conta apaga só o que ninguém adotou.
- A exclusão definitiva acima confere só as fichas e os baús do próprio dono (item 3 do desenho): contar os de outras pessoas deixaria qualquer uma travar a exclusão. A exclusão de conta não passa por ela (a cascata não chama a função), e é por isso que o requisito 3 fica para o desenho do compartilhamento.
- O gatilho das chaves passa a valer também para a chave de uma versão adotada, quando ela existir.

## Suposições do desenho, conferidas antes de implementar (14/12)

Revisadas uma a uma; cada uma vira um teste de integração ou uma linha do PR que implementar.

| Suposição                                                | Confere?                                                                                                                                                                                                                                                                                                            | O que o PR de implementação faz                                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `FOR UPDATE` espera por `FOR KEY SHARE` e vice-versa     | Sim: `FOR UPDATE` conflita com todos os modos de trava de linha                                                                                                                                                                                                                                                     | Teste com duas conexões (`test_helpers.run_and_hold`), nos dois ordens                                                                   |
| Arquivar e desarquivar não esperam pelo gatilho          | Sim: `UPDATE` de coluna que não é chave pede `FOR NO KEY UPDATE`, que convive com `FOR KEY SHARE`                                                                                                                                                                                                                   | Teste: arquivar enquanto uma ficha grava a chave                                                                                         |
| Depois de esperar, a função vê a referência nova         | Só se cada comando da função tiver um retrato novo: vale em `plpgsql` `VOLATILE` (o padrão) com READ COMMITTED. Quebra se a função for marcada `STABLE` ou a sessão usar `REPEATABLE READ`                                                                                                                          | Função `VOLATILE` explícita; teste do caso 1                                                                                             |
| Quem grava depois da exclusão é recusado                 | Sim: em READ COMMITTED o `FOR KEY SHARE` que esperou não acha a linha apagada e volta vazio; em REPEATABLE READ ele falha com `40001`, que também é recusa                                                                                                                                                          | Teste do caso 2                                                                                                                          |
| Nenhum caminho de escrita pula o gatilho                 | **Não por inteiro.** `INSERT … SELECT` (duplicar ficha), `ON CONFLICT` e a Data API disparam; `session_replication_role = replica` e `pg_restore --disable-triggers` não. Uma restauração de backup pode trazer chave sem entrada                                                                                   | A restauração já é só da dona ([backup](../suporte/backup-e-restauracao.md)); o PR documenta e conta as chaves órfãs depois de restaurar |
| A exclusão de conta respeita as referências              | **Não:** a cascata apaga sem passar pela função                                                                                                                                                                                                                                                                     | Fica para o HB-X e o compartilhamento (acima); hoje só o próprio dono usa as próprias entradas                                           |
| As chaves no JSON da ficha (ações) não precisam de trava | Sim: são referências fracas, e o app já mostra "ação sem item"                                                                                                                                                                                                                                                      | Teste de tela: ação de item apagado continua legível e removível                                                                         |
| Impasse (deadlock)                                       | **Possível, e o Postgres resolve:** a exclusão definitiva trava uma linha só, mas a exclusão de conta apaga várias entradas em cascata e pode cruzar com uma gravação que segura `KEY SHARE` em duas do mesmo dono (inserção de várias linhas, duplicar ficha). O Postgres detecta e cancela um dos lados (`40P01`) | O app trata `40P01` como "tente de novo"; se um dia apagar em lote, travar por `id` em ordem                                             |

## Decisões para a dona

| ID   | Pergunta                                                                                         | Recomendação                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| HB-X | Quando o compartilhamento existir, a conta apagada leva junto o homebrew que outras fichas usam? | **Aprovada em princípio pela dona (14/12):** não. Veja "HB-X: o que vale quando houver compartilhamento" acima. |
