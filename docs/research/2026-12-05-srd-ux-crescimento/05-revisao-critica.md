Stream: Revisão crítica · Date: 2026-12-05 · Model: claude-opus-5-5 (inherited)

# Revisão crítica das três opções (rolagem, ordem do SRD, crescimento)

Objetivo: derrubar cada opção pelo jeito mais barato, achar o requisito que ela não cobre e propor algo mais simples. Base: os findings 01 a 04 desta pasta, o `docs/INDEX.md`, as decisões da dona (a) a (d) e conferência no código da worktree `engineering-issues-1693aa` (HEAD `229fddfc`). Só leitura.

## Findings

### A1. "Tocar no valor" da característica bate de frente com a edição (alta)

- **O que falha:** na `AttributeCard` o cartão inteiro, com o `+N` grande do modificador, já é um único `<button>` que abre o diálogo de edição do atributo (`AttributeCard.tsx:66-96`, `DialogTrigger asChild`). Não dá para pôr um botão de rolar dentro de outro botão, e mudar o toque do cartão de "editar" para "rolar" muda um gesto que existe hoje.
- **Salvaguardas e perícias:** o `+N` é um `<span>` de `w-6` (24 px) colado no `Hint` "(DES)" de `w-10`, que também abre com toque (`SkillsSection.tsx:94-111`); na salvaguarda fica ao lado do botão "voltar ao que a classe diz" (`h-7 w-7`, `SavingThrowsSection.tsx:85-97`). O alvo de 24 px passa no mínimo do WCAG 2.5.8, mas fica longe dos 44 px que o projeto já busca ("easy to hit on a phone", `:69`). Errar o alvo para a esquerda alterna a proficiência; para o lado, abre o hint.
- **Atenuante conferido:** a edição vai para um rascunho com barra de salvar (`SaveControls.tsx:363-400`, `DraftDialogFooter`), então o toque errado não perde nem reinterpreta dado salvo (decisão b intacta). Mas faz a barra de salvar aparecer no meio do combate, e um "Salvar tudo" distraído grava a proficiência trocada.
- **Mais simples:** fase 1 só em salvaguardas e perícias, com a linha inteira à direita do nome como alvo (valor + área até a borda, ≥44 px de altura), e o teste de atributo fora da fase 1 ou num botão pequeno de dado dentro do diálogo do atributo. Alternativa mais segura ainda: um modo "Jogar" na ficha (sem edição), em que a linha inteira rola; pede só um toggle, e resolve o conflito de gesto de uma vez.

### A2. A rolagem conflita com a decisão (a)? Em parte, e o custo real é fazer a soma duas vezes (média)

