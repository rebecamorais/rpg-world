# Passe de UX da ficha, com foco no Status

**Estado:** aprovado pela dona em 09/12, com as duas recomendações e os critérios de aceite abaixo. Em implementação na branch `feat/ux-da-ficha`, issue #396. A Batalha (#366), que tinha de vir antes, entrou na `main` em 09/12 (#395).

**Objetivo:** quem está começando abre a ficha e entende o que o personagem tem e o que pode fazer, sem conhecer antes as mecânicas do sistema. Simplificar a experiência, não o que a ficha faz.

## Decisões (dona, 09/12)

1. Ficam as **cinco abas**: Status, Batalha, Lore, Grimório (Magias) e Inventário (Mochila). Os destinos não se rediscutem.
2. As ações continuam sendo editadas **na Mochila**.
3. O passe vem **depois da Batalha**, com foco no Status, e não se limita ao cabeçalho e aos recursos.
4. O passe contempla:
   - hierarquia pela frequência de uso;
   - cabeçalho compacto, com ver e editar separados;
   - testes contra a morte conforme o contexto, sempre com acesso manual;
   - recursos de classe e espaços de magia com disponibilidade explícita;
   - rótulos claros;
   - legibilidade, acessibilidade e áreas clicáveis;
   - ajuda nos termos;
   - desktop e celular.
5. Ficam a identidade visual, as duas edições do SRD e a arquitetura para vários sistemas.
6. **Fora:** mecânicas novas, modos de visualização, configuração de layout, mudar a navegação e complexidade de arquitetura.

7. **Ver e editar separados nas perícias e salvaguardas.** Consultar nunca altera a ficha; a proficiência se edita por uma ação explícita. Sem modo global de edição. As rolagens, as que existem e as planejadas, continuam cabendo.
8. **Nomes sempre visíveis** em CA, Iniciativa, Deslocamento, Dados de Vida e Percepção Passiva. O ícone fica, mas não é o único jeito de entender. **Substitui** a decisão de novembro, "números de combate só com ícone" ([fase 1 da revisão de telas](../revisao-telas/fase-1-resultados.md)).
9. **Um PR só, exclusivamente de front-end**, sem migration nem mudança no modelo de dados. Se aparecer dependência de backend, avisar antes de ampliar o escopo.

### Critérios de aceite (dona, 09/12)

- [x] PV visível na primeira tela, em desktop e celular representativos.
- [x] Com 0 PV, os testes contra a morte ganham prioridade visual sozinhos. Com PV positivo, não ocupam espaço à toa e continuam acessíveis.
- [x] Recursos de classe e espaços de magia dizem quanto há sem depender só de cor ou quadradinho.
- [x] Recurso que não se aplica ao personagem não aparece.
- [x] Nada importante depende de passar o mouse.
- [x] A ajuda é curta, acessível e não polui a tela.
- [x] Conferido em 2014 e 2024, conjurador e não conjurador, jogador e mestre, claro e escuro, desktop, tablet e celular.
- [x] As cinco abas, os dados existentes e as decisões da Batalha ficam como estão.

O princípio por trás destas decisões vale para o app inteiro: [princípios de UX](../principios-de-ux.md).

## Auditoria

Feita sobre a `main` `a99571bc`: leitura do código das cinco abas e a ficha **editável** aberta no build de produção, em português e no tema escuro. Fichas: uma druida de nível 9 (2014, com espaços de magia) e uma guerreira de nível 3 com 0 PV. Telas: 1280×800 e 390×844 com toque.

**Não foi conferido:** tema claro, tablet, leitor de tela, fichas de 2024, a visão do mestre e o teste com uma pessoa de verdade. Contraste não foi medido de novo.

### O que já funciona e fica

- No celular, a `VitalsBar` deixa PV, CA, iniciativa, deslocamento e percepção à vista, com nome e "Ajustar PV".
- As ações de jogo salvam na hora. "Ajustar PV" e zerar a morte têm Desfazer.
- Espaço gasto tem um traço, não só outra cor. No toque, os quadradinhos têm 44px.
- O `Hint` já explica CA, iniciativa, deslocamento, dados de vida, percepção passiva, salvaguardas e perícias.
- Na Batalha, os botões de dado têm 44px e cada teste tem nome e valor. Na Mochila, a arma equipada tem o selo "Equipado".

