# Batalha e dados 3D: exploração de 09/12

> **Exploração, nada em produção.** Protótipo com rolagens simuladas, em `/dev/battle` (404 no site publicado). Pedido da Rebeca na noite de 09/12; as decisões abertas estão no fim. Plano de implementação: [batalha-e-dados-3d](../../plans/2026-12-10-batalha-e-dados-3d.md).

![O protótipo no celular: ataque com vantagem, dano e 8d6](telas/rolagem-3d.webp)

## Recomendação

1. **Trocar a Batalha pela direção B (cards por intenção).** Um grupo por vez (Ataques, Salvaguardas, Testes, Dados), o número é o botão, e um painel fixo mostra a rolagem, a soma e o próximo passo.
2. **Dados rápidos como padrão, 3D como opção.** O rápido leva 0,55 s; o 3D, 1,1 s na primeira rolagem e 0,75 s nas seguintes do mesmo turno.
3. **Dados 3D: construir um desenhador pequeno sobre three.js e cannon-es.** Nenhuma biblioteca pronta serviu (tabela abaixo).

## Como testar

No celular ou no computador, sem instalar nada: o link particular do protótipo está na descrição do PR. No ambiente local:

```bash
npm install
```

```bash
npm run dev
```

Abra <http://localhost:3000/en/dev/battle>. Em **Try options** dá para trocar o dado (Instant, Quick, Immersive), a direção (A, B, C), o servidor (rápido, lento, falha, sem resposta, recusa), a sorte (20 ou 1 natural), o som, os nomes longos e o tema claro.

## O que está errado hoje

| Hoje                                                  | Proposta                                               |
| ----------------------------------------------------- | ------------------------------------------------------ |
| ![Batalha de hoje no celular](telas/hoje-390.png)     | ![Proposta no celular](telas/proposta-390.png)         |
| ![Resultado de hoje](telas/hoje-390-resultado.png)    | ![Resultado novo](telas/proposta-390-vantagem.png)     |
| ![Batalha de hoje no computador](telas/hoje-1280.png) | ![Proposta no computador](telas/proposta-1280-8d6.png) |

As fichas são diferentes: a de hoje é a Ada, da demo, sem ataques; a do protótipo é simulada, com quatro ações.

- **O mesmo botão de dado se repete.** São 43 na ficha do teste visual (com dois ataques) e 39 na Ada, que não tem nenhum. Espada, perícia e salvaguarda têm o mesmo peso.
- **A página é longa.** 3.843 px na Ada a 390 px de largura. A proposta abre com 1.204 px e 9 botões de rolar.
- **O resultado cobre a ficha no celular** e precisa ser fechado antes da próxima rolagem.
- **Nada mostra que o dado rolou.** O número troca na hora. Se a segunda rolagem repete o valor da primeira, parece que nada aconteceu.
- **Depois de acertar, é preciso voltar à lista** para achar o dano daquela arma.
- **A soma fica escondida** atrás de "ver a soma".

## As três direções

| Critério                            | A, compacta                 | **B, cards (recomendada)**        | C, perguntar antes (Foundry)       |
| ----------------------------------- | --------------------------- | --------------------------------- | ---------------------------------- |
| Salvaguarda simples                 | 1 toque                     | 1 toque                           | 2 toques                           |
| Salvaguarda com vantagem            | 2 toques                    | 2 toques                          | 2 toques                           |
| Ataque e dano                       | 2 toques                    | 2 toques                          | 3 toques                           |
| Altura da página a 390 px           | 1.880 px                    | 1.204 px                          | 887 px, com os grupos fechados     |
| Carga de leitura (avaliação minha)  | Alta: 44 valores de uma vez | Baixa: um grupo de cada vez       | Baixa, mas cada rolagem interrompe |
| Acessibilidade (axe, dois temas)    | Sem problema                | Sem problema                      | Sem problema                       |
| Combina com o app (avaliação minha) | Parcial                     | Sim: cards, abas e tokens de hoje | Parcial                            |
| Custo (avaliação minha)             | Baixo                       | Médio                             | Médio                              |

Hoje são 2, 3 e 4 toques nos mesmos casos, contando fechar o resultado. Em B e C, salvaguardas e testes somam um toque quando o grupo está fechado.

