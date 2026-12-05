Stream: UX — padrões de rolagem e log em outras ferramentas · Date: 2026-12-05 · Model: claude-opus-5-5 (inherited)

# Padrões de rolagem e log de sessão em outras ferramentas

Pergunta: como outras ferramentas resolvem (a) o log de rolagens da sessão, (b) a rolagem rápida de salvaguarda e perícia com modificador e proficiência, (c) a soma fácil de entender ("de onde vem o +7"). Pesquisa só na web pública, com buscas genéricas; nada do código ou dos dados do rpg-world saiu daqui. Padrões, não aparência: nada de copiar visual ou marca.

Várias páginas oficiais (suporte do D&D Beyond, ajuda do Roll20, wiki do Roll20) responderam 403 ao fetch; nesses casos o texto vem do trecho do buscador ou de páginas oficiais vizinhas, e a confiança está marcada.

## Findings

### F1. Gatilho: tocar no número ou no nome rola direto, com o padrão "normal"

- **D&D Beyond:** as caixas da ficha (salvaguarda, perícia, iniciativa, ataque) são roláveis com um clique; o menu de contexto (clique direito no desktop, toque longo no celular) abre vantagem/desvantagem e o destino da rolagem. Evidência: resposta da equipe no fórum ("right-clicking or long-pressing on the appropriate button") e o changelog 1013 ("right-click a rollable box on the character sheet").
- **Shard Tabletop:** "hot spots" na ficha para iniciativa, testes de atributo, salvaguardas, perícias, ataques e dano. Evidência: blog oficial "Dice, dice baby".
- **Roll20 (ficha 5e oficial):** passar o mouse sobre o nome da perícia/atributo (fica vermelho) e clicar. Evidência: trecho da ajuda oficial e wiki da ficha 5e.
- **Fight Club 5e (iOS):** "all of your stats and attacks can be rolled with a tap of a button". Evidência: listagem na App Store; sem documentação de vantagem nem de histórico.
- **Plugin aberto "5e Character Sheet" (Obsidian, MIT, SRD 5.1 e 5.2.1):** clicar em qualquer bônus rola; Shift = vantagem, Ctrl/Cmd = desvantagem. Evidência: página do plugin na comunidade Obsidian.
- **Foundry VTT (sistema dnd5e):** clicar abre um diálogo de configuração (vantagem, bônus situacional, modo); Shift pula o diálogo. Vários módulos populares existem só para tirar esse diálogo do caminho ("Faster Rolling by Default", RSReforged, MARS 5e), o que mostra que o diálogo obrigatório é atrito sentido pela comunidade.
- **Avrae (Discord):** comando de texto: `!check stealth adv`, `!save dex dis`, `-b 2` para bônus, `-rr 3` para repetir; inline `[[c:stealth]]` / `[[s:con-2]]`. O personagem é importado do D&D Beyond, Dicecloud ou Google Sheets.

**Padrão comum:** o alvo de toque é o próprio valor (o "+7"), não um botão separado; o clique simples rola normal; a variação (vantagem, destino) fica num gesto secundário ou num seletor.

### F2. Vantagem/desvantagem: quatro modelos, cada um com reclamação

1. **Gesto secundário antes de rolar** (D&D Beyond: clique direito/toque longo; Obsidian: Shift/Ctrl). Problema: não é descobrível no toque. No D&D Beyond houve reclamações de que o clique direito sumiu numa versão do rolador e de que o menu sobreposto tapava a escolha de vantagem em tela pequena ou com zoom (comentário de Invictus92 no changelog 1013; fórum "new dice roller", 28/02).
2. **Corrigir depois de rolar** (Shard: a janela do resultado de d20 "can add advantage or disadvantage after it's made"; Foundry: módulos "retroactive advantage", RSReforged, BetterRolls com botões [-]/[+] no card). Rola um d20 e só rola o segundo quando a pessoa marca vantagem. Funciona bem no celular e respeita o fluxo de mesa ("o mestre diz 'com vantagem' depois que você já rolou").
3. **Sempre rolar dois d20** (Roll20: "Always Roll Advantage" é o padrão da ficha 5e; o grupo lê o da esquerda se não houver vantagem). Pedido explícito de usuários do D&D Beyond no changelog 937 ("always roll 2d20"). Simples, mas mostra um número a mais para quem não precisa.
4. **Seletor/toggle persistente** (Roll20: Adv/Disadv toggle e "Roll Queries" com opções sempre/toggle/perguntar/nunca; Owlbear Rodeo 2.0: escolhe vantagem/desvantagem antes de rolar; Foundry: diálogo). Reclamação recorrente: um clique extra em toda rolagem (changelog 1013: Schwolop, Mistborn20, illujun).

