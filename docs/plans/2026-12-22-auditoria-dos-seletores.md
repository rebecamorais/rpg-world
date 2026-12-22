# Auditoria dos seletores

**Data:** 22/12/2026. Parte da V1 do [PRD de proficiências e seletores](2026-12-22-proficiencias-e-seletores.md). Código de partida: `ec3704e0`.

## Resultado

Quatro falhas reproduzidas e corrigidas na base compartilhada (`src/frontend/components/ui/select.tsx`), sem mudar nenhum consumidor. A mais grave rolava um dado na Batalha quando a pessoa só queria fechar a lista.

## Como foi medido

App compilado, banco de teste, Chromium do Playwright. Um roteiro temporário abriu cada seletor das telas abaixo e conferiu: abrir sem mover a página, lista inteira na tela, primeira e última opções alcançáveis, Escape sem mudar o valor e com o foco de volta, tocar no campo de novo e tocar fora.

- **Telas:** 360×640, 390×844 e 844×390 com toque; 1280×800 e 1440×900 com mouse.
- **Superfícies (19):** criação, identidade, níveis por classe, quatro grupos de proficiências, recursos, dado de vida, filtros do Grimório, busca de magias, busca de itens, moedas, ação da Mochila, espaço de magia, destino da rolagem, magia homebrew, item homebrew, edição da mesa, NPC do combate, idioma e feedback.
- **Condições:** inglês, tema escuro, ficha de Mago de 2014, contas e nomes de teste.

## Falhas corrigidas

| ID  | Falha                                                                                                                                                                                                                                | Onde                                                                                                 | Severidade | Reproduções                                                              | Depois                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| S1  | **Tocar fora da lista aciona o que está embaixo.** O Radix fecha a lista quando o dedo encosta; o clique que o navegador manda em seguida cai no controle de baixo. Tocar de novo no próprio campo reabria a lista em vez de fechar. | Toda lista, no toque. Na Batalha, fechar "Rolagens vão para" sobre a Iniciativa mandava uma rolagem. | Crítica    | 3 de 3 na Batalha; em todos os seletores abertos nas três telas de toque | O toque (ou a caneta) só fecha a lista; o próximo vale. `e2e/select.mobile` e teste de unidade |
| S2  | **Lista com nome longo sai da tela pela direita.**                                                                                                                                                                                   | Destino da rolagem e NPC do combate, em 360 px                                                       | Alta       | 3 de 3 passadas em 360×640                                               | A lista nunca passa da largura da tela, e o nome quebra linha. `e2e/select.mobile`             |
| S3  | **Letra apertada logo ao abrir escolhe uma opção às cegas** (registrada em 16/12, #414).                                                                                                                                             | Toda lista, com teclado                                                                              | Alta       | 25 de 25 (tecla enviada no instante em que a lista abre)                 | A letra leva à opção na lista, sem escolher. 25 de 25 e teste de unidade                       |
| S4  | **A opção com foco some da lista aberta e o foco sai das opções** (registrada em 16/12, #414).                                                                                                                                       | Listas que mudam abertas, como o destino da rolagem quando a pessoa sai da mesa                      | Média      | Só no teste de unidade, com a opção escolhida e com outra                | O foco vai para a opção que ficou no lugar, ou para a última. Teste de unidade                 |

## Reproduzido e mantido

- **End durante "Carregando…" leva à primeira opção** quando o catálogo chega (5 de 5). É o comportamento que o `long-select` já confere; a pessoa aperta End de novo. Impacto baixo.
- **Enter ou Espaço nos primeiros ~40 ms não fazem nada** (50 de 50). Não muda nenhum valor, e impede que um toque duplo escolha sem ver.
- **No celular deitado, abrir um campo perto do fim da tela rola a página** (124 px no NPC do combate, 175 px na origem do recurso). Quem rola é o navegador, ao pôr o foco num campo que está na faixa das barras fixas, como explicado na #414. A lista não move a página.

## Conferido, sem falha

- Arrastar o dedo sobre um campo rola a página e não abre a lista. Arrastar dentro da lista rola a lista, sem escolher.
- O menu do personagem (não é um seletor) fecha ao tocar no botão de novo.
- Catálogo lento, com erro ou sem resposta, em 360, 390 e 1280 px: `e2e/long-select`.
- Três filtros de magia combinados no celular: `e2e/select.mobile`.

## Oportunidades, sem mudança agora

- As opções têm 36 px de altura; a meta de 44 px do PRD vale para as ações das proficiências. Aumentar todas muda a densidade das listas do app inteiro.
- O valor escolhido aparece cortado em campos estreitos: NPC do combate, antecedente e tendência em 360 e 390 px. O nome inteiro está na lista.

## Não testado

- Celular de verdade, Android ou iPhone: toque, teclado virtual, TalkBack e VoiceOver. A emulação não comprova o teclado real. **Falta a dona testar.**
- Safari: o WebKit do Playwright pede bibliotecas do sistema que esta máquina não tem.
- A auditoria inteira em português e no tema claro.

## Critérios D1 a D6

| ID  | Situação                                                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Conferido no Chromium, nas cinco telas                                                                                                          |
| D2  | Conferido no Chromium; Enter e Espaço imediatos e End na carga ficam como descrito acima                                                        |
| D3  | Demora e falha conferidas; **teclado virtual não testado**                                                                                      |
| D4  | Filtros combinados e destino da rolagem no `select.mobile`; equipamento em `inventory`; espaço de magia em `battle-spells`                      |
| D5  | Escolhas múltiplas e limite da classe em `character-creation-class`; propriedades e efeitos em `homebrew` e `homebrew-spells`. Nada mudou neles |
| D6  | Cada correção com reprodução anterior e teste; o antes e o depois estão no PR                                                                   |
