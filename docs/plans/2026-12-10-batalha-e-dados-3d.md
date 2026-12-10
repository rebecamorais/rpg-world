# Nova Batalha e dados 3D

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** aprovado pela Rebeca em 10/12 (D1 a D4, na [spec](../superpowers/specs/2026-12-10-interacao-de-rolagem-design.md#decisões-da-dona)). PR 1 implementado, esperando a revisão dela. **Nenhum dos dois entra na `main` nem vai para produção sem a aprovação dela.**

**Objetivo:** uma Batalha com um grupo de ações por vez, rolagem de um toque e retorno claro, com dados 3D opcionais que pousam no resultado do servidor.

**Fora deste plano:** regras novas, sorteio, autorização, rolagem escondida (#367), botões de dado no Status e magias ([issue própria](#depois-em-issues-próprias)).

**Dois PRs, nesta ordem.** O segundo só começa com o primeiro integrado. O [laboratório](https://github.com/rebecamorais/rpg-world/pull/399) é referência e não é integrado.

## PR 1: nova Batalha, Instantâneo e Rápido

### Task 1: pedido que não se perde nem se repete

- `requestId` por toque, resultado guardado em memória por pedido e `GET /api/rolls?requestId=`, sem migration.
- **Aceite:** o mesmo pedido duas vezes rola uma vez; a resposta perdida é achada sem rolar.

### Task 2: controlador e apresentação reutilizáveis

- `lib/rolls/roll-controller.ts`, `ask-roll.ts`, `roll-presentation.ts` e `components/rolls/`. Sai o `useRoll`.
- **Aceite:** com a resposta recebida e o dado no ar, total, histórico, anúncio e crítico não mudam; cada resultado é entregue uma vez.

### Task 3: a tela

- Grupos Ataques, Salvaguardas, Testes e Dados; card de ação; painel fixo acima das abas no celular e coluna ao lado em telas largas.
- **Aceite:** toda rolagem de antes continua possível; destino (F17), avisos, faixa de crítico, Talento Confiável, copiar o texto, iniciativa no combate, demo e NPC sem nome continuam.

### O que mudou na execução

- A rota ganhou a busca da resposta perdida. O plano original deixava a rota fora, mas a revisão pediu a garantia.
- O crítico marcado à mão com o ataque ainda no ar não é mais apagado pelo resultado dele.
- O dano aparece somado ("1d4+3"), da mesma fórmula que o motor rola. A fórmula com tags continua na Mochila.

### Antes e depois

As mesmas telas do mesmo personagem (Arani, mago de nível 5 com uma adaga), nas baselines `sheet-battle` e `sheet-battle-result`, nos dois temas: o diff de imagens do PR é a comparação.

## PR 2: dados 3D, opcionais

### Task 4: revisão da dependência

- `cannon-es`: versão, licença, manutenção, tamanho e o que acontece se ela parar. A alternativa é gravar os arremessos e não levar a física para o aparelho.
- **Aceite:** a decisão escrita aqui, com a evidência.

### Task 5: sólidos, arremesso e pouso

- Um terceiro desenho na mesma apresentação, em `src/frontend/components/rolls/`, com `three` e as licenças onde o app lista as de terceiros.
- **Aceite:** o teste de todo valor de todo dado; o desenhador não importa `shared/dice/random`.

### Task 6: modo Imersivo

- Carregamento ocioso, queda para o dado plano, perda de contexto e limpeza ao sair.
- **Aceite:** com o modo desligado, um teste no build prova que nada do 3D é baixado; com o WebGL derrubado no meio, o resultado aparece e há um só `POST /api/rolls`.

### Task 7: aparelhos de verdade

- Um Android intermediário e um iPhone com Safari: 8d6 sem engasgo visível, sem aquecer em dez rolagens seguidas, leitor de tela lendo um anúncio por rolagem. **É da dona**: o agente não tem os aparelhos.

## Depois, em issues próprias

- **Magias na Batalha:** [#400](https://github.com/rebecamorais/rpg-world/issues/400).
- **Temas de dado** e arremesso com o dedo.

## Riscos

| Risco                                          | Resposta                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Toque sem querer manda uma rolagem para a mesa | O destino fica sempre à vista; se incomodar na prática, confirmar só a troca de mesa |
| Salvaguarda escondida atrás de uma aba         | Observar numa sessão real antes de decidir por atalhos                               |
| Resposta perdida em outra instância            | A tela não afirma nada; o evento da mesa ainda pode trazer o resultado               |