### Status

| #   | Sev.  | Achado                                                                                                                                                                                                                        | Onde                                                          |
| --- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| S1  | Alta  | **No desktop, o PV não aparece ao abrir a ficha.** O card de PV começa em 816px, numa tela de 800px. Antes dele vêm o formulário de identidade (234px de altura) e os recursos.                                               | `StatusView.tsx`, `CharacterHeader.tsx`                       |
| S2  | Alta  | No desktop, o cabeçalho é um formulário sempre aberto: nome, nível, XP e quatro seletores. No celular já é um resumo com "Ver detalhes".                                                                                      | `CharacterHeader.tsx`                                         |
| S3  | Alta  | **Tocar no nome de uma perícia ou salvaguarda muda a proficiência.** Quem espera uma explicação ou uma rolagem altera a ficha. Vai para o rascunho, então dá para descartar, mas nada na linha avisa.                         | `SkillsSection.tsx`, `SavingThrowsSection.tsx`                |
| S4  | Alta  | CA, iniciativa, deslocamento, dados de vida e percepção passiva mostram só ícone e número. O nome só abre num balão.                                                                                                          | `ui/stat-block.tsx`                                           |
| S5  | Média | Os testes contra a morte ocupam um card inteiro com 25/27 PV. Com 0 PV, no celular, começam em 894px, fora da primeira tela.                                                                                                  | `DeathSavesCard.tsx`, `StatusView.tsx`                        |
| S6  | Média | Recursos: só quadradinhos, sem número visível ("2 de 2 disponíveis" existe apenas para leitor de tela). O gasto difere só pelo preenchimento. "curto" e "longo" não dizem que são descansos.                                  | `UsePips.tsx`, `ResourcesCard.tsx`                            |
| S7  | Média | Espaços de magia: o total ("12 / 14") aparece, o de cada nível não. Os níveis sem espaço (6 a 9, na druida) também aparecem.                                                                                                  | `SpellSlots.tsx`                                              |
| S8  | Média | A guerreira vê "Pontos de magia 0 / 1", que ela não tem. O padrão da ficha sem sistema de magia é `points`. Já estava na revisão de 15/11.                                                                                    | `MagicSystemCard.tsx`                                         |
| S9  | Média | No celular, o Status tem 4.386px (5,2 telas). O PV e o "Ajustar PV" aparecem duas vezes, e os espaços de magia só começam em 1.478px.                                                                                         | `StatusView.tsx`, `CombatStatsSection.tsx`                    |
| S10 | Média | No celular, as 24 linhas de perícia e salvaguarda são botões de 20px de altura, sem a área de toque de 44px. Os números editáveis de CA, iniciativa e dados de vida também (28px de altura, e 12px de largura com um dígito). | `SkillsSection.tsx`, `SavingThrowsSection.tsx`                |
| S11 | Baixa | Nomes que confundem: "Bônus" (é o de proficiência) e "Percepção 18" na `VitalsBar` (é a passiva; a perícia tem outro valor).                                                                                                  | `messages/{en,pt}.json`, `VitalsBar.tsx`                      |
| S12 | Baixa | Números: "10.5m" com ponto em português, e a iniciativa aparece como "2" no card e "+2" na `VitalsBar` e na Batalha.                                                                                                          | `VitalsBar.tsx`, `BattleVitals.tsx`, `CombatStatsSection.tsx` |
| S13 | Baixa | Sem explicação: bônus de proficiência, a diferença entre valor e modificador do atributo (só no diálogo de editar), PV temporário, espaços de magia e recursos de classe.                                                     | Vários                                                        |

### Outras abas e componentes compartilhados

