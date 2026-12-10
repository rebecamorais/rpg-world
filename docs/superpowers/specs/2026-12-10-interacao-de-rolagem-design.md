# Interação de rolagem na Batalha (proposta)

> **Proposta, não aprovada.** Sai da [exploração de 09/12](../../research/2026-12-09-batalha-e-dados-3d/README.md). Se aprovada, muda a seção 11 do [desenho de rolagens](2026-12-05-rolagens-design.md): o número vira o botão (B1) e o resultado deixa de ser folha ou janela. Motor, rota, autorização, precedência de destino, tipos de rolagem e regras por edição ficam como estão.

## Princípios

1. **O pedido sai no toque.** Nenhuma animação acontece antes dele.
2. **O servidor decide; a tela mostra.** O desenhador recebe valores e não devolve nenhum.
3. **O resultado aparece de uma vez em todo lugar.** Enquanto o dado está no ar, o total, o histórico, o anúncio e a marca de crítico esperam juntos.
4. **O resultado nunca depende da animação.** Um temporizador mostra o número se o desenho falhar, travar ou a aba estiver escondida.

## Estados do painel

| Estado                   | O que aparece                                                | O que a pessoa pode fazer                             |
| ------------------------ | ------------------------------------------------------------ | ----------------------------------------------------- |
| Vazio                    | "Toque em um número para rolar"                              | Rolar                                                 |
| Pedido enviado           | Nome da ação, dado girando sem número                        | Nada novo: outros toques são ignorados                |
| Mais de 1 s sem resposta | O mesmo, com "ainda esperando o servidor"                    | Esperar                                               |
| Resposta recebida, pouso | O mesmo, com "toque para ver agora"                          | Pular, ou rolar outra ação (mostra este e segue)      |
| Resultado                | Dados (o descartado riscado e apagado), soma, total, crítico | Rolar o dano, usar a iniciativa no combate            |
| Falhou (rede ou 5xx)     | "Nada foi rolado"                                            | Rolar de novo, ou rolar neste aparelho                |
| Sem resposta (10 s)      | "Pode ter chegado à mesa"                                    | O mesmo; o evento próprio que chegar vira o resultado |
| Recusado (4xx)           | O motivo, e em quantos segundos tentar                       | Esperar ou corrigir                                   |

"Falhou" só pode dizer "nada foi rolado" quando o servidor confirmou a falha. Queda de rede sem resposta entra em "sem resposta".

## Tempos

| Modo                                         | Toque até o número | Pouso mínimo depois da resposta |
| -------------------------------------------- | ------------------ | ------------------------------- |
| Instantâneo                                  | o da resposta      | 0                               |
| Rápido                                       | 550 ms             | 180 ms                          |
| Imersivo                                     | 1.100 ms           | 650 ms                          |
| Imersivo, até 4 s depois do último resultado | 750 ms             | 650 ms                          |

`pouso = máximo(mínimo, alvo − espera)`. O temporizador de segurança é o pouso mais 250 ms. Erros aparecem na hora.

## Toques repetidos

- Com um pedido a caminho, qualquer toque é ignorado.
- O mesmo botão é ignorado até o resultado dele aparecer e por 450 ms depois do toque. Sem isso, um toque duplo com servidor rápido rola duas vezes.
- Nenhuma falha de desenho refaz o pedido.

## Dados 3D

- Carregados depois que a página fica ociosa, só com o modo Imersivo. Se não estão prontos no toque, aquela rolagem usa o dado plano.
- Até 12 sólidos. Acima disso, e para d2 e d3, o dado plano.
- O d100 são dois dados: dezenas ("00" a "90") e unidades ("0" a "9"); 100 é "00" e "0".
- Vantagem e desvantagem: dois d20; ao pousar, o descartado encolhe e apaga.
- Os dados somem 1,5 s depois de pousar. A camada não recebe toques e é `aria-hidden`.
- Cor da ficha, escurecida até o número branco ter contraste de 9:1 antes da luz.
- Som desligado por padrão, gerado no aparelho.

## Acessibilidade

- "Reduzir movimento" sempre usa o Instantâneo e não carrega o 3D.
- Um anúncio por rolagem, com o nome ("Furtividade, vantagem: 17"), quando o número já está na tela.
- O nome do botão começa pelo texto visível ("Acerto +5, rolar Adaga"), para o controle por voz.
- O foco fica no botão que rolou. O painel não prende o foco nem pede para ser fechado.
- Alvos de 44 px. Crítico, 20, 1 e dado descartado são ditos em texto ou forma, nunca só por cor.

## Rolagens escondidas e de outras pessoas

- O 3D anima só a resposta privada de quem rolou. Evento da mesa entra no histórico, sem dado, sem som.
- Nada avisa a mesa que alguém começou a rolar: isso revelaria uma rolagem escondida (#367).
- A mesa recebe o evento assim que o servidor rola, então pode ver o número até 1 s antes de quem rolou. Proposta: a tela dos outros espera 550 ms para mostrar, sem mudar o evento.

## O que o protótipo não mostra e a implementação precisa manter

Avisos de "não aplicado" (`RollWarnings`), faixa de crítico da classe (`critRange`), mínimo do Talento Confiável na soma, "não proficiente" nos detalhes, copiar o texto quando a rolagem não chegou à mesa, o seletor de destino com a F17, a demo local e a rolagem pública de NPC sem nome.
