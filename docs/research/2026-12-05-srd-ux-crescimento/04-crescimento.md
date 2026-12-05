Stream: Crescimento — atrair pessoas e contribuidores · Date: 2026-12-05 · Model: claude-opus-5-5 (inherited)

# Crescimento: atrair jogadores, mestres e contribuidores

Pergunta: quais são os jeitos mais simples e sustentáveis, para uma mantenedora sozinha, de trazer mais gente para o RPG World (quem joga e quem mestra) e mais contribuidores? O foco é o que custa pouco tempo.

Método: leitura do repositório (README, sitemap, robots, `llms.txt`, metadados públicos, spec da demo, templates do GitHub, `messages/`), `gh` só leitura para estrelas, rótulos e issues, e buscas genéricas na web. Nenhum dado privado nem código foi enviado para fora.

## Findings

### F1. O nicho PT-BR está aberto porque a Wizards saiu do português

- Em fevereiro de 2024 a Wizards anunciou o fim da localização de D&D (e Magic) para português do Brasil; os últimos livros traduzidos foram Fizban, Radiant Citadel e Dragonlance. Os idiomas mantidos são inglês, francês, alemão, italiano, espanhol e japonês.
- Não achei sinal de D&D Beyond em português; há pedidos antigos no fórum deles.
- Uma busca por "ficha D&D 5e online grátis português 2024" devolveu PDFs no itch.io (só em inglês para 2024), Let's Role, Scribd e um gerador de IA. Nenhuma ficha web gratuita em PT-BR para 2024 aparece no topo.
- Leitura: "ficha de D&D 5e 2024 em português" e "grimório em português" são buscas com pouca concorrência. É exatamente o que o RPG World já faz.
- Evidência: comicbook.com e TecMundo (2024); dnd.wizards.com/pt-BR; busca web de 05/12/2026.

### F2. As ferramentas indie que cresceram tiraram atrito, não fizeram marketing

- **Owlbear Rodeo:** nasceu em 2020 para manter uma mesa de amigos durante a pandemia, com a meta declarada de ser "o mais simples possível" (sem port forwarding, sem instalar). Cresceu por boca a boca depois de compartilhado. Mais tarde lançou planos pagos, mas tudo o que é preciso para jogar fica em todos os planos.
- **Kanka:** projeto de fim de semana de um dev (2017) para organizar o próprio mundo. O fundador relatou um salto de usuários "no app e no Discord numa só semana" em 2018. O Discord virou o centro, e a comunidade vota no roadmap. Hoje fala em 300 mil a 400 mil usuários (os números variam por página). Observação: é "source available", não open source OSI.
- **Improved Initiative:** rastreador de combate gratuito, MIT, de um dev só. Cresceu por recomendação em fóruns ("uma joia"), virou base de forks (NimbleRPG) e se sustenta com Patreon.
- **DiceCloud:** ficha aberta, mantida com Patreon. Na v2 criou "vagas de convite": quem paga libera recursos para amigos, o que faz cada assinante trazer a mesa junto.
- Padrão: (1) o produto resolve o problema de uma mesa real; (2) não precisa de conta para ver ou testar; (3) cada uso traz outra pessoa da mesa; (4) há um lugar (Discord) onde o feedback vira roadmap visível.
- Evidência: blog.owlbear.rodeo, blog.kanka.io (2018 e 2026), kanka.io/about, github.com/cynicaloptimist/improved-initiative, patreon.com/dicecloud. Não achei relatos de "lançamento no Reddit" desses projetos, então a parte de boca a boca vem de comentários, não de dados.

### F3. A mesa é a unidade de crescimento, não a pessoa

- Ficha é algo que cada jogador usa, mas quem decide a ferramenta costuma ser quem mestra. Um mestre que adota traz de 3 a 6 jogadores. O Kanka e o DiceCloud (vagas de convite) apostam nisso; o Owlbear é feito por mesa.
- O RPG World já tem o convite de mesa por link com prévia (`ogDescription`: "Você foi convidado para a mesa {name}"). É o principal laço de crescimento que existe hoje.
- Falta o laço do jogador sozinho: não há link público de ficha nem imagem da ficha para mandar no grupo do WhatsApp ou no Discord. Cada ficha compartilhada é uma vitrine com o nome do app.
- Evidência: repositório (`messages/pt.json`, rotas de `(app)` sem rota pública de ficha); padrão inferido de F2. Confiança média.