| #   | Sev.  | Achado                                                                                                                                                | Onde                          |
| --- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| O1  | Média | Batalha: o ataque mostra "1d20 + PROF + DES", sem o total. Quem começa não sabe quanto soma. As salvaguardas, ao lado, mostram o número.              | `AttacksList.tsx`             |
| O2  | Baixa | Batalha sem ataques: o texto manda equipar "na Mochila", mas a aba se chama "Inventário".                                                             | `messages/{en,pt}.json`       |
| O3  | Baixa | A aba Inventário usa uma espada no menu e uma mochila no título da página. Ao lado da Batalha, a espada sugere ataque.                                | `useSheetTabs.ts`             |
| O4  | Baixa | No celular, "Salvar alterações" desabilitado ocupa uma linha no Status e na Lore. Quando há algo a salvar, a barra fixa já aparece com o mesmo botão. | `SaveControls.tsx`            |
| O5  | Baixa | Lore no celular: o lápis dos campos curtos encosta na borda.                                                                                          | `LoreSection.tsx`, `ui/field` |

**Grimório:** nada a mudar neste passe. Os espaços de magia não aparecem lá; fica anotado em "Depois".

## Proposta

Tudo no front-end: nenhum dado salvo muda, sem migration e sem rota nova.

1. **Cabeçalho compacto em todo tamanho de tela** (S1, S2, S11).
   - Retrato menor, "Gnomo · Druida · Nível 9", bônus de proficiência, XP e o botão "Editar".
   - "Editar" abre no lugar os mesmos campos de hoje, como o "Ver detalhes" do celular já faz. Continuam no rascunho.
   - Ficha sem classe abre com os campos à mostra.
