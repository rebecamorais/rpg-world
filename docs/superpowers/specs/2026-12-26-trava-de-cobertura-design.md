# Trava de cobertura do código novo

**Estado:** a dona aprovou só a etapa 1 em 26/12, feita no mesmo PR desta spec. A etapa 2 não está aprovada: volta para a decisão dela quando a condição abaixo acontecer.

**Objetivo.** Um PR não entra na `main` com código novo sem teste sem que alguém perceba.

## O que os dados mostram

- **O CI já tem duas travas em todo PR:** o piso da cobertura total (`test/vitest.config.unit.ts`) e a nota de mutação por módulo (`scripts/mutation-check.ts`). Falta olhar só para o código novo.
- **O piso ficou folgado.** Antes da etapa 1, era de 85% das linhas, com a cobertura em 88,98% (13.772 de 15.477, CI de 26/12). Cerca de 725 linhas novas sem teste passariam.
- **Nenhum PR medido ficou abaixo de 85%.** De 05/12 a 26/12, 17 PRs tiveram código novo medido: 1.860 de 1.990 linhas cobertas (93,5%). O menor teve 86,1% (#481, 31 de 36).
- **Boa parte do que falta não é descuido.** Das 130 linhas descobertas, 55 são de adaptadores do Supabase (#392 e #395), que os testes unitários não exercitam.
- **As 8 medições que falharam têm duas causas.** Seis PRs não mudavam código do app (docs, lockfile, configuração). Nos outros dois (#477 e #505), um teste que o PR não tocava falhou na máquina local, e o relatório não foi escrito.

## Etapa 1: subir o piso (feita)

O comentário do arquivo manda manter o piso uns 2 pontos abaixo do valor atual e subir quando a cobertura cresce. Novos valores: linhas 87, statements 86, funções 83, branches 85. A folga cai de 725 para cerca de 350 linhas. Muda um arquivo, sem código novo.

## Etapa 2: trava por PR (só se a etapa 1 não bastar)

**Quando voltar à decisão da dona:** no primeiro PR que o `front-ship` medir abaixo de 85% e com 10 ou mais linhas novas descobertas. Ele já mostra esses números em cada PR.

- **Regra:** o CI falha quando o código novo tem menos de 85% de cobertura **e** 10 ou mais linhas descobertas. A segunda condição evita barrar um PR pequeno: 1 linha descoberta em 6 já dá 83%.
- **Onde:** `scripts/new-code-coverage.ts`, no job `unit`, logo depois da cobertura, no molde do `mutation-check.ts`. Lê o `lcov` e o diff do PR contra a base.
- **Sem código novo:** passa e diz isso.
- **Sem relatório, ou sem conseguir ler o diff:** falha. Nunca vira "nada a medir".
- **Adaptador coberto só por teste de integração:** entra na lista `exclude` do `vitest.config.unit.ts`, como já é feito, e o diff mostra. Não há etiqueta nem comentário que pule a trava.

## Fora

- Travar mutantes por PR: a nota por módulo já faz isso.
- Medir cobertura de integração e E2E.
- Usar no CI o script de métricas do `front-ship`: ele fica num repositório privado, e este é público.

## Testes de aceite

**Etapa 1**

1. `npm run test:coverage` passa na `main` com o piso novo.
2. Com um piso acima do valor atual, o mesmo comando falha.

**Etapa 2** (`scripts/new-code-coverage.unit.test.ts`)

1. 84% com 10 linhas descobertas falha e lista arquivo e linhas; 85% com 10 passa.
2. 50% com 9 linhas descobertas passa.
3. Diff só de docs, lockfile ou testes passa como "sem código novo".
4. `lcov` ausente, vazio ou com caminhos que não batem falha.
5. Arquivo renomeado conta só as linhas novas; arquivo apagado não conta.
6. Antes do merge, um commit temporário com 10 linhas sem teste deixa o check `test` vermelho no PR.