### F4. Reddit funciona por valor, não por divulgação, e as regras variam

- r/DungeonsAndDragons proíbe autopromoção (cópia das regras de 2023). A "regra dos 10%" deixou de ser regra do Reddit em 2017 e hoje é de cada subreddit. r/DnD, r/DMAcademy, r/dndnext e r/rpg têm dias ou threads próprios para ferramentas; é preciso ler a barra lateral de cada um antes de postar.
- O que costuma funcionar nesses espaços: um post "fiz isto para a minha mesa, é grátis e aberto, o que falta?", com GIF, sem pedir voto. O ângulo "D&D em português depois que a Wizards saiu" e o Grimório (efeitos visuais) são bons ganchos.
- Custo: um post bem feito leva 1 a 2 h e um dia de respostas. Postar com frequência sem conta ativa no subreddit costuma acabar em remoção.
- Evidência: espelhos das regras de r/DungeonsAndDragons (2023), guia redship.io (2026). Não confirmei as regras atuais de cada subreddit (não acessei o Reddit direto).

### F5. A comunidade brasileira mora no Discord, em servidores grandes

- Servidores de RPG de mesa em português com números públicos: PlayRay (cerca de 131 mil membros), Império RPG (cerca de 25 mil), Royal RPG (cerca de 7 mil), Mansão dos Mil Dados (cerca de 3,7 mil), D&D Brasil RPG (sem número). São retratos sem data confirmada.
- Esses servidores costumam ter canais de "divulgação" ou "ferramentas". Um post lá, em português, alcança mestres que jogam online, exatamente o público da mesa e do combate.
- Também conta: grupos de Facebook de D&D em português e comunidades de editoras brasileiras (Jambô/Tormenta). Não pesquisei a fundo; Tormenta é outro sistema, então só serve se o app algum dia aceitar outros sistemas.
- Evidência: páginas de descoberta do Discord e discord.me (consulta de 05/12/2026).

### F6. Jurídico: o caminho certo é o SRD (CC-BY), não a Fan Content Policy

- O SRD 5.1 e o 5.2.1 são CC-BY-4.0, irrevogáveis. A condição é a atribuição, que o projeto já faz (`NOTICE.md`, página de termos com as frases oficiais).
- CC-BY é licença de direito autoral, não de marca. "Dungeons & Dragons" e "D&D" continuam marcas da Wizards. Usar o nome para dizer o que o app faz ("ficha para D&D 5e") é uso nominativo, comum e de risco baixo, desde que: o nome do produto e o logo não contenham "D&D"; não haja logo, arte ou fonte da Wizards; e o aviso de não afiliação apareça. O projeto já cumpre os três (título "RPG World: fichas de D&D 5e grátis", aviso em `llms.txt` e nos termos).
- A Fan Content Policy da Wizards serve para conteúdo de fã gratuito, mas proíbe logos e marcas, mecânicas fora de licença aberta e cópia literal das regras, e não fala de apps. O Fan Site Kit antigo dizia que não cobre apps. Relatos de fórum citam app de ficha removido da App Store depois de notificação da Wizards (provavelmente por usar conteúdo fora do SRD). Conclusão: não se apoiar na Fan Content Policy; ficar só no SRD e no uso nominativo.
- Cuidados de marketing: não usar o logo de D&D nem a arte dos livros em post, vídeo ou imagem de compartilhamento; não usar conteúdo fora do SRD (subclasses, raças e magias dos livros pagos) nem em print de divulgação; "compatível com a 5ª edição" é a forma mais segura em anúncio. Doação (Patreon, `FUNDING.yml`) é permitida pela CC-BY.
- Evidência: company.wizards.com/en/legal/fancontentpolicy (lida em 05/12/2026), dndbeyond.com/srd, dndbeyond.com/creator-faq, enworld.org (fórum). Não é parecer jurídico.

### F7. Contribuidores: tradução é a porta de entrada mais barata