- **O texto da decisão** (memória `sheet-changes-last`, 30/11) fala de issues de **conteúdo do SRD**: elas saem só com dados, e "mostrar na ficha e aplicar na criação" fica para o fim. Rolagem não é conteúdo do SRD, então a letra da decisão não a proíbe. O porquê da decisão vale: "a ficha é mexida uma vez só, depois que todo o conteúdo existe".
- **Onde morde:** os termos que a "soma rotulada" vai precisar vêm justamente do pacote adiado: meia proficiência do Bardo (`getHalfProficiencyBonus` existe e ninguém chama, conferido), Talento Confiável, Exaustão de 2024 (−2 em todo Teste de d20, em `conditions.json`, sem uso), Inspiração (#283, que dá vantagem), bônus de talento e espécie. Rolar antes significa desenhar o breakdown com dois termos e reabrir a mesma tela depois.
- **Agravante:** o `+N` de um Bardo já está errado hoje (sem meia proficiência). Um rolador com conta "explicada" dá autoridade a um número errado.
- **Mais simples:** perguntar à dona se (a) cobre funções novas da ficha. Se for rolar antes, o breakdown deve ser só o que `calculateSkillValue`/`calculateSavingThrow` já somam (d20 + atributo + proficiência/especialização), sem um termo "outros" vazio; os termos novos entram junto com o pacote final da ficha, num mesmo lugar (uma função que devolve as parcelas, usada pelo `+N` e pela conta).

### A3. Log no aparelho por dia/sessão não se paga se a fase 2 vier (média)

- **O que falha:** "sessão" não existe no aparelho (não há entidade de sessão nem no banco; o diário é um Google Docs embutido, `PartyJournal.tsx`). Separar por dia/sessão, limpar e persistir em `localStorage` é UI e teste para um log que, numa mesa, será substituído pelo da fase 2, e que fica preso a um navegador (a mesma ficha abre em `/system/.../character/[id]` e em `/parties/[id]/characters/[id]`).
- **Requisito esquecido:** quem joga sem mesa só precisa de "o que eu acabei de rolar". Ninguém pediu histórico de dias (os findings não trazem nenhum pedido).
- **Mais simples:** últimas ~10 rolagens em memória (estado React, opcionalmente `sessionStorage`), sem divisão nem botão de limpar; somem ao fechar a aba. Zero chave de armazenamento para migrar depois.

### A4. Fase 2: "broadcast no canal privado da mesa" contradiz a visibilidade pedida (alta)

- **O que falha:** o canal `party:<id>` hoje leva só `'{}'` e o cliente refaz o fetch pela API, de propósito: "nobody receives what they may not see" (`usePartyChannel.ts:44-45`; `party_realtime.sql:34`). Todo membro da mesa assina esse canal. Um broadcast com o resultado vaza a rolagem "só mestre" para todos. Ou o desenho segue o padrão atual (ping vazio + refetch filtrado no servidor), ou abre um segundo canal só do mestre.
- **Requisito esquecido: confiança.** Se o d20 sai no cliente e o cliente grava `party_rolls`, qualquer um forja um 20 pela API. Um log compartilhado exige o sorteio no servidor (a rota que grava sorteia), o que muda a fase 1: o mesmo toque passa a esperar a rede quando há mesa. O 02 levantou a pergunta (questão 6); a proposta não responde.
- **"Só eu" numa tabela da mesa** não faz sentido: é o log local. Sobram duas visibilidades (todos, só mestre).
- **Mais simples:** (1) ping vazio + refetch filtrado, sorteio na rota, duas visibilidades; ou (2) sem tabela nenhuma: rolagens públicas por broadcast efêmero, sem histórico depois de recarregar e sem rolagem oculta. A (2) não tem migration, retenção nem cron, mas aceita forja e não guarda nada.

### A5. Custo de `party_rolls` no plano Free: linhas não são o problema (baixa)

- **Conta grosseira:** uma linha ~200 B com índice; 10 mesas × 4 sessões × 300 rolagens = 12 mil linhas/mês ≈ 2,4 MB. Os 500 MB do Free (limite de memória, não conferido nesta rodada) levam anos. Mensagens de Realtime: 1 ping × ~6 assinantes por rolagem, longe da cota mensal.
- **O custo real é da mantenedora:** migration só aditiva, RLS, testes de visibilidade, retenção (já há padrão de cron em `app/api/cron/cleanup-avatars`) e o refetch de todos os clientes a cada rolagem (chamadas na Vercel). Sem backup (c), o log é dado descartável: aceitável, mas é preciso dizer isso na tela ("o log some depois de N dias").
- **Mais simples:** retenção curta fixa (ex.: 30 dias ou últimas 200 por mesa) apagada no próprio insert, sem cron novo e sem "limpar por sessão".

### A6. Fase 3 (webhook do Discord) tem alternativa sem backend (média)

- **O que falha:** a URL do webhook é segredo guardado no banco; o envio precisa de fila por causa do rate limit; e é manutenção contínua (03 F9: Avrae com atrasos e rolagens que somem). Para uma pessoa só, é a parte mais cara das três fases.
- **Mais simples:** botão "copiar/compartilhar" no resultado (texto de uma linha via Web Share API ou área de transferência). A pessoa cola no Discord da mesa. Nenhuma tabela, nenhum segredo, funciona sem mesa e na demo.

### A7. Rolagem não é o motor de crescimento; o português de 2024 é, e está vazio (alta)

- **Conferido em `content/dnd5e/srd-5.2/i18n/pt/`:** magias 339 com nome e **0 com descrição**; itens 349 nomes e 0 descrições; espécies, antecedentes, talentos e glossário: sem arquivo pt. No 5.1 as 319 magias têm descrição em pt.
- **O que falha na opção 3:** a página "Ficha de D&D 5e 2024 em português" e o ângulo "a Wizards parou de traduzir" prometem um 2024 em português que o app não entrega: a pessoa chega e lê o texto das magias de 2024 em inglês (ou vazio, não abri o app). Isso queima o único público em que o 04 vê pouca concorrência.
- **Também invalida a ordem da opção 2:** "terminar o conteúdo em arquivo" não inclui traduzir o que já está em arquivo, e a fonte de 2024 em pt (`decito`) tem `"license": "none declared"` em `providers.json`, então não dá para importar as descrições de lá.
- **Mais simples:** a página e o post em PT focarem 2014 ("magias do SRD 5.1 em português"), que existe; e uma issue para as descrições pt de 2024 (Weblate, com tradução automática revisada), antes de qualquer peça de marketing sobre 2024.

### A8. Risco jurídico no texto de SEO: a OGL das traduções pt (média)

> **Pergunta de conformidade em aberto, não conclusão (revisão do PR #371).** O que segue é uma leitura de memória da OGL 1.0a, sem o texto relido e sem parecer jurídico. Não decide nada: antes de publicar página ou post com o texto pt, a licença tem que ser conferida no texto oficial (e, se for o caso, com quem entende do assunto).

- **O que o 04 não viu:** o pt vem do Foundry VTT Brasil sob **OGL 1.0a** (`providers.json`, `messages/pt.json:1088`), não CC-BY. A seção 7 da OGL 1.0a proíbe indicar compatibilidade com marca registrada "in conjunction with a work containing Open Game Content" sem acordo à parte. O argumento de uso nominativo do 04 (F6) vale para o conteúdo CC-BY; não afasta a cláusula contratual da OGL sobre o texto pt. Uma página "Ficha de **D&D** 5e em português" que vende justamente o texto OGL é o caso mais exposto.
- **Também:** "2024" no título sugere o Livro do Jogador de 2024 inteiro; o app só tem o SRD 5.2.1.
- **Mais simples:** nas páginas e posts novos, "ficha para a 5ª edição", "SRD 5.1 / 5.2.1" e "compatível com a 5ª edição"; não usar "D&D" no título dessas páginas. Não é parecer jurídico; o título atual do site ("fichas de D&D 5e grátis") fica como pergunta para ela.

### A9. Indexar a /demo: o motivo do `noindex` não é só "até as revisões" (média)

- **Conferido:** o próprio `layout.tsx:21-22` dá outro motivo: "A showcase, not content to rank: the sheets are fiction". A spec da demo registra que as personagens são inspiradas em pessoas reais, algumas falecidas há pouco, com "possíveis direitos de personalidade pós-morte e de herdeiros", e que a revisão jurídica "não foi feita" (spec, seção "Licença e pessoas reais"). Indexar amplia essa exposição.
- **Ganho pequeno:** a demo já tem link na home e em `/features`, que estão indexadas; o buscador e a pessoa chegam a ela por ali.
- **Mais simples:** deixar o `noindex` e melhorar o CTA "Ver demo" das páginas indexadas, ou indexar só a página de entrada da demo com título próprio, mantendo as fichas com `noindex`.

### A10. Rolar antes ou depois, dado o objetivo de crescer (média)

- Nenhum finding mostra rolagem trazendo gente: o crescimento citado (04 F2, F3) vem de mesa convidada, de não pedir conta e do Discord. Rolagem aumenta o uso de quem já está numa mesa, não a descoberta.
- **Recomendação mínima que sobrevive às críticas:** primeiro o que é barato e não toca a ficha (tópicos do GitHub, listas awesome, posts com foco em 2014), em paralelo a issue das descrições pt de 2024; depois a fase 1 da rolagem reduzida (salvaguardas e perícias, resultado com conta, vantagem depois, `aria-live`, últimas rolagens em memória, botão copiar), que custa pouco e serve à demo e a quem joga em mesa física; a fase 2 só se alguma mesa real pedir.

## Sources

- Findings `01-srd-lacunas.md`, `02-ux-estado-atual.md`, `03-ux-padroes-de-rolagem.md`, `04-crescimento.md` (esta pasta).
- Código: `src/frontend/components/character/stats/{AttributeCard,SavingThrowsSection,SkillsSection}.tsx`, `src/frontend/components/character/sheet/SaveControls.tsx`, `src/frontend/hooks/usePartyChannel.ts`, `database/migrations/20261115220000_party_realtime.sql`, `app/[locale]/(demo)/demo/layout.tsx`, `app/api/cron/cleanup-avatars/route.ts`, `shared/systems/dnd5e/calculations.ts`.
- Dados: `content/dnd5e/providers.json`; contagem por script de `content/dnd5e/srd-5.{1,2}/i18n/pt/*.json`; `messages/pt.json:1088-1091`.
- Docs: `docs/INDEX.md`, `docs/superpowers/specs/2026-11-04-demo-the-pioneers-design.md`; memórias `sheet-changes-last` e `supabase-free-plan`.
- Grep de conferência: nenhum rolador (`d20`, `advantage`, `vantagem`, `roll*`) em `src/ shared/ app/` fora de teste; o único `Math.random` de produção é `useThematicLoading.ts:31`. Confirma o 02.
- OGL 1.0a, seção 7: texto citado de memória, não relido nesta rodada.

## Limitations

- Não abri o app: o efeito da descrição pt vazia de 2024 (cai para o inglês ou fica em branco) e o tamanho real do alvo de toque não foram vistos na tela.
- Os limites do plano Free (500 MB, cota de Realtime) são de memória, não conferidos na doc atual da Supabase.
- A leitura da OGL e do direito de personalidade não é parecer jurídico.
- Não li o Project 1 nem perguntei à dona como ela lê a decisão (a).

## Confidence

- A1 (gesto e alvo): alta, código lido.
- A2 (decisão a): média; depende de como a dona lê a própria decisão.
- A3, A5, A6: média-alta; A5 depende dos limites do Free não conferidos.
- A4 (vazamento e forja): alta para o vazamento (código lido); alta para a forja (consequência direta de sorteio no cliente).
- A7 (pt 2024 vazio): alta para os arquivos; média para o que a tela mostra.
- A8 (OGL): média; cláusula citada de memória e de aplicação discutível a um app.
- A9: alta para o motivo no código e na spec; média para o ganho de SEO.
- A10: média; não há dado de uso nem de origem de tráfego.

## Unresolved questions

1. A decisão (a) de "ficha por último" vale também para funções novas da ficha (rolagem), ou só para usar o conteúdo do SRD?
2. Num log de mesa, o sorteio precisa ser no servidor (anti-forja), ou a mesa confia em quem rola?
3. Ficha em "modo jogar" separado da edição: ela quer? Resolve o conflito de toque em atributos, perícias e salvaguardas.
4. As descrições pt de 2024 entram antes de qualquer divulgação em português? Por qual fonte, se o `decito` não declara licença?
5. "D&D" no título do site e das páginas novas, dado que o texto pt é OGL 1.0a: manter ou trocar por "5ª edição"?
6. O `noindex` da demo é por causa das pessoas reais retratadas, ou só por causa das revisões?