- **Mostrar os dois dados importa:** usuários do D&D Beyond reclamam que, mostrando só o resultado, "é difícil saber se a vantagem foi aplicada" (fórum "new dice roller", jl8e, 27/02) e pedem "ver cada d20 separado".

### F3. Decomposição da soma ("de onde vem o +7")

- **Foundry (núcleo):** clicar no total da mensagem no chat expande e mostra cada dado; clicar de novo recolhe (artigos oficiais Dice e Chat). O núcleo mostra a fórmula e os dados, mas não rotula a origem de cada parcela; o módulo "Sephral's Roll Breakdown" existe para isso: botão **Breakdown** no card, recolhido por padrão, com os bônus por origem e o motivo da vantagem quando o dado tem essa informação ("only displays information that is actually available in the roll data"). Visibilidade configurável: só GM, GM e dono, todos.
- **Roll20:** tooltip ao passar o mouse sobre o resultado, com rótulos inline (`[[1d20 + 3[DEX] + 2[PROF]]]`). Reclamação registrada no wiki de uma ficha comunitária: tooltips "really hard to read and full of math". E tooltip de hover não existe no toque.
- **D&D Beyond:** o log mostra o total "plus any modifiers" e o dado; tocar na entrada expande "more information about the roll". Pedido antigo e não atendido: decompor em "d20 + Prof + Expertise + Ability Mod" (fórum de feedback). Extensões de terceiros (Rollwarden) oferecem "breakdown popup showing which dice came from where".
- **Avrae:** a saída em texto mostra a expressão com o dado entre parênteses e o total (formato `1d20 (12) + 5 = 17`, observado em uso; a página oficial lida não mostra o formato literal).

**Padrão comum:** o resultado principal é um número grande; o detalhe fica um nível abaixo (expandir/recolher). Ferramentas que rotulam as parcelas por nome (atributo, proficiência, especialização, bônus de item) são as mais elogiadas; tooltip só de hover é a pior opção para celular e para leitor de tela.

### F4. Escopo e visibilidade do log

- **Foundry (oficial):** quatro modos: Público, GM Roll (quem rolou + GMs), Blind (só GMs; quem rolou não vê), Self (só quem rolou). Mensagem privada pode ser revelada depois ("Reveal to Everyone") ou escondida de novo. O seletor do chat define o padrão das rolagens automáticas. Módulos ("Actually Private Rolls", "Geano's Secret Rolls") apontam que o modo padrão ainda deixa um placeholder visível para os outros.
- **D&D Beyond (changelog 1013):** destinos Everyone / Self / Dungeon Master; o padrão fica num dropdown no topo do log; a escolha por rolagem fica no clique direito. Reclamações: o padrão não persiste entre sessões (DM refazendo "Self" a cada encontro) e rolar "para o DM" não aparecia no log (fórum "new dice roller", Regen, 01/03).
- **Owlbear Rodeo 2.0 (blog oficial):** toggle de rolagem oculta; os outros veem que alguém rolou, sem o resultado.
- **Shard:** rolagens do mestre ocultas dos jogadores por padrão.
- **Roll20:** "Whisper rolls to GM" por ficha (nunca / toggle / perguntar / sempre), não global. Fórum: confusão porque a configuração mora na ficha e não no jogo.

**Padrão comum:** três níveis bastam na prática: todos da mesa, só o mestre, só eu. O mestre costuma rolar oculto por padrão. A escolha fica num padrão persistente mais uma exceção por rolagem.

### F5. Persistência e limpeza do log

