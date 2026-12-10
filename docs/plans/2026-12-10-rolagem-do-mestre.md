# Rolagem do mestre: escondida, recibo e revelar (#367, etapa 5 de 8 do épico #362)

**Estado:** em andamento, branch `feat/rolagem-do-mestre`. Fonte de verdade: o [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), seções 7, 9 e 12, aprovado pela dona em 05/12. Este plano só decide o que o desenho deixou para a implementação (**decisões do Claude**, que a dona pode rever no PR).

**Objetivo:** o mestre rola na tela da mesa (dados livres ou pelos personagens da mesa), escondido ou não, e revela à mesa só o total, com um recibo assinado pelo servidor.

**Fora:** outras formas de revelar; ficha de monstro em arquivo (#287); magias (#400); aplicar o resultado em alvos; gravar rolagens.

## O que já existe

- `POST /api/rolls` já aceita `hidden` só do mestre da mesa de destino (403 para os outros) e não publica. Falta o recibo.
- `GET /api/characters/:id/roll-targets` já lista as mesas do mestre para o personagem de um jogador.
- A ficha aberta pelo mestre (`/parties/<id>/characters/<id>`) não tem a aba Batalha, de propósito, até esta etapa.
- A tela da mesa escuta o canal, mas não as rolagens.

## Decisões do Claude

1. **Recibo:** `base64url(JSON).base64url(HMAC-SHA256)`, com o `crypto` do Node, sem dependência. O `kid` é lido antes de conferir só para escolher a chave; o resto só é lido depois da assinatura, comparada em tempo constante. O total assinado é o que a tela mostra (`displayTotal`).
2. **`ROLL_RECEIPT_KEYS`:** `kid:segredo,kid:segredo`, segredo de 32 caracteres ou mais. Sem a variável, ou com ela malformada, a rolagem escondida funciona e só não pode ser revelada: a resposta vem sem recibo e o servidor avisa no log (sem o valor). Uma configuração errada não pode derrubar a rolagem.
3. **Recusas do revelar:** recibo que não confere 400 `roll_error_receipt_invalid`; vencido 400 `roll_error_receipt_expired`; de outra mesa, de outra pessoa, ou de quem não é mais mestre 403 `roll_error_reveal_forbidden`. Tudo que não precisa do banco é conferido antes dele. Conta no mesmo limite das rolagens.
4. **O evento:** `roll` com `{ rollId, revealed: true, displayTotal }` e mais nada. Sem `actorId`, sem personagem e sem o que foi rolado; a tela escreve "Mestre". Um cliente antigo descarta o que não conhece.
5. **Onde o mestre rola livre:** uma aba **Rolagens** na mesa, só para o mestre, com os dados, o painel e os atalhos para a Batalha de cada personagem da mesa e dos NPCs dele. Uma aba, e não um bloco na Mesa ou no Combate, porque as duas já são cheias e o painel precisa de lugar fixo.
6. **Pelos personagens:** a aba Batalha passa a existir na ficha que o mestre abre pela mesa, a mesma tela, com a mesa já marcada. Os NPCs são fichas do mestre e já têm a Batalha; o atalho leva `?party=`.
7. **O botão "Escondida"** fica no painel, ao lado do destino, e só existe quando a mesa marcada é de quem rola. Começa desligado. Ligado, fica ligado para aquela mesa neste navegador (apagado ao sair): esquecer ligado só esconde uma rolagem que dá para revelar; esquecer desligado mostraria o que não devia.
8. **Histórico:** a rolagem escondida guarda o recibo e o prazo, só neste navegador. Depois de revelar, a entrada é marcada e o botão some. Se o servidor não confirma a entrega, o botão continua.
9. **A tela da mesa passa a ouvir as rolagens** pelo canal que ela já tem aberto (um segundo canal no mesmo tópico derrubaria o primeiro) e as guarda no histórico, para todos. O jogador não ganha tela nova: vê a revelação no histórico da Batalha.
10. **Demo:** nada muda; ela não tem servidor para esconder nem assinar.

## Aceite → onde é provado

| Aceite da #367                                                          | Prova                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Jogador não consegue `hidden` (403)                                     | integração de `POST /api/rolls` (já existia) e e2e: o botão não existe    |
| Recibo vencido, de outra mesa, de outra pessoa ou de ex-mestre recusado | unidade do recibo e do caso de uso; integração da rota                    |
| Só o total chega aos jogadores                                          | integração: o evento recebido tem só as três chaves; e2e com duas pessoas |

## Tarefas (commits de um PR só)

- [x] Recibo, chaves e rota de revelar.
- [x] Cliente: botão escondida, revelar, histórico e o evento revelado.
- [x] Batalha na ficha aberta pelo mestre e aba Rolagens na mesa.
- [x] e2e, axe, fotos de referência e docs.

**Ação da dona antes de usar em produção:** criar `ROLL_RECEIPT_KEYS` na Vercel. Sem ela, só o revelar fica indisponível.
