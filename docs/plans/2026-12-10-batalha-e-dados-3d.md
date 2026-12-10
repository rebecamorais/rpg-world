# Nova Batalha e dados 3D

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** proposta de 10/12, **sem aprovação**. Espera as decisões 1 a 4 da [exploração](../research/2026-12-09-batalha-e-dados-3d/README.md#decisões-abertas-para-a-rebeca). Comportamento: [spec de interação](../superpowers/specs/2026-12-10-interacao-de-rolagem-design.md).

**Objetivo:** uma Batalha com um grupo de ações por vez, rolagem de um toque e retorno claro, com dados 3D opcionais que pousam no resultado do servidor.

**Fora deste plano:** mudanças no motor, na rota, na autorização ou nas regras; rolagem escondida (#367); botões de dado no Status.

**Dois PRs, nesta ordem.** O segundo só começa com o primeiro integrado. O código do laboratório (`src/frontend/dev/battle/`) é referência: os dados simulados não vão para o produto.

## PR 1: nova Batalha, com o dado rápido

### Task 1: segurar o resultado até ele aparecer

- `useRoll` devolve o resultado sem escrever no histórico; um `useRollFlow` novo guarda a resposta e a revela uma vez (pouso, temporizador ou toque).
- O evento próprio que chega pelo canal da mesa também espera. Os fluxos de "sem resposta" e de evento atrasado continuam (decisão 14 do plano da #366).
- **Aceite:** com a resposta recebida e o dado no ar, total, histórico, anúncio e crítico não mudam.
- **Testes:** unitários com relógio falso para cada linha da tabela de estados, o toque duplo, a ação trocada no meio e o evento próprio antes e depois da resposta.

### Task 2: painel de rolagem

- Substitui `RollResultSurface`: fixo acima das abas no celular, coluna ao lado em telas largas. Leva `RollTargetPicker`, `RollWarnings`, `ApplyInitiative`, a rolagem local e o histórico.
- **Aceite:** nenhuma informação do resultado de hoje se perde; a barra não cobre o elemento com foco (`data-scroll-pad`).
- **Testes:** os de `RollResultPanel` e `ApplyInitiative`, adaptados; e2e de ataque e dano em dois toques.

### Task 3: grupos e botões de número

- `RollTile`, grupos Ataques, Salvaguardas, Testes e Dados, card de ação com detalhes. Saem `RollButton` e as listas antigas.
- Os componentes que leem regra de D&D ficam em `battle/dnd5e/`, sem entrada nova na catraca.
- **Aceite:** toda rolagem de hoje continua possível, inclusive fórmula livre, crítico manual e versátil.
- **Testes:** um teste compara a lista de `what` oferecida antes e depois; e2e a 320 e 390 px; axe nos dois temas; baselines visuais novas.

### Task 4: dado rápido e preferência

- `Instantâneo` e `Rápido`, guardados por conta no `localStorage`, com "reduzir movimento" por cima.
- Textos em `messages/en.json` e `messages/pt.json`.
- **Aceite:** tempos da spec, conferidos com relógio falso.

## PR 2: dados 3D, opcionais

### Task 5: sólidos, arremesso e pouso

- Levar `dice/` do laboratório para `src/frontend/components/dice/`, com `three` e `cannon-es` em `dependencies`. Incluir as duas licenças onde o app lista as de terceiros.
- **Aceite:** o teste de todo valor de todo dado; o desenhador não importa `shared/dice/random`.

### Task 6: modo Imersivo

- Carregamento ocioso, queda para o dado plano, perda de contexto e limpeza ao sair da aba.
- **Aceite:** quem não liga o 3D não baixa nada dele; com o WebGL derrubado no meio, o resultado aparece e há um só `POST /api/rolls`.

### Task 7: aparelhos de verdade

- Um Android intermediário e um iPhone com Safari: 8d6 sem engasgo visível, sem aquecer em dez rolagens seguidas, leitor de tela lendo um anúncio por rolagem.
- **Se falhar no celular:** gravar os arremessos e tirar a cannon-es (menos 24 KB e nenhuma física no aparelho), ou deixar o 3D só em telas grandes.

## Depois, em issues próprias

- **Magias na Batalha:** ataque e dano de magia pela rota, e a CD que os alvos rolam. Depende da FICHA-11.
- **Temas de dado** e arremesso com o dedo.

## Riscos

| Risco                                          | Resposta                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Toque sem querer manda uma rolagem para a mesa | O destino fica sempre à vista; se incomodar na prática, confirmar só a troca de mesa |
| Salvaguarda escondida atrás de uma aba         | Observar numa sessão real antes de decidir por atalhos                               |
| cannon-es sem manutenção                       | Arremessos gravados (Task 7)                                                         |