- **Foundry:** o log é do mundo (campanha); o GM exporta para .txt e limpa tudo, ou apaga mensagens individuais (artigo Chat).
- **D&D Beyond:** o log é por campanha, sem limpeza: tópicos de 2021 a 2025 pedem "clear the game log" e a resposta é que não há; a saída citada é criar outra campanha. Pedido de separar por sessão; relato de que o log fica lento "with more rolls in the log". Retenção não documentada.
- **Owlbear Rodeo:** "recent rolls" como atalho para repetir rolagens recentes; não achei log persistente oficial (extensões de terceiros adicionam).
- **Padrão:** log por mesa com corte por sessão (ou ao menos "limpar" e "exportar" pelo mestre) é o que falta nas grandes ferramentas.

### F6. Tempo real

- **Owlbear Rodeo:** multiplayer desde o início; motor de física determinístico "to guarantee that all players are seeing the exact same roll". As rolagens dos outros aparecem numa prévia pequena da bandeja deles.
- **D&D Beyond:** notificação quando outro personagem rola com o log fechado; log acoplável ao lado da ficha. Mas o log não chegou ao app móvel no lançamento (changelog 937).
- **Reclamação:** em mesa com muitas rolagens simultâneas, é difícil saber "qual dado é de quem" (fórum "new dice roller", HarmAssassin).

### F7. Animação, desempenho e movimento reduzido

- O rolador 3D novo do D&D Beyond recebeu 85,5% de "terrible switch" numa enquete do próprio fórum: travamentos no navegador e no iPad, dados que ficam tempo demais na tela, número tapado pelos dados, sons, e pedido de "an easy toggle" para não renderizar as rolagens dos outros e de esconder a animação mantendo a conta.
- Já no lançamento do log (changelog 937) pediam "faster rolls without dice animation".
- Owlbear 1.0: dados se esbarrando fizeram pessoas "não confiarem" no resultado; a 2.0 tornou o reroll explícito.
- Nenhuma fonte oficial lida trata `prefers-reduced-motion`. A orientação geral (web.dev) é respeitar a preferência do sistema; para dados, "pular para o fim" (mostrar o resultado direto) é a alternativa natural.

### F8. Acessibilidade (leitor de tela)

- Relatos: diálogos pop-up do construtor do D&D Beyond "entirely invisible to screen reader software"; no Roll20 um jogador cego só alcançava o chat, e a saída de rolagem "not formatted to be nicely read aloud" (fórum Fantasy Grounds, 2018). Jogadores cegos recorrem a planilhas próprias e a apps dedicados que leem o resultado em voz alta.
- Nenhuma das ferramentas grandes documenta região `aria-live` para resultados. Implicação: anunciar o resultado como frase curta ("Furtividade: 17 (12 no dado, +5)") é diferencial barato.

### F9. Integração com Discord

- **D&D Beyond + Avrae (oficial):** o mestre liga a campanha a um canal com `!campaign`; rolagens da ficha e do app vão para o canal em tempo real, e testes/salvaguardas feitos no canal voltam para a ficha ("Dice Sync"). Exige vincular contas (até 15 min). Reclamações: atrasos de até uma hora, rolagens que param de chegar sem aviso (fórum, 2023). Não documenta o que acontece com rolagens privadas.
- **Foundry → Discord por webhook** (módulo "Foundry to Discord"): o GM cola a URL do webhook; espelha mensagens públicas "attempting to block as much metagame data as possible", ignora sussurros por padrão, permite webhook separado só para rolagens e enfileira por causa do rate limit (cards editados várias vezes por segundo).
- **Avrae inline:** modo "reaction-based" (o bot reage com 🎲 e só responde se o autor tocar) para não poluir o canal.
- **Rate limit:** guias de terceiros citam ~5 req/2 s por webhook e ~30/min por canal; a doc oficial lida não mostra o número. Ler os cabeçalhos `X-RateLimit-*` e enfileirar é o padrão.

**Padrão comum:** webhook por mesa configurado pelo mestre, só rolagens públicas, resumo em uma linha (quem, o quê, total, dados), sem ida e volta.

## Padrões recomendados para o rpg-world (do mais simples ao mais caro)

