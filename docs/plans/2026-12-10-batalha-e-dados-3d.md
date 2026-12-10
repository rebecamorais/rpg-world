# Nova Batalha e dados 3D

> **Para agentes:** use superpowers:executing-plans, tarefa por tarefa. Os títulos das tarefas ficam como `### Task N` para o lote do `work-batch` contar as tarefas.

**Estado:** aprovado pela Rebeca em 10/12 (D1 a D4, na [spec](../superpowers/specs/2026-12-10-interacao-de-rolagem-design.md#decisões-da-dona)). Os dois PRs entraram em 10/12 (#401 e #402), com a aprovação dela. Depois do teste dela em produção, o dado que vale ganhou destaque e os dados ficam 4 s na tela ([retorno](#retorno-da-dona-depois-do-teste-1012)).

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

**Decisão (Claude, 10/12): usar a `cannon-es`, isolada em um arquivo só.** A dona condicionou a aprovação (D3) a esta revisão e ao teste em aparelho real; o teste é a Task 7 e ainda falta.

| O quê     | Evidência em 10/12                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------- |
| Versão    | 0.20.0, de agosto de 2022; último commit em janeiro de 2024; repositório não arquivado, 63 issues abertas     |
| Uso       | cerca de 264 mil downloads por semana no npm                                                                  |
| Licença   | MIT, no `NOTICE.md`                                                                                           |
| Segurança | sem dependências, `npm audit` limpo, sem `eval`, sem rede; só recebe tamanhos de dado, nunca texto de ninguém |
| Tamanho   | cerca de 24 KB comprimidos, dentro dos 160 KB do 3D inteiro, baixados só por quem liga o modo                 |
| Custo     | 8d6 com o processador 4× mais lento: tarefas de 80 a 130 ms, depois de o pedido já ter saído                  |

**Se ela parar de vez:** está quase parada, e isso é aceitável porque só `throw.ts` a conhece. Ele devolve uma lista de posições; gravar os arremessos, ou trocar de biblioteca, muda só esse arquivo. Gravar agora levaria arquivos para cada combinação de dados e tamanho de tela, sem ganho.

### Task 5: sólidos, arremesso e pouso

- Um terceiro desenho na mesma apresentação, em `src/frontend/components/rolls/`, com `three` e as licenças onde o app lista as de terceiros.
- **Aceite:** o teste de todo valor de todo dado; o desenhador não importa `shared/dice/random`.

### Task 6: modo Imersivo

- Carregamento ocioso, queda para o dado plano, perda de contexto e limpeza ao sair.
- **Aceite:** com o modo desligado, um teste no build prova que nada do 3D é baixado; com o WebGL derrubado no meio, o resultado aparece e há um só `POST /api/rolls`.

### Task 7: aparelhos de verdade

- **Testado pela dona em produção em 10/12:** sem engasgo nem aquecimento. Ela não disse em qual aparelho; o leitor de tela segue sem teste.
- Um Android intermediário e um iPhone com Safari: 8d6 sem engasgo visível, sem aquecer em dez rolagens seguidas, leitor de tela lendo um anúncio por rolagem. **É da dona**: o agente não tem os aparelhos.

### Retorno da dona depois do teste (10/12)

- **Na vantagem e na desvantagem, o dado que vale não se destacava.** O descartado deveria ficar pálido, mas a transparência nunca pegava: o material era compilado como opaco. Corrigido, e o que vale agora cresce dentro de um anel dourado. No painel, o dado plano que vale fica preenchido na cor do personagem.
- **Os dados sumiam cedo.** Passaram de 1,5 s para 4 s parados (`REST_MS`, em `dice-renderer.ts`). A próxima rolagem os tira antes, e eles não seguram nenhum toque.

- **O 1 natural não tinha sinal no dado 3D.** Por decisão dela, o d20 que vale vira ouro no 20 natural e metal vermelho no 1 natural, só depois de parar, com uma passada de luz. O ouro tem números escuros, porque branco sobre ouro não se lê. Vale em qualquer rolagem de d20, não só em ataque, como os textos do painel. Um crítico em 19 ou 18 continua com o brilho de antes, e o d20 descartado nunca muda. O reflexo vem de uma sala gerada em código (`RoomEnvironment`, do three.js), sem imagem para baixar.
- **O destaque ia para o dado errado em fórmulas compostas** (revisão do #405). Em `1d20 + 1d4` com vantagem o d4 também crescia, e em `2d20 + 1d20` o metal caía no primeiro D20. O `TableDie` agora leva `principal`, copiado do resultado do motor, e anel, tamanho, metal e brilho de crítico só olham para ele. `plannedKinds` também passou a achar o `1d20` ao lado de um `2d20`, como o motor: antes, com vantagem, lançava um dado a menos e os dados sumiam.

## Depois, em issues próprias

- **Magias na Batalha:** [#400](https://github.com/rebecamorais/rpg-world/issues/400).
- **Cor e temas de dado** escolhidos pelo jogador (pedido da dona em 10/12, para depois). O desenhador já recebe a cor (`color` do `DiceTray`, qualquer cor CSS; hoje a do personagem) e a escurece até o número branco ficar legível. Falta decidir onde a escolha fica guardada e fazer a tela.
- **Arremesso com o dedo.**

## Riscos

| Risco                                          | Resposta                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Toque sem querer manda uma rolagem para a mesa | O destino fica sempre à vista; se incomodar na prática, confirmar só a troca de mesa |
| Salvaguarda escondida atrás de uma aba         | Observar numa sessão real antes de decidir por atalhos                               |
| Resposta perdida em outra instância            | A tela não afirma nada; o evento da mesa ainda pode trazer o resultado               |
