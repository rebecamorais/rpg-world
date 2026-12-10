# Aba Batalha, histórico e rolagem local (#366, etapa 4 de 8 do épico #362)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** entregue em 09/12 (#395); a tela e as decisões 12 e 14 foram refeitas em 10/12 pela [nova Batalha](2026-12-10-batalha-e-dados-3d.md). Implementado em `feat/aba-batalha` (Tasks 1 a 10), com as decisões de produto da dona de 09/12. O que mudou na execução está em "Na execução", no fim. Escrito em 09/12 sobre `origin/main` (`f832e691`) e as duas branches `feat/rota-de-rolagem` e `feat/acoes-e-equipados`. Fonte de verdade: o [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), seções 7 ("Para qual mesa", R0 e F17), 8 ("não aplicado"), 10 (histórico e rolagem local) e 11 (aba Batalha), e o aceite da #366. As decisões de arquitetura e de produto do desenho estão encerradas; este plano só decide o que o desenho deixou para a implementação (**decisão do Claude**, que a dona pode rever no PR).

**Objetivo:** a aba **Batalha** na ficha, só leitura, com os botões de rolar (salvaguarda, perícia, teste de atributo, iniciativa, acerto e dano das ações, rolador livre), o seletor normal/vantagem/desvantagem antes de rolar, o crítico no dano, o seletor de destino com a precedência da F17, o resultado com a soma explicada e os avisos de "não aplicado", "aplicar ao combate" na iniciativa, o histórico no navegador e a rolagem local só com toque explícito.