1. **Tocar no valor rola.** O "+7" da salvaguarda/perícia vira botão; o toque simples rola normal. Nada de diálogo antes.
2. **Resultado com conta visível, um nível abaixo.** Total grande; logo abaixo, a soma rotulada pelos textos do app: `12 (d20) + 3 Destreza + 4 proficiência = 19` (com especialização e bônus como parcelas próprias). Expandir/recolher com toque, nunca só tooltip de hover. Os rótulos vêm do mesmo cálculo que mostra o "+7" na ficha, para a conta sempre fechar.
3. **Vantagem depois de rolar.** No resultado de d20, botões "Vantagem" / "Desvantagem" rolam o segundo d20 e mostram os dois, com o descartado riscado. Funciona no toque e casa com o fluxo de mesa. (Opcional depois: gesto de toque longo para escolher antes.)
4. **Anúncio acessível e movimento reduzido.** Resultado numa região `aria-live="polite"` como frase curta; animação de dado curta ou nenhuma, desligada com `prefers-reduced-motion`.
5. **Log pessoal local da sessão.** Lista das últimas rolagens da pessoa (o que, quando, total, conta), primeiro só no navegador; serve sem mesa.
6. **Log da mesa em tempo real com três visibilidades.** Todos / só o mestre / só eu; padrão persistente por pessoa e exceção por rolagem; mestre oculto por padrão; "alguém rolou" sem o número quando oculto é opcional.
7. **Sessão como corte.** O log da mesa separado por sessão, com "limpar" e "exportar" pelo mestre (lacuna do D&D Beyond).
8. **Discord por webhook da mesa.** O mestre cola a URL; só rolagens públicas; uma linha por rolagem; fila com respeito ao rate limit; nada de bot com comandos.

## Sources

Oficiais (lidas em 2026-12-05, salvo indicação):

- Foundry VTT, Dice: https://foundryvtt.com/article/dice/ (lida)
- Foundry VTT, Chat: https://foundryvtt.com/article/chat/ (lida)
- D&D Beyond, changelog 937 (Game Log, beta): https://www.dndbeyond.com/changelog/937-share-your-dice-rolls-digital-dice-open-beta (lida)
- D&D Beyond, changelog 1013 (Keep your rolls secret): https://www.dndbeyond.com/old-changelog/1013-keep-your-rolls-secret (lida)
- D&D Beyond, suporte "Game Log": https://dndbeyond-support.wizards.com/hc/en-us/articles/46385444116372-Game-Log (403; só trecho do buscador)
- D&D Beyond, changelog 809 (Avrae): https://www.dndbeyond.com/changelog/809-avrae-discord-bot-integration-is-live (só trecho)
- Avrae, Getting Started: https://avrae.readthedocs.io/en/latest/cheatsheets/get_started.html (lida)
- Avrae, Inline Rolling: https://avrae.readthedocs.io/en/latest/cheatsheets/inline_rolling.html (lida)
- Avrae, D&D Beyond Content Integration: https://avrae.readthedocs.io/en/latest/ddb.html (lida)
- Owlbear Rodeo, "2.0 Dice Deep Dive": https://blog.owlbear.rodeo/owlbear-rodeo-2-0-dice-deep-dive/ (lida)
- Shard Tabletop, "Dice, dice baby": https://shardtabletop.com/blog/dice-dice-baby (lida)
- Roll20, ajuda D&D 5E by Roll20: https://help.roll20.net/hc/articles/360037773573 (403; só trecho)
- Roll20, Mobile D&D 5E: https://help.roll20.net/hc/articles/4411213556119 (403; só trecho)
- Fight Club 5th Edition, App Store: https://apps.apple.com/us/app/-/id901057473 (só trecho)
- web.dev, Animation and motion: https://web.dev/learn/accessibility/motion (só trecho)

Comunidade e terceiros (lidas em 2026-12-05):

