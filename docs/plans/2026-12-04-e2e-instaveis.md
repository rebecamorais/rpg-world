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
