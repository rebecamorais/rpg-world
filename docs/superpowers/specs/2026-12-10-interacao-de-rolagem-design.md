# Interação de rolagem

> **Aprovado pela Rebeca em 10/12** (D1 a D4), com as condições desta página. Sai da [exploração de 09/12](https://github.com/rebecamorais/rpg-world/blob/05ec0dba6f19f1b948a686a0671e2757a4123dde/docs/research/2026-12-09-batalha-e-dados-3d/README.md) ([#399](https://github.com/rebecamorais/rpg-world/pull/399), que não é integrado). Muda a seção 11 do [desenho de rolagens](2026-12-05-rolagens-design.md): o número é o botão e o resultado deixa de ser folha ou janela. Motor, autorização, precedência de destino, tipos de rolagem e regras por edição ficam como estão.

## Decisões da dona

| ID  | Decisão                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Direção B: cards por contexto, detalhes sob demanda e rolagem de um toque. Todo número que rola tem de parecer um botão, sem dúvida.                                            |
| D2  | Rápido (550 ms) é o padrão; Instantâneo é opção e acessibilidade; Imersivo 3D é opcional.                                                                                       |
| D3  | Three.js aprovado. cannon-es só com revisão da dependência e teste em aparelho real. A apresentação é do RPGWorld inteiro, não da Batalha; os outros usos não são feitos agora. |
| D4  | Magias têm issue própria. Nada simulado vai para o produto.                                                                                                                     |

## Princípios

1. **O pedido sai no toque.** Nenhuma animação acontece antes dele.
2. **O servidor decide; a tela mostra.** O desenhador recebe valores e não devolve nenhum.
3. **O resultado aparece de uma vez em todo lugar.** Enquanto o dado está no ar, o total, o histórico, o anúncio e a marca de crítico esperam juntos.
4. **O resultado nunca depende da animação.** Um temporizador mostra o número se o desenho falhar, travar ou a aba estiver escondida.
5. **Só se afirma o que se sabe.** Sem resposta, a tela não diz que nada foi rolado.

## Camadas

| Camada                  | Onde                                                           | O que sabe                                                        |
| ----------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------- |
| Controlador             | `src/frontend/lib/rolls/roll-controller.ts`                    | Uma rolagem por vez, do toque ao número. Sem React, rota ou regra |
| Pedido oficial          | `src/frontend/lib/rolls/ask-roll.ts`                           | `POST /api/rolls` e a busca da resposta perdida                   |
| Sessão                  | `src/frontend/components/rolls/RollSession.tsx`                | Histórico, modo, marcas de crítico e preferência, acima das abas  |
| Apresentação            | `src/frontend/components/rolls/` (`RollPanel`, `RollTile`…)    | Como uma rolagem aparece, em qualquer tela                        |
| Batalha e regras de D&D | `src/frontend/components/character/battle/` e a pasta `dnd5e/` | O que dá para rolar, os números e os textos                       |

Uma tela nova (Status, mestre, outro sistema) monta um `RollSessionProvider`, diz como pedir a rolagem e usa os mesmos botões e painel.

## Estados do painel

| Estado                   | O que aparece                                                  | O que a pessoa pode fazer                        |
| ------------------------ | -------------------------------------------------------------- | ------------------------------------------------ |
| Vazio                    | "Toque em um número para rolar"                                | Rolar                                            |
| Pedido enviado           | Nome da ação, dado girando sem número                          | Nada novo: outros toques são ignorados           |
| Mais de 1 s sem resposta | O mesmo, com "ainda esperando o servidor"                      | Esperar                                          |
| Resposta recebida, pouso | O mesmo, com "toque para ver agora"                            | Pular, ou rolar outra ação (mostra este e segue) |
| Resultado                | Dados (o descartado riscado), soma, total, crítico             | Rolar o dano, usar a iniciativa no combate       |
| Sem resposta             | Para a mesa: "pode ter chegado a…". Só para mim: sem resultado | Procurar a resposta, ou rolar neste aparelho     |
| Recusado (4xx)           | O motivo, e em quantos segundos tentar                         | Esperar ou corrigir                              |

Não existe o estado "falhou, nada foi rolado": queda de rede, tempo esgotado e 5xx não provam isso. Só o 4xx prova.

## Histórico (dona, 22/12)

- **Uma rolagem de tela só.** Abaixo de 64rem, o botão "Histórico" abre uma folha sobre a página, que escurece e fica parada: só a lista rola. Antes a lista abria dentro do painel e a página rolava atrás, e isso confundia. Com espaço ao lado (64rem ou mais), a lista continua no painel.
- **Um cartão por rolagem**, com ícone, tipo escrito, quem rolou, hora e total em destaque. Cor por tipo (proposta A): ataque amarelo, dano vermelho, cura verde, teste azul, salvaguarda roxa, dado avulso e rolagem revelada neutros. O tipo, o crítico, o 20 e o 1 naturais também são escritos. Nenhuma dessas cores segue a do personagem: a salvaguarda tem um roxo próprio (`--save`). O vermelho aqui é o do dano, não o de ação destrutiva.
- **A hora é a do aparelho.** O fuso do app é fixo em UTC, porque o servidor não sabe o da pessoa; o histórico só existe no navegador, que sabe.

## Resposta perdida e pedidos repetidos

- Cada toque leva um `requestId` (UUID). O servidor guarda por 2 minutos o resultado de cada pedido, por pessoa, **só na memória da instância** (até 1.000): o mesmo `requestId` devolve o mesmo resultado, sem rolar, gastar limite nem publicar de novo.
- `GET /api/rolls?requestId=` devolve o resultado guardado, só a quem pediu. Nunca rola. Se não houver, `roll_error_not_held`, que **não** prova que nada foi rolado.
- Sem resposta, a tela procura sozinha uma vez, de novo quando a rede volta e quando a pessoa pede. Nunca refaz o pedido.
- O evento da mesa leva o `requestId`. Se for o do pedido que está na tela, ele é a resposta. Antes a comparação era pelo nome da ação.
- **Recarregar a página** não perde a rolagem (dona, 10/12): qual pedido ficou sem resposta é guardado no `sessionStorage` da aba, por conta e personagem, por 2 minutos, sem nenhum número. Ao voltar, a tela procura a resposta; nunca rola de novo. Sair da conta apaga.
- **Limites conhecidos:** outra instância do servidor não tem a resposta, e fechar a aba no meio da rolagem perde o pedido (o evento da mesa continua no histórico dos outros). Garantia completa exigiria gravar rolagens no banco, contra a decisão de não gravar nada.

## Sair da tela

- A sessão fica acima das abas da ficha: mudar de aba não perde a rolagem nem o último resultado.
- Sair da ficha entrega na hora o que estava no ar, e a resposta que ainda chegar vai para o histórico.
- Cada resultado é entregue uma vez, por qualquer caminho: temporizador, toque, saída, evento ou resposta recuperada.

## Vantagem e desvantagem

- Valem para **a próxima rolagem de um d20** e voltam para normal quando ela sai.
- Dano e dados sem d20 não gastam a escolha.
- Recusa ou falta de resposta devolve a escolha, se a pessoa não tiver marcado outra. Se a resposta perdida aparecer depois, ela conta como gasta.
- Com a escolha ativa, o painel diz "Próximo d20: Vantagem", e o nome de cada botão também.

## Tempos

| Modo                | Toque até o número | Pouso mínimo depois da resposta |
| ------------------- | ------------------ | ------------------------------- |
| Instantâneo         | o da resposta      | 0                               |
| Rápido              | 550 ms             | 180 ms                          |
| Dados 3D (Imersivo) | 1.100 ms           | 650 ms                          |

`pouso = máximo(mínimo, alvo − espera)`. Nos dados 3D, uma rolagem até 4 s depois do último resultado tem alvo de 750 ms. Erros aparecem na hora. O mesmo botão é ignorado até o resultado dele aparecer e por 450 ms depois do toque.

A preferência é da conta, neste navegador (`rpgworld:roll-look:<userId>`; o demo tem a dele). "Reduzir movimento" usa sempre o Instantâneo, sem mudar o que foi escolhido.

## Acessibilidade

- Um anúncio por rolagem, com o nome, quando o número já está na tela.
- O nome do botão começa pelo texto visível ("Acerto +5, Rolar Ataque: Adaga"), para o controle por voz.
- O foco fica no botão que rolou. O painel não prende o foco nem pede para ser fechado. A folha do histórico, que a pessoa abre, prende o foco e o devolve ao botão ao fechar.
- Alvos de 44 px. Crítico, 20, 1 e dado descartado são ditos em texto ou forma, nunca só por cor.

## Rolagens escondidas e de outras pessoas

- Nada avisa a mesa que alguém começou a rolar: isso revelaria uma rolagem escondida (#367).
- A rolagem dos outros entra no histórico quando chega. **Ninguém espera para parecer sincronizado** (pedido da dona).

## Dados 3D

- Só com o modo Imersivo ligado, e carregados depois que a página fica ociosa. **Com o modo desligado, nem código nem recurso do 3D entram no primeiro download**, conferido no build.
- Se não estão prontos no toque, ou o WebGL cai, aquela rolagem usa o dado plano. Nenhuma falha de desenho refaz o pedido.
- Até 12 sólidos; acima disso, e para d2 e d3, o dado plano. O d100 são dois dados.
- A camada não recebe toques e é `aria-hidden`. Não há som.
- O desenho só observa a sessão de rolagem: quem mostra o número é o relógio do controlador, com ou sem desenho.
- A cor é um parâmetro do `DiceTray`; hoje é a do personagem. A escolha pelo jogador fica para depois (dona, 10/12).