**Por quê:** é a primeira entrega de jogo do épico. A rota (#364) e as ações (#365) existem sem tela; a #367 (mestre na mesa) usa os componentes desta.

**Regras da dona que este plano preserva:**

- A Batalha é a primeira entrega de jogo e é **só leitura** para a ficha: nada da ficha se edita na Batalha (equipar e ajustar ações continuam na Mochila).
- Os tipos de rolagem aprovados (salvaguarda, perícia, atributo, ataque, dano, iniciativa e o rolador livre de d4 a d100) e as regras por edição (seção 4) já estão no motor e na rota; a tela não recalcula regra nenhuma por fora delas.
- Rolagem escondida, recibo e revelar são da #367: a Batalha nunca manda `hidden`.
- Mudanças de ficha adiadas continuam adiadas: a percepção passiva mostrada no Status não muda, a opção `system_data.settings.halfProficiency` não ganha tela, a CA não muda sozinha (FICHA-12) e o Status não ganha botões de dado.

**Arquitetura:**

- **O servidor rola; o cliente pede.** A tela manda só `{ characterId, target, what, mode }` para `POST /api/rolls` (#364). Nenhum número sai do cliente, salvo na rolagem local, que nunca vai para a mesa.
- **Uma montagem de fórmula só, no sistema.** A parte pura do `Dnd5eRoller` da #364 (ler o `what`, montar `1d20 + <partes com nome>`, o mínimo do Talento Confiável, a fórmula livre) passa para `shared/systems/dnd5e/dice/sheet-roll.ts`, sobre um retrato simples da ficha. O servidor chama com a ficha salva; a rolagem local chama com a ficha da tela. Assim a rolagem local e a oficial dão a mesma soma para a mesma ficha, e a Batalha mostra os mesmos números que a rota rola.
- **As ações rolam pela rota.** Nem a #364 nem a #365 implementam `what = action:<id>:attack|damage:<n>` (a #364 responde `roll_error_unsupported`; a #365 não mexe na rota). Esta issue acrescenta: o servidor relê a mochila salva, as ações salvas e o conteúdo, monta a lista pelo mesmo `actionsOnSheet` da #365, e rola acerto ou dano (seção 6, "Ao rolar, o servidor resolve de novo").
- **Destino pela lista que o servidor dá.** Uma rota de leitura nova, `GET /api/characters/:id/roll-targets`, devolve as mesas para as quais aquela pessoa pode rolar aquele personagem (a mesma regra da autorização da #364) e se cada uma tem combate. O seletor nunca oferece uma mesa fora dessa lista, e a rota de rolagem continua conferindo tudo.
- **Histórico só no navegador.** `localStorage` por conta, com `try/catch` em toda leitura e escrita. Sem `localStorage`, a aba funciona sem histórico.
- **Canal da mesa:** `usePartyChannel` ganha a escuta do evento `roll`, validado e deduplicado pelo `rollId`, só enquanto a mesa está entre os destinos que o servidor autoriza (ver decisão 9 para quem sai da mesa).

**Tecnologia:** Next 16 (App Router; ler `node_modules/next/dist/docs/` antes de criar rota ou página), TanStack Query, next-intl, Radix (Popover, Sheet, RadioGroup ou ToggleGroup do `ui/`), vitest + Testing Library, Playwright (e2e, visual e axe). Sem dependência nova, sem migration, sem variável de ambiente nova.

## O que existe hoje (levantamento de 09/12)

**Na `main` (`f832e691`):**

- **Motor e regras (#363):** `parse`, `evaluate`, `principalDie`, `format`, `DiceError` em `shared/dice/`; `checkBonus`, `critThreshold`, `attackAbility`, `displayTotal`, `ROLL_TAGS`, `resolveTag`, `toCanonical`, `parseFormula` em `shared/systems/dnd5e/dice/`.
- **Abas da ficha:** `useSheetTabs.ts` monta Status (`Shield`), Lore (`Files`), Magias (`BookOpen`) e Mochila (`Sword`); `CharacterTab` em `src/frontend/types/character-sheet.ts`; textos em `characters.tabs`. As páginas existem em três rotas: a da dona (`system/[system_name]/character/[id]/…`), a do mestre lendo pela mesa (`parties/[partyId]/characters/[id]/…`, só leitura) e o `/demo` (reexporta a página da dona, só leitura). `useSheetSource` diz qual é qual (`readOnly`, `partyId`, `embedded`).
- **Canal da mesa:** `usePartyChannel(partyId)` escuta `encounter`, `party` e `chest` (avisos vazios que mandam refazer as consultas) e devolve `live`. O `/demo` não abre canal.
- **Combate:** `useEncounter(partyId)`; o jogador vê `turns` com `isMine`, `characterId` e `initiative` só nas próprias linhas, e grava a iniciativa por `PUT …/participants/:pid/initiative` (`setMyInitiative`, −10 a 99); o mestre vê `rows` com `characterId` e grava por `PATCH …/participants/:pid` (`updateParticipant`). Um NPC pode ser vários participantes (três goblins, uma ficha).
- **Mesas da pessoa:** `useParties` (`MyParties`: `asGm`, `asPlayer`…); `PartyView.myCharacterIds`. Não há uma consulta "mesas deste personagem".
- **Sair:** `useAuth().signOut` chama `/api/auth/signout` e recarrega em `/login`. Nada limpa `localStorage` hoje.
- **Movimento reduzido:** o app usa `motion-reduce:` do Tailwind (ex.: `SpellCard`, `CoinIcon`).
- **Testes de tela:** e2e em `e2e/*.e2e.test.ts` (celular em `.mobile.e2e.test.ts`), baselines em `e2e/visual/screens.visual.e2e.test.ts` com `__screenshots__/{desktop,phone}/<nome>(-light).png`, axe em `e2e/a11y.e2e.test.ts` e `a11y.mobile.e2e.test.ts`.

**Na #392 (`feat/rota-de-rolagem`):**

- `POST /api/rolls` com `{ characterId?, target: 'self' | 'party:<uuid>', what, mode, hidden? }`; `what` aceito: `save:<ATR>`, `check:<ATR>`, `skill:<perícia-kebab>`, `initiative`, `free:<fórmula canônica>` (até 140 caracteres no `what`); `action:` dá 400 `roll_error_unsupported`.
- Resposta privada (`PrivateRoll`): `rollId`, `actorId`, `characterId`, `target`, `hidden`, `what`, `type`, `mode`, `parts`, `markers`, `total`, `displayTotal`, `warnings`, `published`. Evento público `roll` (`PublicRoll`): o mesmo sem `target`, `hidden` e `warnings`, com `characterId: null` para NPC.
- Rótulos das partes são chaves de mensagem (`attributes.DEX`, `characterHeader.proficiencyBonus`, `skills.expertise`, `rolls.parts.*`). Avisos são códigos: `jack-of-all-trades-initiative`, `remarkable-athlete-initiative`, `remarkable-athlete-advantage` e `{ code: 'condition-not-applied', condition, level?, effect }`.
- Erros: 404 `roll_error_character_not_found`, 403 `roll_error_forbidden` e `roll_error_hidden_forbidden`, 400 `roll_error_invalid_roll` (com `reason`), `roll_error_unknown_roll`, `roll_error_unsupported`, `roll_error_character_required`, 429 `roll_error_rate_limited` (com `retryAfter`).
- "Riscos para as próximas etapas" pede à #366: assinar `roll` no `usePartyChannel`, deduplicar pelo `rollId` e traduzir `rolls.parts.*` e os códigos de aviso. A revisão de segurança deixou para a #366 o resíduo "quem sai da mesa com a aba aberta continua ouvindo `roll` até reconectar" (decisão 9).
- A tabela de condições da #364 (decisão 16) cobre testes e salvaguardas; "os efeitos em ataque entram com as ações, na #365", e a #365 não os fez.

**Na #394 (`feat/acoes-e-equipados`):**

- `inventory_items.equipped`, equipar pela Mochila e pela API (`PATCH …/inventory/items/:itemId { equipped }`), `useInventory().setEquipped`.
- `shared/systems/dnd5e/actions/`: `generateActions` (uma por forma, `PROF` só com proficiência, `ability: 'auto'` na acuidade), `resolveAttackFormula` (F13), `actionsOnSheet({ stacks, catalog, saved, hidden, attributes, weaponProficiencies })` → `{ battle, orphans }`, `parseGeneratedActionId`.
- Ficha com `actions`, `hiddenActions` e `settings` no `system_data`; `useWeaponProficiencies()` no cliente; `toLocalized` (tags no idioma da tela).
- `SavedAction` não tem marca de "Ataque Desarmado" (ver "Para a dona e para as PRs de dependência").

## Decisões do Claude

1. **Arquivos.** Tela em `src/frontend/components/character/battle/` com o que lê regra de D&D em `battle/dnd5e/` (a catraca libera a pasta `dnd5e`, como a Mochila da #365). Hooks genéricos em `src/frontend/hooks/` (`useRoll.ts`, `useRollTargets.ts`, `useRollHistory.ts`). Histórico e destino em `src/frontend/lib/rolls/` (`roll-history.ts`, `roll-target.ts`, sem import de sistema); a rolagem local em `src/frontend/lib/rolls/dnd5e/local-roll.ts`. **Catraca do sistema (revisão):** todo arquivo novo que importa `@shared/systems/dnd5e` fica numa pasta `dnd5e/` (`battle/dnd5e/ChecksList.tsx`, `battle/dnd5e/AttacksList.tsx`, `battle/dnd5e/FreeRoller.tsx`, `lib/rolls/dnd5e/`); nenhuma entrada nova no `system-boundary.allowlist.json`. O adaptador da entidade do servidor (`DnD5eCharacter` → retrato) fica em `src/backend/contexts/rolls/dnd5e/`, porque `shared/` não importa o backend. Rota de destinos no contexto `rolls`.
2. **Ícone e ordem da aba.** `CharacterTab.BATTLE = 'battle'`, rota `…/battle`, ícone `Dices` (já exportado por `ui/icon.tsx`; não repete o `Sword` da Mochila, F10). Ordem: Status, **Batalha**, Lore, Magias, Mochila (a Batalha usa os números do Status; ficam lado a lado). Na barra do celular, 5 abas: um e2e do celular a 320 px de largura confere que cabem sem rolagem horizontal (o jsdom não faz layout).
3. **Onde a aba aparece.** Na ficha da dona e no `/demo`. **Não** aparece na ficha do mestre lida pela mesa (`parties/[partyId]/characters/[id]`): rolar pela ficha de outra pessoa é a seção 12, da #367, que liga a aba ali. O mestre rola os NPCs dele pela própria ficha do NPC (rota da dona), que a #364 já autoriza para as mesas dele.
4. **Retrato da ficha para rolar (`sheet-roll.ts`).** `sheetRoll(sheet, what, { classes })` → `{ type, formula, resolve, minPrincipal?, critThreshold?, ruleWarnings, normalizedWhat }`, sobre um `RollSheet` simples (edição, nível, `classId` e subclasse, atributos, salvaguardas efetivas, perícias, iniciativa salva, ações, ocultas, pilhas e as proficiências em arma). O `Dnd5eRoller` da #364 passa a chamá-lo; os testes dele ficam iguais (prova de que nada mudou). A Batalha usa o mesmo retrato para **mostrar** os números (o total sem o d20) e a rolagem local para rolar.
   - **Classe da ficha por uma função só (revisão):** hoje o servidor procura a classe por `class.trim().toLowerCase()` (`dnd5e-roller.ts`) e o cliente por `matchCharacterClass` (`classOf`, que também reconhece o nome traduzido). Com o texto "Bardo", a Batalha mostraria o Pau para Toda Obra e a rota não o somaria. O retrato recebe o `classId` já resolvido por uma função única do sistema, usada pelos dois lados; um teste com uma ficha cuja classe é o nome traduzido prova que a tela, a local e a rota dão a mesma soma. Se a função única passar a reconhecer o nome traduzido também na rota, isso muda a soma oficial dessas fichas: fica escrito no PR, como correção (a ficha já mostra a classe reconhecida).
5. **Ações na rota.** `action:<id>:attack` e `action:<id>:damage:<n>` (com `n` de 0 até a última linha de dano):
   - O servidor monta `actionsOnSheet` com a ficha salva, as pilhas dos containers do próprio personagem (`backpack`, `chest`, nunca `party_chest`), o catálogo da edição e as proficiências efetivas (`effectiveProficiencies`, como `useWeaponProficiencies`). A leitura da mochila é pelo cliente da pessoa (RLS), junto dos outros fatos, antes de rolar.
   - Id na lista da Batalha: rola. Id que existe na ficha mas está fora da Batalha (item não equipado, removido, outro personagem): 400 `roll_error_item_not_equipped` (novo, com texto em `common.errors`). Id que não existe: 400 `roll_error_unknown_roll`. Linha de dano que não existe: `roll_error_unknown_roll`.
   - Acerto: tipo `attack`, fórmula de `resolveAttackFormula` (F13), `critThreshold` da ficha (seção 4) nas ações ligadas a uma arma (geradas, e salvas com `itemRef` de arma). Dano: tipo `damage`, modo `normal` ou `critical`.
   - **Faixa de crítico na soma (seção 4, revisão):** a resposta privada do acerto ganha `critRange: { from, rule }` quando a faixa não é 20 (`{ from: 19, rule: 'improved-critical' }`), e a tela mostra "crítico (19–20, Crítico Aprimorado)". O evento público leva só o `markers.critical`, como hoje (na dúvida, fica na privada).
   - Avisos novos, por código: `weapon-not-proficient` (seção 4, M1, quando a ação gerada não soma `PROF`), `weapon-property-not-applied` com o código da propriedade, só quando a propriedade pode afetar **aquela** rolagem (seção 6): pesada só quando a regra da edição a faz valer para a ficha (2014: criatura Pequena; 2024: FOR ou DES abaixo de 13, conferir no texto de `items.json`/regras de cada fonte antes de escrever); maestria só quando o efeito mexe no acerto ou no dano; contagem de munição e luta com duas armas como lembrete, não como aviso a cada rolagem e `crit-range-not-applied` (ação salva sem item numa ficha com faixa menor que 20; ver "Para a dona e para as PRs de dependência", item 2).
   - `freeRoll` sem personagem passa a responder `roll_error_character_required` para `action:`, e `roll_error_unsupported` some (código sem uso; a mensagem fica, para o app publicado).
   - Condições no acerto (completa a decisão 16 da #364): a tabela de `condition-effects.ts` ganha a linha `attack`, conferida no texto de `conditions.json` de cada fonte antes de escrever (Cego, Amedrontado, Envenenado, Caído, Contido, Exaustão por nível em 2014 e −2 × nível em 2024, Invisível com vantagem, Agarrado de 2024). O dano não recebe aviso de condição. A linha `attack` **não** entra no conjunto "afeta algum d20" da fórmula livre: a #364 já lista ali as condições de teste e salvaguarda, e a fórmula livre não é ataque; assim os testes da #364 seguem sem diff (decidido aqui, revisável).
   - O `what` público das ações é o próprio id: as geradas dizem o item (`gen:<chave do item>:<forma>`), as salvas só um uuid. Os outros membros mostram "Ataque" ou "Dano" com o nome do item quando o id é gerado, e só "Ataque" ou "Dano" quando é salvo. O nome escrito pela pessoa vai ao evento público como `label` (decisão 1 da dona, 09/12), montado pelo servidor a partir da ficha; sem nome escrito, vale o nome gerado.
6. **Destinos (`GET /api/characters/:id/roll-targets`).** Resposta: `[{ partyId, name, combat: boolean, inCombat: boolean }]`; `inCombat` diz se **este personagem** é participante do combate daquela mesa. Regra igual à `authorizeRoll` da #364 para quem pede: dona de personagem de jogador vê as mesas em que é membro ativa **e** o personagem está levado; dona de NPC (o mestre) vê as mesas de que é mestre. `combat` é "existe combate na mesa" (decisão 15 da #364: preparando ou em andamento). Lida pelo cliente da pessoa (RLS); ficha que ela não lê dá 404 como a rota de rolagem. Um teste de integração prova a coerência: para cada mesa listada, `POST /api/rolls` com `party:<id>` é autorizado; para uma mesa fora da lista, é recusado.
7. **Precedência do destino (F17) como função pura.** `pickTarget({ chosenNow, navPartyId, targets })` em `roll-target.ts`:
   1. a escolha feita nesta página (estado da aba, nunca salvo como destino), se ainda está em `targets`;
   2. o contexto de navegação, se está em `targets`;
   3. a escolha inicial segura: exatamente uma mesa com combate **em que o personagem é participante** (`inCombat`) → ela; senão `self`. Usar `inCombat`, e não só "a mesa tem combate", impede que o NPC de um mestre com uma mesa em combate seja publicado nela sem escolha (revisão): para o NPC, a lista traz todas as mesas do mestre.
   - **Contexto de navegação:** os links da mesa para a ficha da própria pessoa (a linha do combate e "meus personagens") levam `?party=<id>`, e `useSheetTabs` mantém o parâmetro nos links das abas. Um parâmetro de uma mesa fora de `targets` é ignorado. Escolhi o parâmetro em vez de `sessionStorage` para o contexto ser visível, testável no e2e e não sobrar de uma visita antiga.
   - **Preferência salva:** `rpgworld:roll-target:<userId>:<characterId>` guarda só o `partyId` da última escolha. O seletor mostra "última vez: Mesa X" **sem marcar**; ela nunca entra em `pickTarget`. Um teste prova que, com a preferência de uma mesa e nenhum outro sinal, o destino é `self` (aceite "preferência antiga nunca publica em outra mesa").
   - O seletor só aparece quando `targets` não está vazio, e o destino marcado aparece sempre ao lado dos botões ("para: Mesa X" ou "só para mim").
8. **Histórico (`roll-history.ts`).**
   - Chave `rpgworld:rolls:<userId>` com `{ v: 1, entries }`; o demo usa `rpgworld:rolls:demo`. Entrada: `id` (o `rollId`, ou `local:<uuid>` na local), `at`, `origin` (`own` ou `party`), `local`, `partyId?`, `characterId?`, `who` (nomes já resolvidos no momento: quem rolou e por qual personagem), `what`, `type`, `mode`, `parts`, `markers?`, `total`, `displayTotal`, `warnings` (só nas próprias), `published?`.
   - Até 100, a mais nova primeiro; vencidas (7 dias) saem ao ler e ao gravar; deduplicadas pelo `id`, mas a resposta privada sempre substitui a cópia pública do mesmo `rollId` (o servidor publica antes de responder, então o próprio evento pode chegar primeiro, sem os avisos); JSON inválido ou `v` desconhecida recomeçam vazio sem lançar.
   - Toda leitura e escrita em `try/catch`. Sem `localStorage` (bloqueado, cota cheia, navegação privada), a aba mostra "histórico indisponível neste navegador" e rola normalmente.
   - **Sair:** `signOut` apaga todas as chaves `rpgworld:rolls:*` e `rpgworld:roll-target:*` antes de recarregar (também as de outra conta que usou o mesmo navegador sem sair, que a pessoa não pode mais ver). **Demo:** a chave do demo é apagada quando o `DemoProvider` desmonta e, por garantia, quando o app fora do demo monta.
   - Sincroniza entre abas pelo evento `storage`.
9. **Quem sai da mesa (resíduo da revisão de segurança da #364).** O mais simples que resolve para o cliente honesto: a escuta de `roll` só existe enquanto a mesa está em `targets`. O aviso `party` que o banco já manda quando o vínculo muda passa a invalidar também `rollTargetsQueryKey(characterId)`; a lista nova sem a mesa desmonta a assinatura (o canal é removido), o seletor volta para "só para mim" e mostra "você não está mais nesta mesa". Um 403 `roll_error_forbidden` numa rolagem também refaz a lista. **Limite, registrado:** um cliente modificado pode ignorar isso e seguir ouvindo até reconectar ou até o token vencer (`jwt_expiry = 3600`); fechar o socket de outra pessoa pelo servidor não existe no Realtime e fica como está na revisão da #364. A Task 5 confere no Realtime local se a renovação do token reavalia a política `party_channel_listen` e registra o resultado no plano.
10. **Escuta do `roll`.** `usePartyChannel(partyId, { onRoll })`: o payload passa por um schema Zod do `PublicRoll` (campos extras ignorados, payload inválido descartado sem erro), dedupe pelo `rollId` num conjunto em memória mais o histórico. A Batalha escuta só a mesa do destino marcado; rolagens de outras mesas não chegam enquanto a aba olha outra, e trocar a mesa troca a assinatura (decisão 2 da dona, 09/12). Os nomes vêm do `PartyView` (pessoas e roster), pelo `actorId` para quem rolou e pelo `characterId` para o personagem; quem rolou sendo o mestre da mesa aparece como "Mestre" (com ou sem personagem, porque `characterId: null` vale tanto para o NPC quanto para a fórmula livre sem personagem); nome desconhecido mostra "alguém da mesa".
11. **Modo antes de rolar.** Um grupo de rádio no topo (normal, vantagem, desvantagem), que vale para a próxima rolagem de teste, salvaguarda, iniciativa, acerto ou livre com d20 e volta para normal depois de qualquer rolagem que o usou. No dano, um botão "crítico" por ação, marcado sozinho depois de um acerto daquela ação com `markers.critical`, desmarcável, e desmarcado depois de rolar o dano. No rolador livre sem d20 principal, o grupo fica desabilitado com o motivo ("vantagem só com um d20").
12. **Resultado.** `RollResultPanel`: total grande (`displayTotal`), "ver a soma" com cada parte traduzida (o d20 com os dois valores e o que vale marcado, `7→10 (Talento Confiável)`, as tags com o rótulo, os números "da fórmula"), um 20 ou 1 natural com destaque discreto por token (`text-success-flare`/`text-danger-flare`, nunca só cor: também a palavra), os avisos de "não aplicado" em lista, `published: false` como "rolado, mas não chegou à mesa" com "copiar o texto", e "local, não verificada" na local. Popover ao lado do botão no desktop e `Sheet` de baixo no celular (`useMediaQuery`). Uma região `aria-live="polite"` fora do painel anuncia "Furtividade: 17" (o painel pode fechar sem perder o anúncio). Animação só com `motion-safe:`; com "reduzir movimento", nada se move.
13. **Botões.** Cada botão de dado é um `Button` com alvo de 44 px no mínimo (`size-11`), separado do nome e do valor, com `aria-label` "Rolar {o quê}" mais o modo e o destino quando não são os padrões ("Rolar Furtividade com vantagem para Mesa X"). Enquanto a rota responde, o botão fica ocupado (`aria-busy`) e não dispara de novo.
14. **Falha e rolagem local.** Rede caída ou 5xx: o painel diz o que falhou e oferece "rolar localmente". **Tempo esgotado (revisão):** o servidor pode já ter rolado e publicado; o painel diz "pode ter chegado à mesa", e se o próprio evento `roll` chegar pelo canal (o `actorId` e o `what` são da pessoa, dentro da janela da espera), ele vira o resultado oficial e a opção local some. A opção local só acontece com o toque e usa `sheetRoll` com a ficha da tela e o mesmo modo. 4xx (proibido, inválido, limite) não oferece local: é recusa, não falha. A local nunca chama a rota, nunca vai ao canal e não oferece "aplicar ao combate". No `/demo`, toda rolagem é local desde o primeiro toque, com a marca, e não há seletor de destino.
15. **Aplicar ao combate.** Só num resultado oficial de `initiative` com destino `party:X` e `inCombat` verdadeiro (o personagem é participante daquele combate):
    - jogador: a linha `isMine` com o `characterId` da ficha em `turns`, por `setMyInitiative`;
    - mestre (NPC): a linha de `rows` com o `characterId`; com mais de um participante da mesma ficha, um menu com os nomes, para o mestre escolher; nunca todos de uma vez;
    - total fora de −10 a 99: botão desabilitado com o motivo.
      O número aplicado é o total que o servidor rolou; a gravação usa a permissão que já existe (o jogador já pode digitar qualquer número ali, então nada novo se confia ao cliente).
16. **Textos.** `messages/en.json` e `messages/pt.json`, em `rolls` (que a #364 cria com `rolls.parts`): `rolls.battle.*`, `rolls.target.*`, `rolls.result.*`, `rolls.warnings.<code>` (com `{condition}`, `{level}`, `{effect}`, `{property}`), `rolls.history.*`, `rolls.local.*`, `rolls.free.*`, e `characters.tabs.battle`. Os nomes das condições e das propriedades vêm do conteúdo e das mensagens que já existem.
17. **Mutação.** `roll-history.ts`, `roll-target.ts` e `sheet-roll.ts` entram no `mutate` do Stryker e no `test/mutation-baseline.json`.

## Fora desta issue

- Rolagem escondida, recibo e revelar; rolador do mestre na tela da mesa; mestre rolando pela ficha de outra pessoa (#367, seções 9 e 12).
- Botões de rolar no Status (depois da Batalha testada, dona).
- Opção `halfProficiency` na ficha e a percepção passiva nova no Status (mudanças de ficha, dona).
- CA automática pela armadura equipada (FICHA-12).
- Histórico persistente, sincronizado ou auditável (desenho, seção 10).
- Escutar rolagens da mesa fora da aba Batalha (a tela da mesa ganha o feed na #367).
- Repetir a publicação de um resultado (`published: false`).
- Marca de "Ataque Desarmado" nas ações salvas (ver abaixo).

## Para a dona e para as PRs de dependência

**Decisões da dona (09/12), aprovadas sem nova descoberta de produto:**

1. **Nome da ação salva:** a mesa vê o nome escrito pela pessoa quando existe; sem nome, o nome gerado ("Ataque (Adaga)"). A ação e a mecânica de baixo continuam ditas (o item, acerto ou dano), para ficar claro o que foi rolado. Muda a decisão 7: o evento público ganha o rótulo da ação (`label`), montado pelo servidor a partir da ação salva na ficha, nunca vindo do cliente.
2. **De onde chegam as rolagens:** só da mesa marcada; trocar a mesa troca a assinatura. Sem feed entre mesas na v1.
3. **Implementação:** as 10 tarefas, depois que #392 e #394 entrarem na `main`. A Batalha continua só leitura.
4. **Segurança:** o servidor é quem garante vínculo e autorização: a rota autoriza cada rolagem pela tabela da seção 7, e o Realtime só deixa entrar no canal quem passa na política `party_channel_listen` (RLS). Fechar o canal no cliente quando o vínculo cai é só uma camada a mais, nunca o único mecanismo; o resíduo aceito na #392 (o socket já aberto até reconectar ou renovar o token) continua registrado.
5. **Escopo:** entram rolar ações, a resolução de classe igual no servidor e na tela, a marca `unarmed` nas ações salvas e a arma da Mirela no demo. Nada de gestão de combate.

**O que as PRs de dependência precisam (ou esta issue faz):**

1. **`action:` na rota:** nenhuma das duas implementa. Tasks 1 e 2 são trabalho de servidor que a #364 e a #365 deixaram; o plano as põe na frente, para poderem sair como um PR próprio antes da tela (ou como commits a mais na #394), se a dona preferir não fugir da regra "uma issue, um PR" com um PR grande. Padrão do plano: um PR só, com as Tasks 1 e 2 primeiro.
2. **Ataque Desarmado (seção 4, F18):** o desenho manda aplicar a faixa de crítico do Campeão "à ação salva marcada como Ataque Desarmado", mas `SavedAction` (#394) não tem essa marca. Entra nesta issue (decisão 5 da dona): `unarmed?: true` no schema de `SavedAction`, só de adição no JSON, e um campo no diálogo da ação; a faixa de crítico do Campeão vale para a ação marcada.
3. **Demo (revisão):** o demo responde 404 a `/api/content/classes` de propósito (`demo/transport.unit.test.ts`), e a #394 marca `equipped: false` em todos os itens do demo (`demo/data/build.ts`). Sem mudança, a Batalha do demo não teria ataques nem regras de classe. Esta issue equipa uma arma da Mirela nos dados do demo e serve o conteúdo de classe que a Batalha lê (Task 7); muda as baselines do demo só onde a Mochila mostra o selo de equipado.
4. **Condições no acerto:** a #364 deixou para a #365, que não fez; entram aqui (decisão 5).
5. **`usePartyChannel` e o resíduo de quem sai da mesa:** tratados aqui (decisões 9 e 10), sem mudar a #392.

## Aceite da #366 → tarefa

| Aceite                                                                                        | Tarefa                                                              |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Seletor normal/vantagem/desvantagem antes de rolar; dano com crítico                          | Task 7 (componente) e Task 9 (e2e)                                  |
| Seletor de destino com a precedência da F17; preferência salva só como sugestão               | Task 3 (rota de destinos), Task 6 (função pura, seletor) e Task 9   |
| Preferência antiga nunca publica em outra mesa                                                | Task 6 (teste da função e do componente) e Task 9 (e2e)             |
| Histórico de 100 por conta no `localStorage`, 7 dias, limpo no logout; demo isolado           | Task 4                                                              |
| Sem `localStorage`, a aba funciona sem histórico                                              | Task 4 (unidade com `localStorage` que lança) e Task 7 (componente) |
| Rolagem local só com toque explícito, marcada "local, não verificada"                         | Task 4 (`local-roll.ts`) e Task 7 (painel de falha)                 |
| "Aplicar ao combate" na iniciativa pelos dois caminhos (M8)                                   | Task 8 e Task 9                                                     |
| Botões de 44 px, rótulos para leitor de tela, `aria-live`, sem animação com reduzir movimento | Task 7 (componente) e Task 9 (axe, medida do alvo, `reducedMotion`) |
| Textos em `messages/en.json` e `messages/pt.json`                                             | Tasks 2, 6, 7 e 8; `hardcoded-text.unit.test.ts`                    |
| Conferido no app, celular e desktop, tema escuro e claro                                      | Task 10                                                             |
| Testes: componentes (seletores, resultado, histórico)                                         | Tasks 6 e 7                                                         |
| e2e: perícia com vantagem e a soma, ataque e dano crítico, aplicar iniciativa                 | Task 9                                                              |
| Baselines visuais (com tema claro) e axe                                                      | Task 9                                                              |

## Tarefas

A issue é um PR (regra do épico); as tarefas são commits dentro dele, cada uma com os testes primeiro (TDD).

### Task 1: montagem da rolagem no sistema (`shared/systems/dnd5e/dice/sheet-roll.ts`)

Arquivos: `shared/systems/dnd5e/dice/sheet-roll.ts` (novo), `sheet-roll.unit.test.ts`, `sheet-roll.property.unit.test.ts`; a função única da classe da ficha em `shared/systems/dnd5e/` (junto de `matchCharacterClass`); `src/backend/contexts/rolls/dnd5e/roll-sheet.ts` (adaptador da entidade); `src/backend/contexts/rolls/dnd5e/dnd5e-roller.ts` (passa a chamar o novo).

- [ ] Teste primeiro (`sheet-roll.unit.test.ts`): para `save:DEX`, `check:STR`, `skill:stealth`, `skill:sleight-of-hand`, `initiative` e `free:1d20 + DEX`, a fórmula, o tipo, as partes com rótulo, o `minPrincipal` do Talento Confiável e os avisos de regra são os mesmos que o `Dnd5eRoller` da #364 devolve hoje para a mesma ficha (Bardo 2014 e 2024, Ladino 11, Campeão 2014 e 2024, ficha sem edição). `what` desconhecido lança o mesmo erro tipado.
- [ ] `RollSheet` (o retrato), com o adaptador do servidor (`rolls/dnd5e/roll-sheet.ts`, de `DnD5eCharacter`) e o do cliente (`lib/rolls/dnd5e/`, do DTO da ficha), e teste de que os dois dão o mesmo retrato para a mesma ficha, inclusive com a classe escrita pelo nome traduzido ("Bardo") e em texto livre que não é classe.
- [ ] `checkDisplay(sheet, what)`: o total sem o d20 e, quando há meia proficiência, `{ half: 2, base: 0, rule }` para a tela mostrar `(+2) 0` com a dica (seção 4, "Exibição").
- [ ] Propriedade: para toda ficha gerada (`test/helpers/dnd5e-arbitraries.ts`), o total de `evaluate` com o d20 fixo em 10 menos 10 é igual a `checkDisplay`.
- [ ] `Dnd5eRoller` refeito em cima de `sheetRoll`; `dnd5e-roller.unit.test.ts` e `roll.use-case.unit.test.ts` passam **sem diff**.

### Task 2: ações na rota de rolagem

Arquivos: `shared/systems/dnd5e/dice/sheet-roll.ts` (ações), `src/backend/contexts/rolls/dnd5e/dnd5e-roller.ts`, `src/backend/contexts/rolls/dnd5e/condition-effects.ts`, `src/backend/contexts/rolls/domain/RollError.ts`, `src/backend/contexts/rolls/domain/system-roller.ts` (`SystemRollInput` com as pilhas e o catálogo), `src/backend/contexts/rolls/domain/roll-views.ts` (`critRange` só na privada), `src/backend/contexts/rolls/application/roll.use-case.ts` (`freeRoll` e os fatos novos), `src/backend/contexts/rolls/domain/roll-facts.repo.ts`, `src/backend/contexts/rolls/infrastructure/supabase-roll-facts.repository.ts`, `app/api/rolls/route.integration.test.ts`, `messages/{en,pt}.json`, `src/backend/contexts/error-codes.unit.test.ts`.

- [ ] Teste primeiro (`sheet-roll.unit.test.ts`): `action:gen:…:melee:attack` de uma adaga equipada com e sem proficiência (aviso `weapon-not-proficient`), acuidade escolhendo o maior na hora (F13), salva com fórmula própria (só a fórmula), `damage:0` e `damage:1` (versátil), `damage:2` inexistente, crítico dobra só os dados, faixa 19 do Campeão nível 3 nas geradas e na salva com `itemRef` de arma, salva sem item com faixa < 20 (aviso `crit-range-not-applied`), propriedade pesada com e sem a condição da edição (aviso só quando vale), `critRange` na resposta privada e fora do evento público (teste em `roll-views.unit.test.ts`), `action:` sem personagem dá `roll_error_character_required`, id não equipado (`roll_error_item_not_equipped`), id desconhecido (`roll_error_unknown_roll`). Um teste com o maior id gerado do conteúdo das duas fontes prova que o `what` cabe no limite de 140 do schema.
- [ ] Conferir no texto de `content/dnd5e/srd-5.1/conditions.json` e `srd-5.2/conditions.json` o efeito de cada condição em jogada de ataque, escrever a linha `attack` da tabela de `condition-effects.ts` (teste por condição e por edição, como os da #364) e anotar no plano a tabela conferida.
- [ ] `RollFactsRepo` lê também as pilhas dos containers do personagem (`backpack`, `chest`) com `equipped`, pelo cliente da pessoa, no mesmo passo dos outros fatos; o catálogo de itens e as classes vêm do container.
- [ ] `roll_error_item_not_equipped` com texto em `common.errors` (en e pt) e na lista do `error-codes.unit.test.ts`; textos de `rolls.warnings.*` para os três avisos novos.
- [ ] Integração (`route.integration.test.ts`): a dona rola o acerto e o dano de uma arma equipada para `self` e para a mesa (o evento público chega sem `warnings` e com o `what` do id); a arma desequipada dá 400; o mestre rola a ação de um NPC dele para a mesa; um colega de mesa recebe 404 ao tentar a ação de outra ficha.

- [ ] **Decisões da dona (09/12):** o evento público da ação leva `label` (o nome escrito na ação salva, senão o gerado), montado no servidor pela ficha; teste na integração que compara o `label` do evento com o da ficha e prova que o cliente não escolhe o rótulo. `unarmed?: true` em `SavedAction` (schema, validação, ida e volta da ficha) e a faixa do Campeão aplicada à ação marcada, com teste nas duas edições.

### Task 3: destinos de rolagem (`GET /api/characters/:id/roll-targets`)

Arquivos: `src/backend/contexts/rolls/application/roll-targets.use-case.ts`, `domain/roll-targets.repo.ts`, `infrastructure/supabase-roll-targets.repository.ts`, `interfaces/rolls.api.ts`, `app/api/characters/[id]/roll-targets/route.ts` (+ `route.unit.test.ts`, `route.integration.test.ts`), `test/helpers/mock-api.ts`.

- [ ] Teste primeiro (unidade, portas falsas): dona de personagem de jogador em duas mesas, uma com combate e o personagem nele (`inCombat`), outra com combate sem ele; NPC do mestre com duas mesas, uma com combate sem o NPC (`inCombat: false`); personagem não levado; membro que saiu; NPC do mestre (todas as mesas dele); ficha que a pessoa não lê (404).
- [ ] Integração com o banco real: a lista de cada pessoa; para cada mesa listada, `POST /api/rolls` com `party:<id>` passa; para uma fora da lista, 403 ou 404 (coerência com `authorizeRoll`).
- [ ] Rota com `withAuth`, sem cache.

### Task 4: histórico, rolagem local e o pedido à rota (cliente)

Arquivos: `src/frontend/lib/rolls/roll-history.ts` (+ teste), `src/frontend/lib/rolls/dnd5e/local-roll.ts` (+ teste), `src/frontend/hooks/useRoll.ts` (+ teste), `src/frontend/hooks/useRollHistory.ts` (+ teste), `src/frontend/hooks/useAuth.ts` (limpar ao sair), `src/frontend/demo/DemoContext.tsx` (limpar o do demo).

- [ ] Teste primeiro (`roll-history.unit.test.ts`, relógio injetado): grava e lê; 101ª entrada tira a mais velha; entrada de 7 dias e 1 ms sai ao ler e ao gravar; dedupe pelo `id` (a própria resposta e o evento do canal com o mesmo `rollId` viram uma, nas duas ordens de chegada, e a que fica tem os avisos da resposta privada); chaves separadas por conta e a do demo; JSON quebrado e `v: 2` recomeçam vazio; `localStorage` que lança em `getItem`, `setItem` e no acesso ao objeto não lança para fora (`available: false`).
- [ ] `clearRollStorage()`: apaga `rpgworld:rolls:*` e `rpgworld:roll-target:*`; teste. `signOut` chama antes de recarregar (teste em `useAuth.unit.test.ts`); o `DemoProvider` apaga `rpgworld:rolls:demo` ao desmontar, e o layout do app fora do demo apaga ao montar (teste).
- [ ] `local-roll.ts`: `rollLocally(sheet, what, mode)` com `sheetRoll` + `evaluate`, resultado com `local: true`, `id: local:<uuid>`, sem `published`, sem avisos de condição (não há mesa). Teste com gerador injetado: a mesma ficha e os mesmos dados dão a mesma soma que a rota (comparando com `Dnd5eRoller` no mesmo teste).
- [ ] `useRoll`: `POST /api/rolls`; classifica o erro em `refused` (4xx, com o código traduzido e o `retryAfter` do 429), `failed` (rede, 5xx; oferece local) ou `unknown` (tempo esgotado: "pode ter chegado à mesa", oferece local e troca pelo próprio evento `roll` se ele chegar); grava no histórico; teste com `rpgWorldApi` falso.
- [ ] `useRollHistory`: lista da conta (ou do demo), atualiza no evento `storage`; teste.

### Task 5: evento `roll` no canal e quem sai da mesa

Arquivos: `src/frontend/hooks/usePartyChannel.ts` (+ teste), `src/frontend/lib/rolls/public-roll.schema.ts` (+ teste), `src/frontend/lib/query-keys.ts`, `src/frontend/hooks/useRollTargets.ts` (+ teste), `src/backend/contexts/parties/infrastructure/party-realtime.integration.test.ts` (ou `app/api/rolls/route.integration.test.ts`).

- [ ] Teste primeiro (`usePartyChannel.unit.test.tsx`): com `onRoll`, o `roll` válido chama o callback uma vez por `rollId`; payload inválido é ignorado; sem `onRoll`, nada muda para quem já usa o hook (os testes de hoje passam sem diff).
- [ ] Schema Zod do `PublicRoll` (o tipo vem do contexto `rolls`, só o tipo) com teste de que um campo `warnings` vindo no evento é descartado, não mostrado.
- [ ] O aviso `party` invalida também `rollTargetsQueryKey`. `useRollTargets(characterId)` e o componente que assina: quando a mesa marcada some da lista, a assinatura desmonta (o canal é removido; teste com o cliente falso conferindo `removeChannel`) e o seletor volta para "só para mim" com o aviso.
- [ ] Integração com o Realtime local: membro tirado da mesa com a Batalha aberta deixa de ter a mesa na lista e o canal é removido (cliente honesto). Opcional, com no máximo uma hora: conferir se a renovação do token (`setAuth`) faz o Realtime parar de entregar `roll` a um cliente que não saiu do canal, e anotar o resultado; não bloqueia a tarefa e não muda o desenho.

### Task 6: seletor de destino

Arquivos: `src/frontend/lib/rolls/roll-target.ts` (+ teste), `src/frontend/components/character/battle/RollTargetPicker.tsx` (+ teste), `src/frontend/components/character/sheet/useSheetTabs.ts` (+ teste), os links da mesa para a própria ficha (`CombatRow.tsx`, `MyPartyCharacters.tsx` ou onde o levantamento achar), `messages/{en,pt}.json`.

- [ ] Teste primeiro (`roll-target.unit.test.ts`), uma linha por caso da F17: escolha agora vence tudo; navegação vence a inicial, se a mesa está na lista; navegação de uma mesa fora da lista é ignorada; uma mesa com o personagem no combate (`inCombat`) vem marcada; uma mesa com combate sem o personagem (NPC de um mestre) **não** vem marcada; duas com o personagem em combate → `self`; nenhuma → `self`; escolha agora de uma mesa que saiu da lista → cai para o próximo nível; **preferência salva nunca entra** (com preferência de X e nada mais, o resultado é `self`).
- [ ] Preferência por personagem (`rpgworld:roll-target:<userId>:<characterId>`), lida e gravada em `try/catch`; a sugestão só aparece se a mesa ainda está na lista.
- [ ] Componente (`RollTargetPicker.unit.test.tsx`): só aparece com destinos; mostra "última vez: Mesa X" sem marcar; mostra sempre "para: …" ou "só para mim"; navegável por teclado; com `live: false` e destino de mesa, mostra "a conexão com a mesa caiu; rolagens podem faltar".
- [ ] `?party=<id>` nos links da mesa para a própria ficha; `useSheetTabs` mantém o parâmetro entre as abas (teste).

### Task 7: a aba Batalha

Arquivos: `src/frontend/types/character-sheet.ts`, `useSheetTabs.ts`, `SheetTabBar.tsx` (se precisar caber 5), páginas `app/[locale]/(app)/(dashboard)/system/[system_name]/character/[id]/battle/page.tsx` e `app/[locale]/(demo)/demo/characters/[id]/battle/page.tsx` (reexporta); componentes em `src/frontend/components/character/battle/`: `BattleView.tsx`, `BattleVitals.tsx`, `RollModePicker.tsx`, `dnd5e/ChecksList.tsx` (salvaguardas, perícias, atributos), `dnd5e/AttacksList.tsx`, `dnd5e/FreeRoller.tsx`, `RollButton.tsx`, `RollResultPanel.tsx`, `RollSum.tsx`, `RollHistoryList.tsx`, `RollAnnouncer.tsx`; testes `*.unit.test.tsx` ao lado; `messages/{en,pt}.json`; demo: `src/frontend/demo/data/build.ts` (uma arma equipada da Mirela), `src/frontend/demo/transport.ts` (o conteúdo de classe que a Batalha lê, ou o caminho que o demo já usa para classes) e `demo-routes.unit.test.ts` (título da página da Batalha).

- [ ] Teste primeiro, por componente:
  - `RollModePicker`: três opções, normal por padrão, volta para normal depois de rolar; desabilitado com motivo no livre sem d20.
  - `RollButton`: `aria-label` com o quê, o modo e o destino; alvo de 44 px (classe e tamanho no DOM); ocupado enquanto espera; não dispara duas vezes.
  - `ChecksList`: os valores de `checkDisplay`, `(+2) 0` com a dica no Bardo; o botão manda o `what` certo (`skill:sleight-of-hand`).
  - `AttacksList`: as ações de `actionsOnSheet` com a ficha da tela (gerada, salva, oculta não aparece, substituída não aparece, sem item no fim); cada uma com acerto e dano; o dano vem com "crítico" marcado depois de um acerto crítico daquela ação, desmarcável, e só daquela; lembretes de propriedade mostrados pelo nome; nenhuma edição (sem campos, sem "Ajustar").
  - `RollResultPanel` e `RollSum`: total, partes traduzidas, d20 duplo com o que vale, `7→10`, "crítico (19–20, Crítico Aprimorado)" com `critRange`, 20 e 1 naturais com palavra e cor de token, avisos traduzidos (cada código), `published: false` com copiar, marca "local, não verificada", erro `failed` com "rolar localmente" (só rola no toque; teste de que a rota não é chamada de novo e de que nada local acontece sem o toque), erro `refused` sem a opção local.
  - `RollAnnouncer`: região `aria-live="polite"` com o texto do último resultado.
  - `RollHistoryList`: própria e da mesa com "quem rolou por qual personagem", "Mestre" quando quem rolou é o mestre da mesa (NPC ou fórmula livre), local marcada, vazio, e "histórico indisponível" sem `localStorage`.
  - `BattleView`: só leitura (nenhum `input` editável da ficha), sem seletor no demo, sem a aba na ficha do mestre lida pela mesa.
- [ ] `BattleVitals` com PV, CA, iniciativa e deslocamento pelos mesmos valores do Status (sem cálculo novo).
- [ ] `FreeRoller`: d4, d6, d8, d10, d12, d20, d100 e o campo de fórmula com os aliases do idioma (`toCanonical` antes de mandar, `toLocalized` para mostrar), erro do motor traduzido pelo `code` antes de mandar.
- [ ] Animação só em `motion-safe:`; cores só de token (o `design-tokens.unit.test.ts` passa).
- [ ] Demo: a Batalha da Mirela tem ao menos um ataque e as salvaguardas e perícias com as regras da classe; teste de componente com os dados do demo.

### Task 8: aplicar a iniciativa ao combate

Arquivos: `src/frontend/components/character/battle/ApplyInitiative.tsx` (+ teste), uso de `useEncounter` (sem mudar o hook, salvo o necessário para ler a linha certa).

- [ ] Teste primeiro: aparece só em resultado oficial de `initiative` com destino de mesa com combate e o personagem lá; nunca na local nem com `self`; jogador grava por `setMyInitiative` na linha `isMine` com o `characterId` da ficha; mestre com um participante grava por `updateParticipant`; com três goblins da mesma ficha, um menu com os nomes e grava só o escolhido; total fora de −10 a 99 desabilita com o motivo; erro da gravação mostra a mensagem que já existe; o participante é sempre do combate da mesa do destino.

### Task 9: e2e, baselines e acessibilidade

Arquivos: `e2e/battle.e2e.test.ts`, `e2e/battle.mobile.e2e.test.ts`, `e2e/visual/screens.visual.e2e.test.ts` e as baselines novas, `e2e/a11y.e2e.test.ts`, `e2e/a11y.mobile.e2e.test.ts`.

- [ ] e2e (`battle.e2e.test.ts`), com a rota de verdade:
  - rolar Furtividade com vantagem para "só para mim": a soma mostra os dois d20 e o que vale, e o modo volta para normal;
  - equipar uma adaga na Mochila, rolar o acerto na Batalha; marcar "crítico" e rolar o dano: o dano mostra os dados dobrados (o crítico natural não dá para forçar com dado real; o caso "marcado sozinho depois de um acerto crítico" fica no teste de componente);
  - personagem numa mesa com combate: o destino vem marcado, a rolagem de iniciativa chega a um segundo navegador (membro da mesa) uma vez só, e "aplicar ao combate" grava a iniciativa na linha do personagem (jogador); o mestre aplica a de um NPC dele;
  - preferência antiga: com a preferência de uma mesa salva e duas mesas com combate, o destino é "só para mim";
  - membro tirado da mesa com a Batalha aberta: o seletor volta para "só para mim" e a rolagem seguinte não chega à mesa;
  - tempo esgotado (`page.route` que segura a resposta até o limite): o painel diz "pode ter chegado à mesa";
  - sem rede (`context.setOffline(true)`): a falha oferece "rolar localmente"; só depois do toque aparece o resultado com a marca; nada chega à mesa;
  - sem `localStorage` (script de início que faz o acesso lançar): a aba rola e diz "histórico indisponível";
  - sair: depois do logout, a chave da conta não existe mais;
  - `/demo/characters/mirela/battle`: rola local, sem seletor, e a chave do demo some ao sair do demo.
- [ ] Celular (`battle.mobile.e2e.test.ts`): 5 abas na barra cabem a 320 px de largura sem rolagem horizontal, o resultado abre como folha de baixo, os botões medem 44 px ou mais (`boundingBox`).
- [ ] Movimento reduzido: `page.emulateMedia({ reducedMotion: 'reduce' })`. O `Sheet` e o `Popover` do `ui/` usam `animate-in` sem `motion-safe:` e a regra global só encurta a animação para 0,01 ms; então o teste confere, depois de a animação assentar, que nenhuma animação do painel passa de 0,01 ms e que o `animate-*` próprio da Batalha está só sob `motion-safe:`. Mudar o `ui/` fica fora desta issue.
- [ ] Baselines (`screens.visual.e2e.test.ts`), desktop e celular, escuro e claro: `sheet-battle` (aba sem resultado, com uma arma equipada, perícias e histórico vazio) e `sheet-battle-result` (painel aberto com vantagem e um aviso), com `/api/rolls` interceptado por `page.route` devolvendo um resultado fixo, para a imagem não depender do dado, e a hora das entradas do histórico mascarada (`mask`). As baselines das outras abas mudam só pela barra com 5 abas; atualizar com `npm run test:visual -- --update-snapshots` e conferir que a diferença é só a barra.
- [ ] axe: `/demo/characters/mirela/battle` na lista de páginas públicas (desktop e celular), a Batalha de uma pessoa logada com o painel aberto, e um `main`/`h1` por página.

### Task 10: docs, conferência e revisão

- [ ] `docs/INDEX.md`: o estado deste plano na tabela e a linha "Dados e rolagens" com a Batalha, o histórico e a rota de destinos.
- [ ] `.agents/rules/MAP_AND_STRUCTURE.md`: nada muda de pasta raiz; só se a pasta `battle/` precisar de menção.
- [ ] Stryker: `sheet-roll.ts`, `roll-history.ts` e `roll-target.ts` no `mutate`; mutantes vivos viram teste; `npm run test:mutation:baseline`.
- [ ] `npx tsc --noEmit`, `npm run lint`, `npm run knip`, unidade inteira, integração e e2e pela fila.
- [ ] Conferir no app: celular e desktop, tema escuro e claro, com uma ficha de Bardo 2014 (meia proficiência), um Campeão 2024 (aviso do Atleta), uma arma equipada, uma mesa com combate e um segundo navegador na mesa; leitor de tela no anúncio do resultado. Prints no PR.
- [ ] Revisão independente do PR; achados conferidos e corrigidos aqui, com a seção "Na execução".

## Revisão independente do plano (09/12)

Revisão contra o desenho e as duas branches de dependência: sem bloqueio; os achados procederam e foram incorporados acima.

- **Corrigido:** arquivos novos que importam o sistema ficam em pastas `dnd5e/` e o adaptador da entidade fica no backend (catraca); a classe da ficha por uma função única no servidor e no cliente (o texto "Bardo" dava somas diferentes); `inCombat` nos destinos, para o NPC do mestre não ser publicado sem escolha numa mesa em combate; a faixa de crítico na soma (`critRange`, só na resposta privada); o demo sem armas equipadas e sem conteúdo de classe; a resposta privada substitui a cópia pública no histórico; "Mestre" pelo `actorId`, não pelo `characterId: null`; arquivos e mudanças que faltavam na Task 2 (`freeRoll`, `SystemRollInput`, a linha de ataque fora do "afeta algum d20"); avisos de propriedade só quando valem; os testes de layout a 320 px e de movimento reduzido no Playwright, a hora do histórico mascarada na baseline; o tempo esgotado tratado como "pode ter chegado à mesa".
- **Escopo:** as Tasks 1 e 2 são trabalho de servidor deixado pela #364 e pela #365; ficam primeiro e podem virar um PR próprio (ver "Para a dona e para as PRs de dependência", item 1).

## Na execução (09/12)

O que a implementação decidiu ou achou, além do plano. Nada aqui é decisão de produto; tudo é revisável no PR.

- **Classe por uma função só (Task 1):** `matchClassId` (`shared/systems/dnd5e/class-match.ts`) reconhece o id e os nomes em pt e es; o cliente (`matchCharacterClass`) delega a ela por `src/frontend/lib/dnd5e-class-match.ts`. **Muda a soma oficial** de fichas com a classe escrita pelo nome traduzido ("Bardo"): a rota passa a aplicar as regras da classe, como a ficha já mostrava. É correção; vai escrito no PR.
- **Adaptador do cliente:** não há arquivo à parte; a Batalha usa `rollSheetOf` direto com a ficha da tela (os campos são os mesmos da entidade). O do servidor é `rollSheetOfCharacter`, em `src/backend/contexts/rolls/dnd5e/roll-sheet.ts`.
- **Condições no acerto (Task 2), conferidas em `conditions.json` das duas fontes:** Cego, Amedrontado, Envenenado, Caído e Contido dão desvantagem nas duas edições; Invisível dá vantagem nas duas; Agarrado dá desvantagem só em 2024; Exaustão em 2014 dá desvantagem a partir do nível 3, em 2024 −2 por nível. Paralisado, Atordoado, Inconsciente e Petrificado só mudam ataques **contra** a criatura: sem aviso. A linha `attack` fica fora do "afeta algum d20" da fórmula livre.
- **Pesada:** a regra não está no conteúdo (`items.json` só tem o código `H`); foi escrita pelo texto do SRD 5.1 ("Small creatures have disadvantage...") e do SRD 5.2.1 (FOR para corpo a corpo, DES para distância, abaixo de 13). Criatura Pequena em 2014: gnomo e halfling, pela raça escrita na ficha (en ou pt).
- **Maestria sem aviso:** nenhuma das 8 muda a soma da rolagem em curso (Graze é dano num erro; Vex vale para a próxima). O `ItemDto` não traz `mastery`.
- **Evento público:** ganha `label` (o nome escrito da ação salva) e `itemRef` (o item da ação salva), montados pelo servidor; a ação gerada não leva `label` (cada um vê o nome gerado no próprio idioma). O `critRange` fica só na resposta privada. O código `roll_error_unsupported` saiu (a mensagem fica, para o app publicado).
- **Resíduo de quem sai da mesa (Task 5), conferido no Realtime local:** um membro tirado da mesa com o canal aberto **continua recebendo** o `roll`, e `setAuth()` com o mesmo token não muda isso. O resíduo da #392 continua como estava (até reconectar ou o token vencer). No cliente honesto, o aviso `party` refaz a lista de destinos, e a mesa que sai da lista fecha o canal (`useTargetChannel`).
- **Contexto de navegação (Task 6):** `?party=` só é aceito com o formato de uuid; leva o contexto a linha do combate (NPC do mestre), "meus personagens" da mesa e o "Editar ficha" do painel da ficha.
- **Arquivos (Task 7):** a `BattleView` ficou em `battle/dnd5e/` (lê `SheetRollError` do sistema), junto de `useSheetRolls` e `useRollLabel`. O resultado abre num `Popover` ancorado no botão (`PopoverAnchor` com `virtualRef`, acrescentado ao `ui/popover.tsx`) a partir de 768 px, e numa folha de baixo no celular.
- **Modo na fórmula livre:** o seletor normal/vantagem/desvantagem fica no topo e vale para a próxima rolagem; uma fórmula livre sem exatamente um d20 rola normal e diz o motivo embaixo do campo, em vez de desabilitar o seletor de toda a aba.
- **Vários participantes da mesma ficha (Task 8):** os nomes aparecem como botões num grupo ("Aplicar ao combate, para:"), um por participante, em vez de um menu suspenso dentro do painel.
- **Demo:** os dados do demo levam o conteúdo de classe dos heróis em 2014 (`DemoData.classes`), servido em `/api/content/classes`; só a Batalha pede a classe com a edição da regra (a ficha sem edição segue 2014), então o Status do demo não muda. A cimitarra da Mirela vem equipada.
- **A Batalha mostra a ficha da tela; a rota rola a ficha salva.** Com mudanças não salvas em outra aba da ficha, o número mostrado pode diferir do rolado até salvar.
- **Atributo que falta vale 10 (Task 9):** o e2e achou que uma ficha nova só guarda os atributos que alguém mudou, e a rolagem local falhava (`unknown-tag`). `rollSheetOf` agora lê o que falta como 10, como a entidade do servidor já fazia; a soma local e a da rota continuam iguais.
- **Selo "Equipada" fora do botão da linha (Task 9):** com a cimitarra equipada no demo, o axe apontou que o texto visível do botão de detalhes ("Cimitarra Equipada") não estava no nome dele ("Detalhes de Cimitarra"). O selo passou para o lado do botão, sem mudar o visual.
- **Testes na entrega:** unitários 4841; e2e da Batalha, do celular, do axe (desktop e celular), da mochila, das ações e do demo verdes (um teste do axe da mesa sem mestre passou de novo sozinho); visuais regravados (só a barra de cinco abas mudou nas outras telas do celular); integração 544 (os dois testes de rota passaram a carregar a rota de novo, porque a suíte compartilha módulos entre arquivos e a rota ficava com o `cookies` de outro arquivo); mutação 90,75% no total, `roll-target.ts` 93,5% e `roll-history.ts` 75,4%.

### Depois das duas revisões independentes (09/12)

- **Evento antes do tempo esgotado:** o servidor publica o `roll` antes de responder, então num tempo esgotado o próprio evento já podia ter chegado (e o canal o descarta como repetido). A Batalha guarda os eventos próprios que ouviu; ao dar "incerto", procura um do mesmo `what` ouvido desde o pedido e mostra como a resposta oficial (com "aplicar ao combate" na iniciativa).
- **Crítico em todas as linhas de dano (corrige a decisão 11):** o crítico de um acerto vale para cada linha de dano daquela ação; a marca só sai no próximo acerto dela (crítico marca de novo, comum limpa) ou quando a pessoa desmarca. Antes saía depois da primeira linha, e a segunda rolava comum.
- **Destinos que acompanham o combate:** o aviso `encounter` também refaz os destinos (`inCombat`). Com "só para mim" a Batalha não ouve canal nenhum, então os destinos são lidos de novo a cada 30 s com a aba visível (`refetchInterval` do TanStack, que para em segundo plano). Foi o jeito mais simples: abrir um canal por mesa só para os avisos custaria uma assinatura por mesa.
- **Rolagem ocupada:** um segundo pedido com outro a caminho volta antes de mexer no "rolando" e no modo escolhido (a interface já desabilitava os botões; ficou também na Batalha).
- **Mesa escolhida que sai da lista:** a escolha vira "só para mim", com o aviso, em vez de cair numa outra mesa em combate; a mesa que volta à lista não é marcada sozinha.
- **Limite na lista de destinos:** `GET /api/characters/:id/roll-targets` tem contagem própria, 120 por minuto por pessoa, antes de qualquer leitura, com a mesma resposta 429 (`roll_error_rate_limited`, `retryAfter`) da rolagem. As leituras de combate continuam uma por mesa, em paralelo: do lado do jogador é a função `encounter_turns`, uma mesa por chamada; juntar pede uma função nova no banco (migration), que fica para quando uma pessoa tiver muitas mesas.
- **Testes depois das revisões:** unitários 4866, integração 545, e2e 65 (o teste do axe da mesa sem mestre esgotou o tempo de novo na suíte e passou sozinho, como antes), visuais 26 sem mudança, mutação 90,76% no total (os módulos de rolagem sem mudança de nota).
- **O que o NPC publica (dona, 09/12, depois da #395):** nem o nome do NPC, nem o da ação, nem o da arma vão no evento público, só o mestre, a categoria, os dados, os modificadores e o total. A regra está na [seção 7 do desenho](../superpowers/specs/2026-12-05-rolagens-design.md#publicar-na-mesa-revisão-f3).
