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
- `duplicate_character` copia as duas (SECURITY INVOKER: um gatilho vale para ela também).
- Fichas apagadas (`deleted_at`) mantêm baús e magias: contam como referência.

**Dentro do JSON da ficha** (`characters.system_data`): `actions[].itemRef`, `actions[].replaces` e `hiddenActions[]` (`gen:<itemRef>:<forma>`). Nada quebra sem a entrada: o ciclo de vida das ações já mostra "ação sem item". Ficam de fora da regra.

**Não fica no servidor:** o histórico de rolagens (só no `localStorage`, com nome e chave, e continua legível); o evento da mesa (só transmitido); notas, diário e linhas do combate não guardam chave.

## O desenho (uma migração que só adiciona)

1. **Índices parciais** em `inventory_items(item_ref)` e `character_spells(spell_ref)` onde a chave começa com `dnd5e:homebrew:`.
2. **Gatilho** `private.guard_homebrew_ref()`, SECURITY DEFINER, `BEFORE INSERT OR UPDATE OF item_ref` / `spell_ref`: se a chave é `dnd5e:homebrew:(item|spell):<uuid>`, faz `PERFORM 1 FROM homebrew_entries WHERE id = … AND type = … FOR KEY SHARE` e recusa (`homebrew_entry_not_found`) se não existe. Confere só a existência: a arquivada continua podendo ser copiada e movida (D5, requisito 3).
3. **Função** `public.delete_archived_homebrew_entry(p_id uuid)`, SECURITY DEFINER, `search_path = ''`: trava a linha (`… WHERE id = p_id AND owner_id = auth.uid() AND archived_at IS NOT NULL FOR UPDATE`, o que também barra desarquivar ao mesmo tempo), confere `NOT EXISTS` nas duas colunas em todas as linhas (de qualquer dono, baú da mesa e fichas apagadas), recusa com `homebrew_entry_in_use` e apaga.
4. **Permissões:** como hoje, quem usa o app não tem `DELETE` na tabela; ganha só `EXECUTE` na função.

**Por que é seguro com READ COMMITTED:** se quem insere a chave trava primeiro, a exclusão espera e o `EXISTS` dela (com uma visão nova) vê a referência e recusa; se a exclusão trava primeiro, quem insere espera, não acha mais a linha e o gatilho recusa. Uma FK numa coluna gerada foi descartada: `RESTRICT` travaria a exclusão de conta quando a linha de outra pessoa tem a chave, e `CASCADE` apagaria a linha de outra pessoa calado.

**Efeitos:** a Data API passa a recusar chave homebrew que não existe (aperta a B2); um "desfazer" de remoção depois da exclusão falha, e o app precisa traduzir o erro.

## Testes do PR (integração, no padrão de `supabase-homebrew-entry.repository.integration.test.ts`)

- Arquivada sem referência: apaga. Ativa: recusa.
- Recusa com a chave na mochila, no grimório, no baú da mesa (escrita pela Data API), numa ficha apagada e na ficha de outra pessoa.
- Outra pessoa não apaga; o `DELETE` direto continua dando `42501`.
- Depois de apagar, inserir a chave e `duplicate_character` falham.
- Concorrência: duas conexões `pg` com `BEGIN` explícito (uma trava, a outra tenta inserir), porque o supabase-js não segura uma transação.

## Exclusão de conta hoje

`auth.users` → `profile` → `homebrew_entries` em cascata, e as fichas da pessoa vão junto. As mesas em que ela era mestre ficam (`gm_id` vira nulo), com o baú. Uma chave dela na ficha ou no baú de outra pessoa fica sem entrada; nunca resolvia (`character_homebrew_entries` só lê entradas do dono da ficha), então aparece como item sem dados e um aviso no log.

## Decisões para a dona

| ID   | Pergunta                                                                                                                                                                       | Recomendação                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| HB-X | Quando o compartilhamento existir, a conta apagada leva junto o homebrew que outras fichas usam? Hoje leva (cascata), o que contradiz o requisito 3 da D5 para o compartilhado | Decidir antes de compartilhar: transferir, congelar uma cópia, ou dono nulo; a exclusão definitiva acima já conta as fichas de todos |