- O Weblate Libre é grátis para projeto público com licença livre (GPLv3 serve). O projeto já está lá, com selo no README e link no `config.yml` das issues.
- O que atrai tradutor: o projeto aparecer na lista pública do Hosted Weblate, um glossário (já é a issue #106, marcada `good first issue`), e uma mensagem de agradecimento visível (nome nos créditos ou nas notas de versão).
- Código: o repositório tem 7 estrelas, 0 forks e 5 contribuidores (contando bots). Só 1 issue aberta com `good first issue` e nenhuma com `help wanted`. Os tópicos (`dnd`, `rpg`, `rpg-tool`, `dnd-tools`, `dnd-characters`) não incluem `5e`, `srd`, `character-sheet`, `ttrpg`, `nextjs`, `hacktoberfest`.
- O setup local exige Docker e Supabase. Para um contribuidor casual de conteúdo (corrigir um JSON do SRD) ou de i18n, isso é barreira; o caminho sem Docker não está escrito.
- Listas: `awesome-dnd` (flamableconcrete) e `awesome-tabletop-rpg` (hack-and-slash) têm seção de ferramentas de ficha; `awesome-5e-srd` (5e-bits) é sobre ferramentas que usam o SRD. Um PR em cada leva 20 min.
- Evidência: `gh api` em 05/12/2026; weblate.org/hosting e notícia Libre; github.com/flamableconcrete/awesome-dnd; awesome.ecosyste.ms.

### F8. Atrito de entrada: a demo existe, mas está escondida dos buscadores

- `/demo` abre sem conta, só leitura, com 13 personagens (The Pioneers). Mas tem `noindex` e está fora do sitemap ("até as revisões terminarem", decisão de Claude na spec). Isso foi pensado como temporário.
- Não há modo convidado para criar a própria ficha sem conta. Owlbear e Improved Initiative deixam usar antes de cadastrar. Para uma ficha que precisa salvar, o meio-termo comum é "crie e só peça conta para salvar" (rascunho no navegador). É caro aqui: mexe em auth, RLS e no contrato de "dados da pessoa intocados". Fica como pergunta, não como ação curta.
- Evidência: `app/[locale]/(demo)/demo/layout.tsx` (`robots: { index: false }`), spec da demo.

## O que o projeto já tem (medido no repositório, 05/12/2026)

| Item                                                   | Estado                                                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Landing `/`, `/features`, termos, privacidade, suporte | Estáticas, em 5 locales (`en`, `pt`, `es`, `sv`, `tr`)                                                          |
| SEO                                                    | `sitemap.ts` com hreflang por página; `robots.ts`; JSON-LD na home; título "RPG World: fichas de D&D 5e grátis" |
| Prévia de link                                         | `public/og-image.jpg` (1200×630) com alt traduzido; prévia própria no convite de mesa                           |
| `llms.txt`                                             | Sim, bilíngue, com aviso de não afiliação                                                                       |
| Demo sem conta                                         | `/demo`, só leitura, mas `noindex` e fora do sitemap                                                            |
| Atribuição SRD                                         | `NOTICE.md` gerado, termos com as frases oficiais, aviso de marca                                               |
| Comunidade                                             | Discord (selo no README, canal oficial no `config.yml`), Discussions (Announcements e Ideas), `FUNDING.yml`     |
| Contribuição                                           | CONTRIBUTING, templates de bug e feature, Weblate com selo, Project público                                     |
| GitHub                                                 | 7 estrelas, 0 forks, 5 contribuidores, 28 issues abertas, 1 `good first issue`, 0 `help wanted`                 |
| Compartilhar                                           | Convite de mesa por link; nada para compartilhar uma ficha ou uma rolagem                                       |

## Ações recomendadas (em ordem)

| #   | Ação                                                                                                                                                                                                                                                                                                                                                                         | Esforço                                   | Efeito esperado                                                                | Risco                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 1   | **Indexar a demo:** tirar o `noindex` de `/demo`, pôr no sitemap e dar título e descrição próprios ("Veja uma mesa de D&D 5e em português, sem conta"). Conferir antes o motivo da espera na spec.                                                                                                                                                                           | 1 a 2 h                                   | Médio: a página mais convincente passa a aparecer em busca e em prévia de link | Baixo; conteúdo é só leitura e já é público                                                           |
| 2   | **Uma página pública por tema de busca em PT-BR:** "Ficha de D&D 5e 2024 em português" e "Grimório: magias do SRD em português", estáticas, com print, CTA para demo e cadastro. Reaproveita os textos de `/features`.                                                                                                                                                       | 4 a 8 h                                   | Alto no prazo de meses: pouca concorrência (F1)                                | Baixo; atenção para não usar conteúdo fora do SRD nos prints                                          |
| 3   | **Um post por canal, uma vez, com GIF do Grimório:** 2 ou 3 servidores BR de Discord (canal de divulgação), 1 grupo grande de D&D em português no Facebook, 1 post em r/DnD ou r/dndnext no dia ou thread de ferramentas. Ângulo PT-BR: "a Wizards parou de traduzir; fiz uma ficha grátis e aberta em português". Ângulo EN: "open-source 5e sheet with 2014 and 2024 SRD". | 4 a 6 h no total, mais 1 dia de respostas | Médio a alto num pico; traz feedback e alguns mestres                          | Médio: remoção por regra do subreddit; ler a barra lateral antes                                      |
| 4   | **Higiene de GitHub para contribuidores:** tópicos `5e`, `srd`, `character-sheet`, `ttrpg`, `nextjs`, `open-source`; 5 a 8 issues `good first issue` pequenas (texto, conteúdo JSON, teste); uma seção "contribuir sem Docker" (tradução no Weblate, correção de conteúdo); PRs nas listas `awesome-dnd`, `awesome-tabletop-rpg` e `awesome-5e-srd`.                         | 3 a 5 h                                   | Médio para estrelas e descoberta; baixo a médio para contribuidores reais      | Baixo; issues `good first issue` precisam de resposta rápida, senão frustram                          |
| 5   | **Imagem da ficha para compartilhar:** botão "compartilhar" que gera uma imagem (OG dinâmico via `next/og`) com nome, classe, nível, avatar e o logo do RPG World, e opcionalmente um link público só leitura (opt-in).                                                                                                                                                      | 12 a 24 h (a imagem sozinha, 6 a 10 h)    | Alto no longo prazo: cada ficha mostrada no grupo é uma vitrine (F3)           | Médio: privacidade (link público precisa ser opt-in e revogável); entra na fila de "ficha por último" |
| 6   | **Listagens de diretório:** AlternativeTo (como alternativa a D&D Beyond e DiceCloud), itch.io (página de "ferramenta" gratuita apontando para o site), Product Hunt só se houver um lançamento grande.                                                                                                                                                                      | 2 a 3 h                                   | Baixo a médio, constante (SEO e backlinks)                                     | Baixo                                                                                                 |
| 7   | **Recrutar tradutores:** pedido fixo no Discord e nas notas de versão, glossário (#106), créditos de tradução visíveis no app ou no README. Ver se o projeto está na lista pública do Hosted Weblate.                                                                                                                                                                        | 2 a 3 h                                   | Médio para `es` e `sv`, que ainda dependem de voluntários                      | Baixo                                                                                                 |
| 8   | **Rolagens para o Discord (webhook da mesa):** o mestre cola um webhook e as rolagens e o turno do combate vão para o canal.                                                                                                                                                                                                                                                 | 10 a 16 h                                 | Médio: aparece para a mesa toda no lugar onde ela já está                      | Médio: guardar URL de webhook é segredo; spam; manutenção                                             |

O que deixar de fora por ora: TikTok e YouTube próprios (custo alto e contínuo para uma pessoa só; melhor mandar o link para 2 ou 3 criadores BR pequenos que façam vídeos de "ferramentas para mestre"), anúncio pago e modo convidado completo.

## Sources

- comicbook.com, "Dungeons & Dragons discontinues Portuguese translations" — https://comicbook.com/gaming/news/dungeons-dragons-discontinues-portuguese-translations (2024; acesso 2026-12-05)
- TecMundo, Magic e D&D sem conteúdo PT-BR — https://www.tecmundo.com.br/voxel/280254-magic-dungeons-dragons-deixarao-receber-conteudo-pt-br.htm (2024; acesso 2026-12-05)
- Wizards, D&D no Brasil — https://dnd.wizards.com/pt-BR/news/expanding-dnd-ptbr (2022; acesso 2026-12-05)
- Wizards Fan Content Policy — https://company.wizards.com/en/legal/fancontentpolicy (lida em 2026-12-05)
- Wizards Fan Site Kit — https://dnd.wizards.com/resources/fan-site-kit (data desconhecida; acesso 2026-12-05)
- SRD 5.2.1 — https://dndbeyond.com/srd ; Creator FAQ — https://www.dndbeyond.com/creator-faq (acesso 2026-12-05)
- EN World, app de ficha removido — https://www.enworld.org/threads/third-party-character-creation-ios-app-removed.662856/page-15 (fórum; acesso 2026-12-05)
- Owlbear Rodeo: https://blog.owlbear.rodeo/owlbear-rodeo-legacy-edition/ e https://blog.owlbear.rodeo/state-of-the-rodeo-lets-talk-about-subscriptions (acesso 2026-12-05)
- Kanka: https://blog.kanka.io/2018/11/08/a-year-in-review , https://kanka.io/about , https://blog.kanka.io/2026/01/26/quarterly-objectives-q1-2026 (acesso 2026-12-05)
- Improved Initiative: https://www.patreon.com/cw/improvedinitiative (acesso 2026-12-05)
- DiceCloud: https://www.patreon.com/dicecloud/posts/dicecloud-2-beta-36851068 (2020; acesso 2026-12-05)
- Regras de r/DungeonsAndDragons (espelho, 2023) — https://redlib.cypherpunktools.com/r/dungeonsanddragons ; guia de autopromoção — https://redship.io/glossary/reddit-self-promotion-rules (2026)
- Servidores BR: https://discord.com/servers/922504003978395648 , https://discord.com/servers/imperio-rpg-1012065638556119050 , https://discord.com/servers/mansao-dos-mil-dados-670407327136088064 , https://discord.com/servers/dandd-brasil-rpg-1029702313490776097 (acesso 2026-12-05)
- Weblate Libre: https://weblate.org/hosting/ , https://weblate.org/news/archive/weblate-even-more-open-now/ (acesso 2026-12-05)
- Listas: https://github.com/flamableconcrete/awesome-dnd , https://awesome.ecosyste.ms/projects/github.com%2F5e-bits%2Fawesome-5e-srd , https://gh.nn.ci/hack-and-slash/awesome-tabletop-rpg (acesso 2026-12-05)
- Busca "ficha D&D 5e online grátis português 2024" (resultados: itch.io, lets-role.com, scribd.com), 2026-12-05

## Limitations

- Buscas pela ferramenta de pesquisa (EUA), sem acesso direto ao Reddit, ao Google Brasil ou ao Search Console do projeto. Volume de busca das palavras-chave não foi medido.
- Não há dados de uso do app (analytics, cadastros, origem do tráfego) neste estudo; as estimativas de efeito são qualitativas.
- As histórias de crescimento de Owlbear, Kanka, Improved Initiative e DiceCloud vêm dos próprios projetos ou de comentários; não achei relatos com números de canal. Shard, 5e.tools, Tabletop Audio, RPG Next e ferramentas de Tormenta não foram pesquisados a fundo.
- Números dos servidores de Discord são retratos sem data confirmada.
- A parte jurídica é leitura de política pública, não parecer de advogado.

## Confidence per finding

| Finding               | Confiança                                                   | Por quê                                                                         |
| --------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| F1 nicho PT-BR        | Alta (saída da Wizards) / Média (pouca concorrência)        | Notícias de 2024 concordam; concorrência vista numa busca só, fora do Google BR |
| F2 padrões das indies | Média                                                       | Fontes dos próprios projetos; sem dados de canal                                |
| F3 mesa como unidade  | Média                                                       | Inferência do padrão e do produto; não medido aqui                              |
| F4 Reddit             | Média                                                       | Regras vistas em espelho de 2023                                                |
| F5 Discord BR         | Média                                                       | Números de listagem sem data                                                    |
| F6 jurídico           | Alta (SRD CC-BY, aviso) / Média (limites do uso nominativo) | Política lida na fonte; marca depende de caso                                   |
| F7 contribuidores     | Alta                                                        | Medido com `gh` e no repositório                                                |
| F8 demo e atrito      | Alta                                                        | Lido no código                                                                  |

## Unresolved questions

1. A espera para indexar a demo ("até as revisões terminarem") ainda vale, ou a Rebeca libera? (decisão dela)
2. Link público de ficha: ela quer? Se sim, opt-in por ficha e revogável? Entra depois das mudanças de ficha ("ficha por último")?
3. Quem é o público principal a buscar primeiro: jogador PT-BR sozinho ou mestre de mesa online? Muda o canal (grupos de jogador vs. servidores de mesa).
4. O título com "D&D" no SEO é aceitável para ela, ou prefere "5ª edição" em tudo que é anúncio?
5. Há analytics (mesmo simples, sem cookie) para saber de onde vêm os cadastros? Sem isso não dá para comparar canais.
6. Vale um caminho de contribuição sem Docker (só conteúdo e i18n), ou o custo de manter não compensa?
7. Modo convidado (criar ficha sem conta e salvar depois) entra algum dia, dado o contrato de dados da pessoa intocados?