2. **O que se usa em jogo vem primeiro** (S1, S5, S9).
   - Desktop, coluna principal: PV e magia, depois recursos, perícias e proficiências. Na lateral: salvaguardas e atributos. Perícias, salvaguardas e atributos continuam abertos.
   - Celular: `VitalsBar`, cabeçalho, recursos, espaços de magia, PV e números, e o resto como hoje.
   - Isso muda a posição da caixa de recursos, que a [spec da #177](../superpowers/specs/2026-11-14-recursos-de-classe-design.md) pôs logo abaixo do cabeçalho.
3. **Testes contra a morte conforme o contexto** (S5).
   - Com PV acima de 0 e sem marcas: uma linha fechada, que abre com um toque.
   - Com 0 PV **ou** com alguma marca: card aberto, logo depois do cabeçalho.
   - Nada é marcado nem zerado sozinho.
4. **Disponibilidade escrita** (S6, S7, S8).
   - Recursos: "1 de 2" visível ao lado dos quadradinhos, traço no gasto (como nos espaços de magia) e "descanso curto" / "descanso longo". Vale para as duas edições, porque os números já vêm de `ResourceBox`.
   - Espaços: "Nv 1 · 4 de 4", e só os níveis que a ficha tem.
   - Ficha sem sistema de magia escolhido e sem pontos nem espaços salvos: o card não aparece, e fica só um botão discreto "Configurar magia". Ficha com qualquer valor salvo não muda.
5. **Ver e editar separados nas perícias e salvaguardas** (S3, S10). As linhas viram texto, e o botão de configurar do card, igual ao dos atributos, abre a edição da proficiência.
6. **Rótulos e números** (S4, S11, S12). Nome curto sempre visível acima do número; o balão continua para a explicação. "Bônus de proficiência", "Perc. passiva", "10,5 m" e "+2".
7. **Áreas de toque** (S10). 44px nos controles que sobrarem no celular, inclusive os números editáveis.
8. **Ajuda nos termos** (S13). O `Hint` que já existe, com uma ou duas frases em `en` e `pt`. Sem tour e sem componente novo.
9. **Ajustes pequenos nas outras abas** (O1 a O5). O total do ataque ao lado da fórmula ("+6"), calculado pelo mesmo código que monta a rolagem; "aba Inventário" no texto; o ícone de mochila; o botão de salvar do cabeçalho só aparece no celular quando há algo a salvar; o lápis no lugar.

### Cuidados

- O descanso leva a pessoa a `sheet-hp`, `sheet-spell-slots`, `sheet-resources` e `sheet-hit-dice`. Esses pontos continuam existindo, com foco.
- O Status também aparece para o mestre, na mesa e na demo, só para leitura. Nessas telas não há "Editar" nem "Configurar magia".
- Componente novo que usa regra de D&D vai em pasta `dnd5e/`: a lista da `system-boundary.unit.test.ts` só encolhe.
- O Status **não** ganha botão de dado: a dona decidiu que ele vem depois de a Batalha ser testada. A linha de texto do item 5 deixa o lugar pronto.

## Como saber se deu certo

| Medida                                   | Hoje                             | Meta                        |
| ---------------------------------------- | -------------------------------- | --------------------------- |
| Desktop: início do card de PV (1280×800) | 816px                            | PV inteiro na primeira tela |
| Celular: início dos espaços de magia     | 1.478px                          | até 1.000px                 |
| Celular: testes contra a morte com 0 PV  | 894px                            | visíveis na primeira tela   |
| Celular: controles abaixo de 44px        | 24 linhas e os números editáveis | nenhum no Status            |

Roteiro da dona, para uma pessoa que nunca usou a ficha, no desktop e no celular:

- [ ] Dizer o PV atual e o máximo.
- [ ] Achar a CA.
- [ ] Achar o modificador de uma salvaguarda.
- [ ] Dizer quais recursos de classe ainda tem.
- [ ] Gastar e devolver um recurso.
- [ ] Achar os espaços de magia disponíveis.
- [ ] Achar uma arma equipada.
- [ ] Entender onde se edita o personagem.
- [ ] Navegar pela ficha no celular.

Os itens com resposta exata na tela também viram teste automático. Se a pessoa não entender que os quadradinhos se tocam, a correção seguinte é um botão "Usar".

## Entrega

Um PR, com um commit por tarefa, testes antes do código, imagens de referência refeitas e conferência nos dois temas, em 2014 e 2024, na visão do mestre e na demo. Estimativa: 2 a 3 dias, com incerteza maior nas tarefas 1 e 2.

1. Cabeçalho compacto.
2. Ordem do Status e testes contra a morte.
3. Recursos e espaços de magia.
4. Perícias e salvaguardas.
5. Rótulos, números, toque e ajuda.
6. Ajustes nas outras abas.

## Depois, fora deste passe

- Botões de dado no Status (dona: depois de a Batalha ser testada).
- Espaços de magia à vista no Grimório, e recursos ou testes contra a morte na Batalha.
- O cartão de PV repetido no celular: o passe só o põe mais abaixo. Tirá-lo pede outro lugar para o PV máximo, a CA e os dados de vida.
- Tour de primeira visita e layout personalizável.

## O que mudou na execução (Claude)

- **Cabeçalho:** o resumo é "Druida 9 · Gnomo", com o bônus de proficiência e o XP na segunda linha. Ficha sem classe abre já nos campos.
- **Ordem no celular e no tablet:** os espaços de magia vêm antes do card de PV, e os números do combate por último, porque a barra do topo já mostra PV, CA, iniciativa, deslocamento e percepção. No desktop e no painel da mesa, números e PV vêm primeiro.
- **Testes contra a morte:** só o PV move o card de lugar; marcar ou zerar nunca o tira de baixo do dedo. Na ficha só de leitura, sem marcas e com PV positivo, ele não aparece.
- **Magia:** sem sistema escolhido, vale o que estiver salvo (pontos ou espaços); sem nada salvo, o jogador vê "Configurar magia" e quem só lê não vê nada. O descanso usa a mesma regra (`magicSystemOf`).
- **Perícias e salvaguardas:** a edição fica num diálogo aberto pela engrenagem do card, com o estado escrito em cada linha. Vai para o rascunho, como antes.
- **Da revisão de código:** fechar a edição da identidade desmonta os campos, para um XP inválido não travar o salvar sem aparecer; a iniciativa aceita "+3"; em bloco estreito o ícone fica acima do número; o foco volta à engrenagem depois de configurar a magia pela primeira vez; ficha sem classe diz "Nível 3" no resumo; quem só lê não vê um sistema de magia escolhido e vazio.
- **Ordem de navegação (pedido da dona, 09/12):** no celular e no tablet, a ordem na página é a ordem na tela, para o teclado e o leitor de tela: recursos, magia, PV, números, testes contra a morte, salvaguardas, atributos, perícias. Quem muda de lugar é o elemento na página, pela largura da tela, sem `tabindex` positivo nem `order` do CSS. Enquanto o servidor não sabe a largura, o CSS desenha o desktop, para nada pular ao carregar.
- **Curar de 0 PV (pedido da dona, 09/12):** o "+" não sai do lugar. No desktop, os testes contra a morte com 0 PV abrem no topo da coluna lateral, e não mais acima da página inteira. Numa coluna só, eles sobem para o topo com 0 PV e, depois da cura, ficam ali abertos até a pessoa recolher ou reabrir a ficha.
- **Da revisão incremental (09/12):** o "+" digitado só vale no campo de bônus (iniciativa); nos PV, "+5" continua sendo erro, para não trocar o valor. Aceito como está: com 0 PV, girar o tablet e passar da largura de desktop tira o foco dos testes contra a morte, porque o card muda de lugar.
- **Nomes visíveis também na mesa:** o bloco de número é o mesmo no combate da mesa e na prévia da página inicial, então os nomes aparecem lá também.
- **Medidas** (1280×800 e 390×844): o card de PV cabe inteiro na primeira tela do desktop (começava em 816 px), e os espaços de magia ficam a menos de 1000 px no celular (eram 1478). O teste `status-first-screen.e2e.test.ts` guarda as duas.

## Aceite da #396, com a evidência

Os testes ficam em `e2e/`. A matriz (`status-matrix`) roda 24 combinações: 2014 e 2024, conjurador e não conjurador, jogador e mestre, desktop (1280×800), tablet (820×1180) e celular (390×844). Em cada uma, o axe roda no tema escuro e no claro. O painel da ficha dentro da mesa tem um teste por tela.

| Critério da issue                  | Evidência                                                                                                                             | Limite da prova                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| PV na primeira tela                | `status-first-screen` (desktop e celular) e as 24 combinações                                                                         | No celular e no tablet, quem mostra os PV é a barra do topo                                                        |
| Testes contra a morte              | `status-first-screen`: com 0 PV, na primeira tela no desktop e no celular; `StatusView.unit`: recolhidos e acessíveis com PV positivo | Numa coluna só, depois de uma cura na mesma visita, ficam abertos até a pessoa recolher                            |
| Disponibilidade escrita            | As 24 combinações: "3 of 4" e "0 of 3" nos espaços, "N of N" nos recursos                                                             | —                                                                                                                  |
| Recurso que não se aplica          | As 12 combinações sem magia: nenhum ponto ou espaço de magia; o mestre não vê "Configurar magia"                                      | —                                                                                                                  |
| Consultar não altera               | As 24 combinações: tocar em perícia e salvaguarda não muda nada nem deixa rascunho; `status-first-screen`: só a engrenagem edita      | —                                                                                                                  |
| Nomes sempre visíveis              | As 24 combinações: os cinco nomes à vista                                                                                             | Percepção Passiva aparece como "Perc. passiva"; o nome inteiro vai para o leitor de tela                           |
| Nada depende do mouse; ajuda curta | `status-matrix`: toda ajuda do Status abre com um toque e com Enter, e tem até 400 caracteres, no celular e no tablet                 | A origem de uma proficiência (classe, antecedente) só aparece ao passar o mouse ou no leitor de tela; já era assim |
| Matriz de conferência              | As 24 combinações e os 3 testes do painel, com axe nos dois temas                                                                     | Navegador Chromium, em inglês; o axe acha parte dos problemas de acessibilidade, não substitui uma pessoa          |

## Validação humana que falta

Nenhuma destas foi feita. Os testes automáticos não as substituem.

- [ ] Leitor de tela real na ficha: VoiceOver no iPhone ou TalkBack no Android, e NVDA ou VoiceOver no computador. Conferir a ordem dos cards, o nome dos números e o estado de perícias e salvaguardas.
- [ ] O [roteiro de nove tarefas](#como-saber-se-deu-certo), com uma pessoa que nunca usou a ficha, no desktop e no celular.
- [ ] A ficha num iPhone com Safari: os testes só usam Chromium.
