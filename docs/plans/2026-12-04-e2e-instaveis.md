# E2E instáveis reincidentes (#306)

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** a Rebeca mandou começar em 04/12; Task 1 feita no mesmo dia (20/20 com o gancho novo) e entregue no #355. Falta só o critério das 4 semanas da caça semanal: em 08/12 as caças de 30/11 e 07/12 tinham passado, a de 07/12 já com o #355; contando dela, as 4 semanas fecham com a caça de 28/12.

**Objetivo:** fechar o que ainda falta da #306 sem mudar `retries` nem `failOnFlakyTests` (fora do escopo da issue).

## O que a reprodução mostrou (04/12)

Na `main` de 04/12 (`dbea2ecb`, #349), com o comando da própria issue (`npm run test:e2e:ci-like -- <arquivo>:<linha> --repeat-each=20 --retries=0`, 2 CPUs como no CI, pela fila `ship_queue.py run`), os 7 testes suspeitos passaram **140 de 140** vezes, em 4,2 min:

| Teste da issue                                                        | Linha hoje | 20×        | Situação no código                                                                                              |
| --------------------------------------------------------------------- | ---------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| `layout-bars.mobile.spec.ts:23` (rodapé atrás da barra de abas)       | 23         | 20/20      | já usa `getByRole` e `expect.poll`                                                                              |
| `layout-bars.mobile.spec.ts:147` (números do card de combate)         | 150        | 20/20      | **ainda usa `#sheet-hit-dice` + `xpath=../..`** (linha 154), o localizador que a issue diz achar dois elementos |
| `party-table.spec.ts:199` (erro no console)                           | 173 e 202  | 20/20 cada | a linha mudou; rodaram os dois candidatos                                                                       |
| `parties.spec.ts:109` (`getByText('Mesa Aberta')` pegava o `<title>`) | 109        | 20/20      | já corrigido: `getByRole('heading', { name: 'Mesa Aberta' })`                                                   |
| `class-resources.spec.ts:3` (dois h2 com o mesmo texto)               | 3          | 20/20      | escopo em `#sheet-resources`                                                                                    |
| `offline-save.spec.ts:241` (toast duplicava o texto)                  | 241        | 20/20      | já corrigido pelo #270: escopo na região `Notifications`                                                        |

A caça semanal (`e2e-flake-hunt.yml`) de 30/11 também passou. As falhas do `test.yml` desde 26/11 são de PRs do dependabot e do Weblate, no passo de instalar o Playwright, não de testes instáveis.

**Conclusão:** só um localizador frágil continua no código. 20 repetições sem falha não provam que a corrida sumiu; por isso a tarefa troca o localizador em vez de esperar ele falhar de novo.

## Decisões

Do Claude (conferir):

1. **Uma tarefa só.** Os outros cinco já estão corrigidos no código; refazer não muda nada.
2. **Trocar a profundidade do DOM por um gancho estável.** `locator('#sheet-hit-dice').locator('xpath=../..')` depende de quantos `div` existem entre o bloco e a grade, e acha dois elementos quando a ficha aparece duas vezes durante a hidratação (`RULES_REFERENCE.md` §11, o caso dos "dois campos AC"). A grade do card ganha um `data-testid="combat-stats"` em `CombatStatsSection.tsx`, e o teste usa `page.getByTestId('combat-stats')`. Se a reprodução mostrar a grade duplicada, é um bug do app (§11), e a tarefa para e vira um cartão, sem `.first()`.
3. **O segundo critério de aceite da issue** ("a caça semanal não acusa nenhum deles por 4 semanas") depende só de tempo. Fica para o `issue-pm` conferir e propor o fechamento, com a resposta da Rebeca.

## Restrições globais

- Não mudar `retries`, `failOnFlakyTests` nem `playwright.config.ts`.
- Nada de `.first()`, `.nth()`, `test.skip`, `test.fixme` nem tempo de espera fixo para fazer o teste passar.
- Tudo que roda e2e passa por `ship_queue.py run` (a fila de testes da máquina).
- Commit: assunto em português e inglês, com `#306`.

## Pontos para a revisão

- O `data-testid` fica na grade que já existe; nenhuma mudança visual (as baselines de `e2e/visual` não podem mudar).
- O teste continua conferindo a mesma coisa: nenhum número cortado no card e o `+` do PV dentro do card.

### Task 1: gancho estável para o card de combate

**Arquivos:** `src/frontend/components/character/stats/CombatStatsSection.tsx`, `e2e/layout-bars.mobile.spec.ts`.

- [x] **Passo 1:** em `CombatStatsSection.tsx`, pôr `data-testid="combat-stats"` no elemento raiz da grade que contém os `StatBlock` (o `return` que começa com o comentário "Columns by the card's own width").
- [x] **Passo 2:** em `layout-bars.mobile.spec.ts`, no teste `os números do card de combate cabem inteiros`, trocar `page.locator('#sheet-hit-dice').locator('xpath=../..')` por `page.getByTestId('combat-stats')`. O resto do teste não muda.
- [x] **Passo 3:** rodar `npm run test:unit -- CombatStatsSection` e `npx tsc --noEmit`. Esperado: verde.
- [x] **Passo 4:** rodar, pela fila, `npm run test:e2e:ci-like -- e2e/layout-bars.mobile.spec.ts:150 --repeat-each=20 --retries=0`. Esperado: 20/20.
- [x] **Passo 5:** rodar `npm run test:visual` para o card de combate (ou a suíte visual inteira, se não der para filtrar). Esperado: nenhuma baseline muda. Feito em 08/12 na `main` com o #355: a suíte inteira, 22 de 22, nenhuma baseline mudou.
- [x] **Passo 6:** commit `test(e2e): card de combate por um gancho estável, não pela profundidade do DOM / combat card through a stable hook, not DOM depth (#306)`.

## O card de combate duas vezes (15/12)

O teste do card de combate falhou no CI do #417, nas duas tentativas, com dois `combat-stats` na página. O localizador da Task 1 estava certo: era o caso da decisão 2, **um defeito do app**, e já existia na `main`.

- **O que o trace mostrou:** o HTML da aba, mandado pelo servidor, ainda numa `div` escondida (`#S:…`), e outra cópia da aba já desenhada pelo navegador dentro do `main`.
- **Causa:** o `RollSessionProvider` (#401) fica acima do `Suspense` das abas e criava um valor de contexto novo a cada renderização. Logo depois de a página carregar, ele sempre renderiza de novo (o histórico salvo e as preferências da tela só existem no navegador), e o React jogava fora o HTML do servidor (`RULES_REFERENCE.md` §11).
- **Medido com um observador do DOM, na aba Status:** a aba saiu desenhada duas vezes em 3 de 15 aberturas na `main`, 1 de 15 no #417 e 0 de 60 com a correção.
- **Correção:** o contexto leva uma store fixa, lida com `useSyncExternalStore`, como o `SaveBarSlotProvider`. `RollSession.unit.test.tsx` reproduz o defeito sem depender de tempo. O teste e2e não mudou.

## Dívida: e2e instáveis em paralelo, na máquina local (09/12)

Registrada a pedido da dona, fora do escopo da #396. **A causa não está provada.**

| Rodada (09/12)                     | Processos | Resultado        | Carga da máquina                              |
| ---------------------------------- | --------- | ---------------- | --------------------------------------------- |
| Suíte completa, primeira           | 12        | 12 falhas em 273 | não medida durante a rodada                   |
| Imagens de referência, logo depois | 12        | 2 falhas em 26   | não medida durante a rodada                   |
| Só os arquivos das falhas          | 3         | 83 de 83         | 11 no início                                  |
| Suíte completa                     | 4         | 307 de 307       | com uma revisão de código rodando em paralelo |
| Suíte completa, código final       | 12        | 2 falhas em 311  | 7 no início, 35 no fim                        |
| Suíte completa, código final       | 4         | 311 de 311       | 35 no início                                  |

**O que se sabe**

- A máquina tem 24 núcleos e 15 GB de memória, e o Playwright usa 12 processos por padrão. No CI são três partes, e elas passaram.
- As falhas são, na maioria, tempo esgotado em páginas e chamadas à API. Na primeira rodada houve também uma conexão caída (`ECONNRESET`), um trace corrompido e um valor vazio num texto do combate (`combat.e2e.test.ts:209`).
- Dois testes falharam nas duas suítes com 12 processos: `parties.e2e.test.ts:26` (entrar pelo link e o mestre aprovar) e `resource-boxes.e2e.test.ts:4`.

**O que não se sabe**

- Passar com menos processos combina com falta de recurso na máquina, mas não prova que seja só isso: uma corrida real no app ou no teste também aparece mais sob carga.
- Não foi medido o que satura primeiro: CPU, memória, o servidor Next único ou o Supabase local.

**Próximo passo, quando virar tarefa:** repetir `parties:26` e `resource-boxes:4` com 12 processos até falhar, ler o trace e o log do servidor e só então decidir entre corrigir a corrida e limitar os processos locais. Não mudar `retries` nem `failOnFlakyTests` para esconder a falha.

## Duas causas provadas (16/12)

Duas rodadas da suíte inteira falharam em um teste cada, e as mesmas falhas apareciam na `main`. As duas causas são dos testes, não do app em produção. Nenhum `retry`, espera fixa ou asserção mudou.

**Conexão parada por 6 s (`ECONNRESET`)**

- O Node fecha uma conexão parada depois de 6 s (5 s do `keepAliveTimeout` mais 1 s de folga). Um teste que passa esse tempo exato só na tela reusa a conexão na próxima chamada por `page.request` e ela cai.
- Nos dois traces guardados, a chamada anterior na mesma conexão tinha sido 6010 e 6023 ms antes. Numa sonda só disso: 9 quedas em 1230 com o padrão, todas com 5999 ou 6000 ms de espera, e 0 em 1230 com `--keepAliveTimeout 70000`.
- **Correção:** o servidor dos testes guarda a conexão por 70 s (`playwright.config.ts`). O teste do mestre que lê a magia homebrew, 2 falhas em 100 antes, passou 100 de 100.
- A falha de 30 s esgotados na última chamada desse mesmo teste, vista uma vez, não foi reproduzida: não está provado que seja a mesma causa.

**Lista longa antes de as armas chegarem (`long-select`)**

- As 40 armas vêm de um pedido próprio. Se a lista abre antes da resposta, ela tem só as poucas opções fixas, e as armas entram depois no meio delas: a opção focada sai da vista, ou "a segunda opção" passa a ser outra.
- Com a resposta atrasada, o teste antigo falhou dos dois jeitos vistos na suíte (4 de 90) e, com 4 s de atraso, passava conferindo a lista curta. O teste novo espera as armas estarem na lista: 0 falhas em 90 com atraso, 480 de 480 sem.
- **No app, corrigido no PR da #414:** quem abria a lista pelo teclado antes de o catálogo chegar podia ver a opção focada sair da vista. Agora a lista de armas ou de ferramentas aberta antes da resposta mostra "Carregando…", e o foco vai à primeira opção quando ela chega. Se o pedido de itens falha, ou passa de 3 s sem responder (a classe só tem o limite de 3 s), a lista abre com o que tem, com "Outro…"; a espera é de 3 s no total por carga, contados da primeira abertura: fechar e reabrir a lista não recomeça a contagem. O que ainda fica está em [homebrew-gap-analysis.md](homebrew-gap-analysis.md). Em todo `Select`, uma opção que entra ou sai com a lista aberta não tira a focada do lugar (`KeepFocusedOptionInPlace`, em `ui/select.tsx`): vale para a mesa das rolagens, as fichas de NPC do combate e os filtros do grimório. O e2e segura a resposta e a solta num momento conhecido.

**EN:** both causes were in the tests, but the second one also showed a real defect, fixed in the #414 PR: a list opened before its catalog now says it is loading, and options that arrive or leave while any Select is open no longer push the focused one out of view.

## `hydrated()` respondia antes da hidratação (17/12)

Visto como uma falha de `language.e2e.test.ts:30` na #414: o "15" digitado no campo CA sumiu, sem rascunho e sem a pergunta de sair da página.

- **Causa:** `hydrated()` esperava a chave `__reactProps` no elemento. O React a põe enquanto **renderiza** a página, e numa página grande essa renderização leva várias voltas do navegador antes de **aplicar** o resultado. O que se digita nesse meio é apagado.
- **Medido** (uma sonda digita no mesmo instante em que o sinal diz "pronto", 40 vezes em cada caso):

| Processador   | Sinal antigo: edição perdida | Sinal novo: edição perdida | Espera a mais do sinal novo (mediana / máx.) |
| ------------- | ---------------------------- | -------------------------- | -------------------------------------------- |
| normal        | 40 de 40                     | 0 de 40                    | 49 / 176 ms                                  |
| 4× mais lento | 40 de 40                     | 0 de 40                    | 220 / 1062 ms                                |
| 8× mais lento | 40 de 40                     | 0 de 40                    | 457 / 2564 ms                                |

- **Correção:** `isHydrated` (`e2e/support/fixtures.ts`) só responde sim quando o elemento já pende da árvore que está na tela: segue o caminho do elemento a partir da raiz atual do React. Os mais de 200 usos de `hydrated()` não mudaram. `e2e/hydration.e2e.test.ts` digita no instante em que o sinal responde, com o processador 4× mais lento.
- **O custo** é a espera da última coluna, uma vez por `hydrated()`.
- **Observação, sem correção:** uma pessoa num celular lento pode viver o mesmo. O campo aparece pronto (HTML do servidor), e o que ela digita antes de o React terminar some, por até uns 2 s com o processador 8× mais lento. Raro, e não medido em aparelho de verdade. Acompanhado na [#441](https://github.com/rebecamorais/rpg-world/issues/441).

**EN:** `hydrated()` waited for `__reactProps`, which React sets while rendering, before it commits; typing in between was wiped (40/40 lost at every CPU speed). It now waits until the element's fiber hangs from the committed tree (0/120 lost), costing 49 ms median at normal speed. A real user on a slow phone can lose early typing the same way: noted, not fixed, tracked in [#441](https://github.com/rebecamorais/rpg-world/issues/441).

## O popover da condição no toque (19/12)

`conditions.mobile.e2e.test.ts` ("o toque na condição de uma magia abre o popover…") falhou na primeira tentativa do CI do #452 (job e2e 3/3) e passou na segunda. A mudança do #452 não tem relação.

- **O que o trace mostrou:** o card abre (transição de 200 ms em `grid-template-rows`, `SpellCard.tsx`), o toque seguinte no botão "Paralyzed, condition" vem 3 ms depois do fim do primeiro toque, a ação de toque termina sem erro e nenhum `dialog` aparece; as imagens do trace mostram o card abrindo e, logo depois, fechando; a captura do fim da falha mostra o card fechado.
- **Causa (provada pelo trace, não reproduzida):** o texto da magia ainda se mexia com a transição. O toque caiu onde o botão da condição estava antes de se mexer, ou seja, no botão que cobre o card inteiro (`absolute inset-0`, `onToggle`), e fechou o card em vez de abrir o popover. É corrida do teste, não defeito do app: com o texto parado o toque abre o popover. A espera de "estável" do Playwright não cobre o começo de uma transição que ainda não pintou o primeiro quadro, e o CI lento (página carregada em 300 ms, tudo 3 a 5 vezes mais lento) alarga essa janela.
- **O que o `hydrated()` do #432 cobre:** só o botão de expandir; ele não espera a animação, então não cobre este caso.
- **Correção:** depois do toque que expande, o teste espera o botão virar "Collapse" e a animação do card terminar (`getAnimations({ subtree: true })` e `finished`), sem espera fixa e sem repetição.
- **Medida:** não consegui reproduzir a falha na máquina local. Com o código antigo: 40 de 40 numa CPU, 57 de 60 com três processos queimando CPU (as 3 falhas foram `hydrated()` esgotando 5 s, outro sintoma de falta de CPU), 50 de 50 com a CPU 4 vezes mais lenta pelo CDP. Com a correção: 50 de 50 na mesma condição. A taxa de antes não foi medida; a causa vem do trace do CI.

## "Forget spell" com o card ainda abrindo (22/12)

`spells.e2e.test.ts` ("aprende, prepara e esquece uma magia") falhou na primeira tentativa do CI do #476 (job e2e 3/3) e passou na segunda. A mudança do #476 (textos em pt) não tem relação.

- **Sintoma:** o clique em "Forget spell" termina sem erro, e a confirmação nunca aparece.
- **Causa (reproduzida):** é a mesma animação do caso de 19/12. Para alcançar o botão, o Playwright rola por dentro a caixa do texto ainda meio fechada. Ao crescer, a caixa desfaz essa rolagem e o botão desce até uns 300 px em 200 ms. Se ele sai de baixo do mouse entre o `mousedown` e o `mouseup`, o navegador entrega o `click` ao card, não ao botão. É corrida do teste: uma pessoa não alcança o botão antes de o card abrir.
- **Correção:** `cardOpened(card)`, em `e2e/support/fixtures.ts`, espera o botão virar "Collapse" e as transições do card terminarem. Os dois testes que tocam dentro do card recém-aberto a usam.
- **Medida:** com a animação 10 vezes mais lenta e 400 ms entre apertar e soltar o mouse, o diálogo não abriu em 12 de 32 tentativas sem a espera e em 0 de 32 com ela. Em velocidade normal a falha não se repetiu na máquina local. O trace do CI não foi aberto: o sintoma é o mesmo, mas a ligação com aquela falha é por dedução.

## O perfil que nascia vazio (26/12)

`profile.e2e.test.ts` ("username de outra pessoa mostra a mensagem certa") falhou uma vez na noite de 25/12, numa branch que só mudava testes unitários. **Era um defeito do app.**

- **O que o trace mostrou:** o campo Username terminou com `ladino_noturno_5650hero_0e2d4aff`, o username salvo e o digitado juntos, e o formulário recusou por passar de 30 caracteres.
- **Causa:** o layout já entrega o perfil pronto, mas o `ProfileForm` começava com os campos vazios e só os preenchia num efeito, depois de aparecerem na página. O que entrava nesse meio se juntava ao username salvo. Quem abria a página também via os campos vazios por um instante.
- **Correção:** os campos só montam com o perfil em mãos e já começam com ele (`ProfileFields`). Um teste unitário lê os campos antes de qualquer efeito: vazios antes, preenchidos agora. O e2e não mudou.
- Nenhum outro formulário do app preenche os campos num efeito depois de montar (busca por `reset` e `set…` dentro de `useEffect`).

## "Tentar de novo" antes da resposta (26/12)

`proficiencies.mobile.e2e.test.ts` ("a narrativa que não carrega não esconde as proficiências…") falhou uma vez na mesma noite. **É corrida do teste.**

- **O que o trace mostrou:** o segundo Enter em "Tentar de novo" saiu 17 ms depois do primeiro, com a busca do primeiro ainda no ar. O botão ignora um toque enquanto carrega, de propósito, então a narrativa nunca foi pedida de novo.
- **Correção:** o teste segura a resposta, espera o botão dizer "Carregando…" (e conferir que ele mantém o foco), solta a resposta e só então tenta de novo. Sem espera fixa.

A falha de `homebrew-armor.e2e.test.ts:61` (24/12: o campo CA base ficou vazio depois de preenchido) continua sem causa: não se repetiu em mais de mil preenchimentos locais.