- Fórum D&D Beyond, "New dice roller" (p. 2, fev–mar, ano não visível na extração): https://www.dndbeyond.com/forums/d-d-beyond-general/d-d-beyond-feedback/236696-new-dice-roller?page=2
- Fórum D&D Beyond, "How do I clear the game log": https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/219504-how-do-i-clear-the-game-log (só trecho)
- Fórum D&D Beyond, "Rolls not showing on Discord": https://www.dndbeyond.com/forums/d-d-beyond-general/bugs-support/161704-rolls-not-showing-on-discord (só trecho)
- Foundry, Sephral's Roll Breakdown: https://foundryvtt.com/packages/sephrals-roll-breakdown (lida)
- Foundry, módulos de rolagem (Faster Rolling, RSReforged, MARS 5e, Retroactive Advantage): https://foundryvtt.com/packages/faster-rolling-by-default-5e , https://foundryvtt.com/packages/rsreforged , https://foundryvtt.com/packages/mars-5e/ , https://foundryvtt.com/packages/retroactive-advantage-5e (trechos)
- Foundry to Discord: https://github.com/therealguy90/FoundryToDiscord (lida)
- Obsidian, 5e Character Sheet: https://community.obsidian.md/plugins/fifth-edition-character-sheet (lida)
- Rollwarden (Firefox): https://addons.mozilla.org/en-US/firefox/addon/rollwarden/ (só trecho)
- Fórum Roll20 sobre whisper/advantage por ficha: https://app.roll20.net/forum/permalink/10802427/ (só trecho)
- Fantasy Grounds, acessibilidade para cegos (2018): https://www.fantasygrounds.com/forums/archive/index.php/t-43271.html (só trecho)
- Hookdeck, guia de webhooks do Discord: https://hookdeck.com/webhooks/platforms/guide-to-discord-webhooks-features-and-best-practices.md (só trecho)

## Limitations

- Sem acesso a Reddit (nenhum resultado direto); reclamações vêm de fóruns oficiais e changelogs, que puxam para usuários engajados.
- Páginas de ajuda do D&D Beyond e do Roll20 deram 403; essas afirmações dependem de trechos de busca.
- Não testei nenhum produto; nada sobre o estado atual (dez/2026) do app móvel do D&D Beyond, do Game Master 5 nem do Fight Club além da listagem.
- Game Master 5th Edition e projetos abertos como DiceCloud não foram aprofundados.
- O formato literal da saída do Avrae veio de uso conhecido, não da doc lida.
- Datas dos posts de fórum nem sempre têm ano visível.

## Confidence per finding

| Finding                          | Confiança  | Por quê                                                                             |
| -------------------------------- | ---------- | ----------------------------------------------------------------------------------- |
| F1 gatilho no valor              | Alta       | Consistente em 6 ferramentas, várias fontes oficiais                                |
| F2 modelos de vantagem           | Alta       | Docs oficiais + reclamações diretas; o "depois de rolar" tem fonte oficial (Shard)  |
| F3 decomposição                  | Média-alta | Foundry oficial lido; D&D Beyond só por trecho e fórum                              |
| F4 visibilidade                  | Alta       | Foundry e D&D Beyond oficiais lidos                                                 |
| F5 persistência                  | Média      | Foundry oficial; D&D Beyond só por fórum, retenção não documentada                  |
| F6 tempo real                    | Média      | Fontes oficiais, mas sem detalhe técnico                                            |
| F7 animação e movimento reduzido | Média      | Enquete e comentários de um fórum; sem doc oficial de reduced motion em ferramentas |
| F8 leitor de tela                | Baixa      | Relatos esparsos e antigos                                                          |
| F9 Discord                       | Média-alta | Avrae e módulo lidos; rate limit sem doc oficial lida                               |

## Unresolved questions

- Qual o limite oficial atual de webhook do Discord (por webhook e por canal)? Conferir na doc da Discord antes de desenhar a fila.
- Rolagem oculta do mestre deve aparecer como "alguém rolou" para os jogadores (Owlbear) ou sumir (Geano's Secret Rolls)? Decisão da dona.
- O log da mesa guarda rolagens para sempre, por sessão ou com prazo? Afeta banco no plano Free do Supabase.
- Vantagem só depois de rolar basta, ou o toque longo para escolher antes também é necessário? Testar com a mesa real.
- Rolagem de quem não está numa mesa vai para algum log persistente ou só para o local?
- Na decomposição, como rotular bônus que a ficha guarda como número livre (sem origem)? Mostrar "outros" ou o nome do campo.
