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

## O popover da condição no toque (19/12)

`conditions.mobile.e2e.test.ts` ("o toque na condição de uma magia abre o popover…") falhou na primeira tentativa do CI do #452 (job e2e 3/3) e passou na segunda. A mudança do #452 não tem relação.

- **O que o trace mostrou:** o card abre (transição de 200 ms em `grid-template-rows`, `SpellCard.tsx`), o toque seguinte no botão "Paralyzed, condition" vem 3 ms depois do fim do primeiro toque, a ação de toque termina sem erro e nenhum `dialog` aparece; as imagens do trace mostram o card abrindo e, logo depois, fechando; a captura do fim da falha mostra o card fechado.
- **Causa (provada pelo trace, não reproduzida):** o texto da magia ainda se mexia com a transição. O toque caiu onde o botão da condição estava antes de se mexer, ou seja, no botão que cobre o card inteiro (`absolute inset-0`, `onToggle`), e fechou o card em vez de abrir o popover. É corrida do teste, não defeito do app: com o texto parado o toque abre o popover. A espera de "estável" do Playwright não cobre o começo de uma transição que ainda não pintou o primeiro quadro, e o CI lento (página carregada em 300 ms, tudo 3 a 5 vezes mais lento) alarga essa janela.
- **O que o `hydrated()` do #432 cobre:** só o botão de expandir; ele não espera a animação, então não cobre este caso.
- **Correção:** depois do toque que expande, o teste espera o botão virar "Collapse" e a animação do card terminar (`getAnimations({ subtree: true })` e `finished`), sem espera fixa e sem repetição.
- **Medida:** não consegui reproduzir a falha na máquina local. Com o código antigo: 40 de 40 numa CPU, 57 de 60 com três processos queimando CPU (as 3 falhas foram `hydrated()` esgotando 5 s, outro sintoma de falta de CPU), 50 de 50 com a CPU 4 vezes mais lenta pelo CDP. Com a correção: 50 de 50 na mesma condição. A taxa de antes não foi medida; a causa vem do trace do CI.