**Por que B.** É a única que resolve a poluição sem cobrar um toque por rolagem. **O que se perde:** salvaguardas e testes ficam atrás de uma aba, e quem esquece a vantagem rola sem ela (a C evita isso).

| A, compacta                                    | C, perguntar antes                                    |
| ---------------------------------------------- | ----------------------------------------------------- |
| ![Direção A](telas/direcao-a-compacto-390.png) | ![Direção C](telas/direcao-c-perguntar-antes-390.png) |

## Tempo da rolagem

Medido do toque ao número, com servidor simulado de 120 ms:

| Modo                | Primeira | Seguintes | Servidor de 1,8 s | Para quem                       |
| ------------------- | -------- | --------- | ----------------- | ------------------------------- |
| Instantâneo         | 0,12 s   | 0,12 s    | 1,8 s             | "Reduzir movimento" e quem quer |
| **Rápido (padrão)** | 0,55 s   | 0,55 s    | 1,8 s + 0,18 s    | Todo mundo                      |
| Imersivo, 3D        | 1,1 s    | 0,78 s    | 1,8 s + 0,65 s    | Quem liga a opção               |

- O pedido sai no toque. A animação cobre a espera do servidor e só soma o pouso mínimo depois de uma resposta lenta.
- Um toque no painel pula para o resultado. Rolar outra ação também.
- Um crítico brilha **depois** do pouso, sem atrasar o número.

Ontem à noite eu tinha sugerido 0,9 s para tudo. Com o 3D funcionando, separar os modos ficou melhor: 0,55 s no dia a dia, e o tempo maior só para quem escolhe ver o dado.

## Dados 3D

![Crítico no celular](telas/proposta-390-critico.png)

O servidor decide, o dado só mostra. Os dados sobem no toque; quando a resposta chega, o sólido é **renumerado** por uma das rotações dele sobre si mesmo, no ar, e cai no valor certo. O contorno não muda, então ninguém vê o dado pular.

### Bibliotecas

| Candidata                                                                                                | Cai no valor pedido?                                                                | Peso (gzip)                        | Última versão                    | Licença                                           | Veredito                                                                              |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [Dice Box / Fantastic Dice](https://github.com/3d-dice/dice-box)                                         | **Não documentado:** o README diz que ela devolve o resultado quando os dados param | cerca de 580 KB (BabylonJS e Ammo) | 08/2024                          | MIT                                               | Não                                                                                   |
| [Dice Box ThreeJS](https://github.com/3d-dice/dice-box-threejs)                                          | d6 a d100 certos; **d4 errado** (3 de 8 no teste, o que o acaso daria)              | 144 KB, mais texturas e sons       | 10/2022                          | MIT; origem das texturas e dos sons não informada | Não                                                                                   |
| [Dice So Nice](https://gitlab.com/riccisi/foundryvtt-dice-so-nice)                                       | Sim                                                                                 | não medido                         | ativa                            | **AGPL-3.0**, e feita para o Foundry              | Só inspiração                                                                         |
| [Dice 3D](https://dice3d.app/)                                                                           | Não informado                                                                       | não medido                         | não informado                    | Não informada; temas pagos                        | Não                                                                                   |
| [Modelo do Sketchfab](https://sketchfab.com/3d-models/dice-d796ac8f56db4dc78ed18be534939225)             | Só um modelo, de 33,8 mil triângulos                                                | não medido                         | 06/2021                          | CC BY 4.0                                         | Não precisa                                                                           |
| [Free3D](https://free3d.com/3d-models/dice), [itch.io](https://itch.io/game-assets/free/tag-3d/tag-dice) | Só modelos                                                                          | não medido                         | varia                            | **Não verifiquei:** os sites recusaram o acesso   | Não                                                                                   |
| CSS 3D, sem biblioteca                                                                                   | Daria                                                                               | quase zero                         | -                                | nossa                                             | Descartei sem testar: 8d6 já são 48 camadas, e a luz teria que ser refeita por quadro |
| **Próprio, com three.js e cannon-es**                                                                    | **Sim, em todo valor de todo dado** (teste unitário e 40 arremessos no navegador)   | 157 KB, só quando ligado           | three 10/2026; cannon-es 08/2022 | MIT as duas                                       | **Construir**                                                                         |

**Licenças do que entra:** three.js e cannon-es são MIT, compatíveis com a GPLv3, e não trazem outras dependências. Geometria, desenho dos números e som são gerados por código nosso. A fonte dos números é a Cinzel, que o app já usa. Não há nenhum arquivo de modelo, imagem ou som.

**Risco:** a cannon-es não recebe versão desde 2022. Ela pesa 24 KB e só faz o movimento; se virar problema, os arremessos podem ser gravados uma vez e servidos prontos, sem física no navegador.

### Medições

| O quê                                               | Resultado                                                                  |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| Peso extra para quem não liga o 3D                  | 0 KB                                                                       |
| Peso ao ligar                                       | 157 KB em um arquivo, depois que a página fica ociosa                      |
| Pronto para rolar                                   | 95 ms neste computador; 347 ms com a CPU 4x mais lenta (sem contar a rede) |
| Calcular um arremesso                               | 1 ms (1 dado), 5 ms (8d6); 18 ms com a CPU 4x mais lenta                   |
| Quadros, em placa de vídeo real (RTX 5070, 1280 px) | 60 por segundo; 0,2 ms de CPU por quadro (p95 0,6 ms)                      |
| Depois que os dados param                           | O laço de desenho para; nada roda                                          |
| 30 arremessos seguidos                              | A memória não cresce (3 geometrias, 5 texturas)                            |
| Sem WebGL, ou contexto perdido no ar                | O resultado aparece mesmo assim, uma vez só, com o dado plano              |

## O que foi testado

Tudo abaixo passou no build de produção ([validar.mjs](validar.mjs), [medir.mjs](medir.mjs)):

- 320, 390, 768 e 1280 px, com nomes longos, nas três direções: sem rolagem lateral.
- 40 arremessos: os dados na mesa leem o resultado, e nada na página o conta antes.
- Toque duplo e toques repetidos com o servidor lento: uma rolagem só.
- Falha, recusa e falta de resposta: aparecem na hora, e nada rola sozinho.
- Teclado, "reduzir movimento" (nem baixa o 3D) e as regras do axe nos dois temas.

![Servidor lento](telas/proposta-390-servidor-lento.png) ![Falha](telas/proposta-390-falha.png)

**Não testei:** celular de verdade, Safari, leitor de tela, o som no ouvido e pessoas jogando. O consumo de bateria também não foi medido.

## De onde veio cada ideia

- **[Card de ataque do Foundry](https://github.com/foundryvtt/dnd5e/wiki/Activity-Type-Attack):** "Attack" e "Damage" no mesmo card. Virou o "Roll damage" no resultado do ataque.
- **[Dice So Nice](https://riccisi.gitlab.io/foundryvtt-dice-so-nice/api/roll/):** a mensagem fica escondida até o dado parar, e [cada dado cai no número já sorteado](https://riccisi.gitlab.io/foundryvtt-dice-so-nice/guide/interactive-throws/).
- **[Pedido de atalhos no dnd5e](https://github.com/foundryvtt/dnd5e/issues/5338):** quem joga muito quer pular a pergunta do Foundry. É o argumento contra a direção C.
- **21st.dev:** [Segmented Tabs](https://21st.dev/@micka_design/components/tabs-base) para os grupos. [Rolling Digits](https://21st.dev/@edwinvakayil/components/rolling-digits) foi descartado: passa por números que ninguém rolou e pede a biblioteca motion. [Dice Throw](https://21st.dev/@whosmariiia/components/dice-throw) só mostra d6.
- **UI UX Pro Max:** o estado final não pode depender do fim da animação (por isso há um temporizador), bloqueio de toques repetidos e anúncio com nome, nunca um número sozinho.

## Decisões abertas, para a Rebeca

1. **Trocar a Batalha pela direção B?** Recomendo sim. Ela junta o número e o botão, e a revisão do desenho pedia o botão de dado separado do nome e do valor (B1, seção 11). O risco é um toque sem querer mandar uma rolagem para a mesa.
2. **Qual dado vem ligado?** Recomendo o rápido, com o 3D como opção da pessoa.
3. **Aceitar three.js e cannon-es como dependências de produção?** Recomendo sim, só para quem liga o 3D.
4. **Magias na Batalha?** O protótipo mostra Fire Bolt e Fireball, mas a rota de hoje não conhece magias. Recomendo uma issue própria, depois da troca.
