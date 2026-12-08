# Índice do projeto

Mapa do que o projeto já sabe e de onde está cada coisa. Leia antes de planejar ou mexer em código. Ele **aponta** para os docs, não os substitui: quando o índice e um doc discordarem, vale o doc mais recente, e o índice é corrigido no mesmo PR.

O teste `docs-index.unit.test.ts` falha se um link daqui apontar para um arquivo que não existe, ou se um plano ou spec novo não for listado aqui.

## Idioma de trabalho

Escrito no [roadmap](plans/2026-10-20-roadmap.md#processo-por-feature): PR com descrição em português e depois em inglês e `Closes #N`; a Rebeca aprova e o merge (squash) entra sozinho com o CI verde. Conventional Commits está no [CONTRIBUTING](../CONTRIBUTING.md).

Prática observada, ainda não escrita em lugar nenhum:

- **Código, nomes e comentários:** inglês.
- **Docs, planos e specs:** português.
- **Assunto do commit:** português e inglês (`feat(x): ... / ...`), com o número da issue quando houver.
- **Textos do app:** nunca fixos no código; `messages/{en,pt,es,sv}.json` (es e sv vêm do Weblate, não edite à mão).

## Processo

- **O que fazer agora:** o [Project Roadmap](https://github.com/users/rebecamorais/projects/1) (Status e Priority). Os planos daqui não guardam prioridade.
- **Passo a passo de uma feature:** [roadmap.md](plans/2026-10-20-roadmap.md#processo-por-feature) (brainstorm → plano → branch → TDD → conferir no app → `/code-review` → PR).
- **O que o agente decide sozinho e o que é da Rebeca:** [roadmap.md](plans/2026-10-20-roadmap.md#o-que-o-agente-decide-sozinho-dona-0812) (plano aprovado autoriza todas as tarefas).
- **Ambiente, comandos e testes:** [CONTRIBUTING.md](../CONTRIBUTING.md) e [ambiente-local.md](ambiente-local.md) (logins e mesa pronta).
- **Regras sempre ativas para agentes:** [MAP_AND_STRUCTURE.md](../.agents/rules/MAP_AND_STRUCTURE.md) (pastas e camadas), [RULES_REFERENCE.md](../.agents/rules/RULES_REFERENCE.md) (arquitetura, auth, i18n, testes; migrations só adicionam, remover vai em PR próprio: [§9](../.agents/rules/RULES_REFERENCE.md#compatibilidade-com-o-deploy-expandcontract)) e [STYLES.md](../.agents/rules/STYLES.md) (estilo).
- **Suporte:** [modo manutenção](suporte/manutencao.md) (a rota de saúde `/api/health` para o monitor de queda e os alertas de erro de produção no Discord), [mesa sem mestre](suporte/mesa-sem-mestre.md), [backup e restauração](suporte/backup-e-restauracao.md).

## Como o app deve parecer

O CONTRIBUTING (§4) tem o resumo; as regras completas estão nos docs da revisão de telas:

- [componentes-e-design-system.md](revisao-telas/componentes-e-design-system.md): cores, tipografia por papel (`text-label`, `text-caption`, `text-title`…), alinhamento.
- [acoes-destrutivas.md](revisao-telas/acoes-destrutivas.md): vermelho e confirmação.
- Tokens em `app/globals.css` (o escuro é o `:root`, o claro é `[data-theme='light']`). `src/frontend/styles/design-tokens.unit.test.ts` barra cor crua e cor arbitrária nos componentes. Tema claro: [spec](superpowers/specs/2026-11-10-tema-claro-e-contraste-design.md).
- Grimório (efeitos visuais das magias): [README](grimoire-enchantments/README.md), laboratório em `/dev/grimoire`.

## Regras do jogo

- **Dados:** `content/dnd5e/srd-5.1/` (2014) e `content/dnd5e/srd-5.2/` (2024), importados por `scripts/content/`. Cada fonte tem um manifesto `source.json`, e os fornecedores (créditos e licenças) ficam em `content/dnd5e/providers.json`. Só `en` e `pt` são servidos. O índice dos JSON servidos é gerado em `src/backend/shared/content/content-index.generated.ts` por `npm run content:index`, e o `NOTICE.md` é gerado de `NOTICE.template.md` e dos manifestos por `npm run content:notice`. Depois de qualquer `npm run content:*`, rode os dois; depois de importar magias ou itens, rode também `npm run content:saved-keys` (veja a linha abaixo). Plano: [r2](plans/2026-11-28-r2-conteudo-com-manifesto.md).
- **Chaves salvas nas fichas:** a ficha guarda magias e itens pela chave (`dnd5e:<fonte>:spell:<id>`, `dnd5e:<fonte>:item:<id>`), em colunas TEXT sem FK. `content/dnd5e/saved-content-keys.json` lista todas as chaves já servidas, nas duas edições; o `content.unit.test.ts` falha se uma delas sumir (renomear ou remover pede plano próprio) e se uma chave nova ficar fora da lista: depois de importar magias ou itens, rode `npm run content:saved-keys`, que só acrescenta. Uma ficha com chave desconhecida gera um aviso no log do servidor, só com as chaves. Os recursos de classe têm a lista `SAVED_KEYS` no mesmo teste (#213). Issue: #307.
- **Cálculos:** `shared/systems/dnd5e/`.
- **Sistemas:** `shared/systems/registry.ts` é o registro (`SystemId = 'dnd5e'`; o banco guarda `dnd_5e`). O endereço de uma ficha sai só de `sheetHref` (`shared/systems/sheet-href.ts`). A catraca `system-boundary.unit.test.ts` limita quem importa `@shared/systems/dnd5e`; a lista (`system-boundary.allowlist.json`) só encolhe. Plano: [r1](plans/2026-11-26-r1-fronteira-do-sistema.md).
- **Raças e espécies:** `species.json` nas duas fontes (`npm run content:species`). Os ids são os de `CharacterRace`, que a ficha guarda; um teste falha se os dois se separarem. A lista da ficha continua a de `CharacterRace`; o que a espécie muda na ficha ainda não tem issue. Plano: [especies-em-arquivo](plans/2026-11-29-especies-em-arquivo.md).
- **Antecedentes e talentos:** `backgrounds.json` e `feats.json` nas duas fontes (`npm run content:feats`, depois `content:backgrounds`). Os ids dos antecedentes são os de `CharacterBackground`. A ficha ainda não os usa. Plano: [antecedentes-e-talentos-em-arquivo](plans/2026-11-30-antecedentes-e-talentos-em-arquivo.md).
- **Invocações, Metamagia, Estilos de Luta e Dádivas de Pacto:** `optional-features.json` nas duas fontes (`npm run content:optional-features`). As categorias são os códigos que o `classes.json` usa em `choices` (`EI`, `MM`, `PB`, `FS:F`…); em 2024 os estilos de luta são talentos e os pactos são invocações. A ficha ainda não os usa. Plano: [caracteristicas-opcionais-em-arquivo](plans/2026-12-01-caracteristicas-opcionais-em-arquivo.md).
- **Idiomas:** `languages.json` nas duas fontes (`npm run content:languages`): padrão, exóticos e secretos no 5.1, padrão e raros no 5.2 (com a Língua de Sinais Comum). Os ids do 5.1 são os que a ficha salva; um teste falha se `languages.ts` e o arquivo se separarem. A ficha ainda usa `languages.ts`. Plano: [idiomas-em-arquivo](plans/2026-12-03-idiomas-em-arquivo.md).
- **Itens:** `items.json` nas duas fontes (`npm run content:items`): os itens comuns do livro do jogador e do livro do mestre (venenos, e os navios e a Barda de 2014) e todos os itens mágicos do SRD, com cargas e sintonização; as variantes genéricas (Arma +1, Língua Flamejante) são um item só, com `appliesTo` dizendo que itens base aceitam, e os grupos que o SRD escreve numa entrada só (Pedra Ioun, Estatueta de Poder Maravilhoso) são um item por tipo ([itens-magicos-em-arquivo](plans/2026-12-04-itens-magicos-em-arquivo.md)). Onde o SRD dá outro nome, vale o do SRD (Spider's Sting, Crawler Mucus, Potion of Healing (greater)); os nomes por nível do pergaminho e os das poções fortes de 2014 são os do 5etools, porque o SRD só tem a linha da tabela. Onde o texto do 5etools não é o do SRD o importador troca (`SRD_FIXES`, em `scripts/content/5etools-items.ts`), e "DM" vira "GM" em todo texto, como nos dois PDFs. O schema tem `rarity`, `attunement`, `poisonType` e `appliesTo`, que a ficha ainda não usa. Plano: [venenos-e-pocoes-em-arquivo](plans/2026-12-04-venenos-e-pocoes-em-arquivo.md).
- **Maestria de armas (só 2024):** `weapon-masteries.json` no SRD 5.2 com as 8 propriedades, e `mastery` nas armas do `items.json` do 5.2; os dois saem de `npm run content:items`. Quantos tipos de arma cada classe domina está em `tables` do `classes.json` (`id: 'weapon-mastery'`, `kind: 'count'`), escrito por `npm run content:classes`. A ficha ainda não os usa. Plano: [maestria-de-armas-em-arquivo](plans/2026-12-03-maestria-de-armas-em-arquivo.md).
- **Glossário de regras, ações, estados e sentidos:** `rules.json` (só no 5.2, o Glossário do SRD 5.2.1), `actions.json`, `statuses.json` (Sangrando, Concentração, Surpreso; fora de `conditions.json`) e `senses.json` (Percepção às Cegas, Visão no Escuro, Sentido Sísmico, Visão Verdadeira; no 5.1, três da p. 86 e o Sentido Sísmico da p. 257) nas duas fontes (`npm run content:rules`). Um arquivo por tag do 5etools (`{@variantrule}`, `{@action}`, `{@status}`, `{@sense}`), com o id pelo nome da tag; as tags ainda não são clicáveis. Onde o texto do 5etools não é o do SRD (frases do PHB e da errata, remissões aos livros pagos), o importador troca pela redação do PDF (`SRD_FIXES`, em `scripts/content/5etools-rules.ts`). Plano: [glossario-de-regras-em-arquivo](plans/2026-12-03-glossario-de-regras-em-arquivo.md).
- **Doenças, armadilhas e perigos:** `diseases.json` e `traps.json` nas duas fontes e `hazards.json` só no 5.2 (`npm run content:diseases`, `content:traps`). As doenças de 2024 têm o subtítulo (`type`); as armadilhas de 2014 guardam `kind` (mecânica ou mágica), as de 2024 a ameaça por patamar (`rating`), o gatilho e a linha de duração impressa; os perigos ambientais têm `environmental`. O 5.1 não tem perigos (Queda e Sufocamento são regras de "The Environment"). As funções de limpeza do texto do SRD estão em `scripts/content/5etools-common.ts`. A ficha e a mesa ainda não os usam. Plano: [armadilhas-perigos-doencas-em-arquivo](plans/2026-12-08-armadilhas-perigos-doencas-em-arquivo.md).
- **Criaturas:** `creatures.json` nas fontes (`npm run content:creatures`), as 322 do 5.1 (o Súcubo e o Íncubo são um bloco só, como no PDF) e as 336 do 5.2.1 (com as invocadas por magia, o Avatar da Morte e a Mosca Gigante). No 5.2 também a iniciativa, o XP e as ações lendárias no covil, as ações bônus e o equipamento pela chave do item. Números como dado (CA, PV, atributos, ND, resistências), as linhas impressas e os blocos de traço e ação como texto, com as tags do 5etools. Onde o 5etools segue a errata do Monster Manual vale o PDF (`SRD_FIXES`, `SRD_FIELD_FIXES` e `SRD_NAME_FIXES` em `scripts/content/5etools-creatures.ts`); as caixas de variante entram só se o SRD as imprime (`SRD_VARIANTS`, `VARIANT_OF`), e os blocos que o SRD não imprime ficam fora (`SRD_DROPPED_BLOCKS`). O parágrafo das ações lendárias é escrito pelo importador. A ficha e a mesa ainda não as usam. Plano: [criaturas-em-arquivo](plans/2026-12-08-criaturas-em-arquivo.md).
- **Efeito da Exaustão:** campo `exhaustion` na Exaustão do `conditions.json` das duas fontes (`npm run content:conditions`): em 2014 a tabela de seis níveis (`kind: 'table'`, o efeito de cada nível, que se soma aos anteriores), em 2024 a regra por nível (`kind: 'per-level'`: −2 no d20 e −5 pés por nível, morte no 6). O importador escreve o efeito pelo livro, porque o 5etools só tem o texto. A ficha e o combate ainda não o usam. Plano: [efeito-da-exaustao-em-arquivo](plans/2026-12-04-efeito-da-exaustao-em-arquivo.md).
- **Classe na ficha:** [class-sheet-map.md](class-sheet-map.md) (o que cada classe muda) e [class-sheet-coverage.md](class-sheet-coverage.md) (cobertura e fases).
- **Fontes oficiais e o que falta do SRD:** [srd-o-que-falta.md](plans/2026-11-26-srd-o-que-falta.md) (26/11). A versão atual de 2024 é o **SRD 5.2.1** (só PDF, em dndbeyond.com/srd); não existe SRD oficial em português nem em sueco. O 5etools fixado (`scripts/content/5etools-source.ts`) já segue o 5.2.1. As lacunas viraram as issues #277 a #289. Nomes dos livros pagos (Heward, Melf, Krynn, "Monster Manual"…) não entram no texto servido, nem na referência de uma tag: `srd-only-names.unit.test.ts` barra, com uma lista que só encolhe (três textos do 5.2 esperam a tradução em espanhol).
- **Quando o conteúdo do SRD está pronto (dona):** primeiro os dados em arquivo, a ficha depois; "pronto" é quando as entregas de dados da fase estão integradas, sem esperar as issues que também mudam a ficha. A regra está em [srd-o-que-falta.md](plans/2026-11-26-srd-o-que-falta.md#quando-o-conteúdo-do-srd-está-pronto-dona).
- **Como conferir uma regra:** ainda não há procedimento escrito. O que já foi usado: o PDF oficial do SRD 5.1 (para 2024, o do 5.2.1) e os JSON de `content/`. As tabelas de classe (espaços de magia, pacto, truques, Ataque Furtivo, Fúria…) foram conferidas no PDF e entraram nos dados na fase 2 (#237), por `scripts/content/class-tables.ts`.

### Edição 2014 × 2024

Fatos do código hoje (`Edition = '2014' | '2024'`, em `shared/systems/dnd5e/content/editions.ts`):

- `srd-5.1` é 2014 e `srd-5.2` é 2024.
- **Ficha sem edição cai em 2014:** `editionSource()` devolve `srd-5.1`.
- **Spellbook sem maioria cai em 2024:** `inferEdition()` em `src/frontend/lib/spell-edition.ts` usa 2024 quando o spellbook está vazio ou empatado.
- **Classe na ficha vale por parte e edição:** decisão 9 do [mapa de classes](class-sheet-map.md), revisada em 2026-11-15. Hoje salvaguardas, dado de vida, proficiências e escolha de perícias e ferramentas valem em 2014 e 2024 (2024 desde a #178); progressão de magia só em 2014; ficha sem edição não segue a classe. A tabela é `CLASS_AUTOMATION`, em `shared/systems/dnd5e/sheet-values.ts`.
- **Magias existem nas duas edições:** [magias-por-edicao.md](plans/2026-10-21-magias-por-edicao.md).
- **D&D 2024 como sistema próprio:** só ideia ([plano](plans/2026-10-15-dnd-2024-novo-sistema.md)).

**Não está nos docs:** por que a ficha sem edição cai em 2014 e o spellbook vazio cai em 2024. O código só comenta o segundo ("the current rules").

## Planos

Estado tirado do cabeçalho de cada plano e do histórico do git, em 2026-12-08.

**Em andamento ou com próximo passo:**

| Plano                                                                                                 | Estado                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [criacao-com-classe.md](plans/2026-11-15-criacao-com-classe.md)                                       | Fases 3.1 a 3.4 entregues (#239, #244, #243, #246); em 2024 pela #178. Os pontos em aberto não foram atualizados depois da 3.4.                                                                                                                                                                                                                                                               |
| [Grimório: do catálogo ao Playground](grimoire-enchantments/playground-roadmap.md)                    | Catálogo (#195), biblioteca (#219) e Grimório no spellbook (#249) entregues. Próximas fases no Project.                                                                                                                                                                                                                                                                                       |
| [conteudo-e-homebrew.md](plans/2026-10-15-conteudo-e-homebrew.md)                                     | **Pausado em 2026-11-11** (mecânicas de classe antes). Passos 1 a 3 feitos para magias.                                                                                                                                                                                                                                                                                                       |
| [traducoes-comunitarias.md](plans/2026-10-15-traducoes-comunitarias.md)                               | Base entregue (#101); traduções no Weblate.                                                                                                                                                                                                                                                                                                                                                   |
| [5etools-e-traducoes.md](plans/2026-10-15-5etools-e-traducoes.md)                                     | Entregue para magias (#97).                                                                                                                                                                                                                                                                                                                                                                   |
| [configuracao-vida-e-magia.md](plans/2026-10-15-configuracao-vida-e-magia.md)                         | C1 a C5 feitos; C6 sem registro.                                                                                                                                                                                                                                                                                                                                                              |
| [srd-o-que-falta.md](plans/2026-11-26-srd-o-que-falta.md)                                             | Levantamento de 26/11: fontes oficiais do SRD 5.1 e 5.2.1 e o que falta, por prioridade. Lacunas abertas como #277 a #289; Magias Assinatura e Fúria Implacável já entregues (#296).                                                                                                                                                                                                          |
| [especies-em-arquivo.md](plans/2026-11-29-especies-em-arquivo.md)                                     | #207, parte 1 entregue (#321): raças do 5.1 e espécies do 5.2 em `species.json`, sem mudar a ficha. A #207 fechou com a criação em 2024 (#323). Decisões do Claude a conferir no plano.                                                                                                                                                                                                       |
| [antecedentes-e-talentos-em-arquivo.md](plans/2026-11-30-antecedentes-e-talentos-em-arquivo.md)       | #278 e #279, parte 1: antecedentes e talentos em arquivo, sem mudar a ficha. Decisões do Claude a conferir no plano.                                                                                                                                                                                                                                                                          |
| [caracteristicas-opcionais-em-arquivo.md](plans/2026-12-01-caracteristicas-opcionais-em-arquivo.md)   | #285 e #204, parte 1 entregue (#333): invocações, metamagia, estilos de luta e dádivas de pacto em arquivo, sem mudar a ficha. Decisões do Claude a conferir no plano.                                                                                                                                                                                                                        |
| [contagens-e-tabelas-2024.md](plans/2026-12-01-contagens-e-tabelas-2024.md)                           | #277, parte 1 entregue (#335): truques, preparadas (tabela fixa) e grimório do 5.2, e os números da classe de 2024, conferidos no PDF do SRD 5.2.1, sem mudar a ficha. Decisões do Claude a conferir no plano.                                                                                                                                                                                |
| [idiomas-em-arquivo.md](plans/2026-12-03-idiomas-em-arquivo.md)                                       | #288, parte 1 entregue (#346): idiomas do 5.1 e do 5.2.1 em arquivo, conferidos no PDF, sem mudar a ficha. Decisões do Claude a conferir no plano.                                                                                                                                                                                                                                            |
| [maestria-de-armas-em-arquivo.md](plans/2026-12-03-maestria-de-armas-em-arquivo.md)                   | #282, parte 1 entregue (#347): maestria das 38 armas de 2024, as 8 propriedades com texto e quantas armas o Bárbaro, o Guerreiro, o Paladino, o Patrulheiro e o Ladino dominam, conferidos no PDF do SRD 5.2.1, sem mudar a ficha. Decisões do Claude a conferir no plano.                                                                                                                    |
| [glossario-de-regras-em-arquivo.md](plans/2026-12-03-glossario-de-regras-em-arquivo.md)               | #286, parte 1 entregue (#348): glossário do SRD 5.2.1, ações e estados das duas edições em arquivo, conferidos no PDF, sem tags clicáveis nem mudança na ficha. Decisões do Claude a conferir no plano.                                                                                                                                                                                       |
| [venenos-e-pocoes-em-arquivo.md](plans/2026-12-04-venenos-e-pocoes-em-arquivo.md)                     | #281 e #280 (primeiro passo) entregues (#353): os 14 venenos nas duas edições, os 6 navios de 2014, a Poção de Cura e o Pergaminho de Magia, conferidos nos PDFs do SRD 5.1 e 5.2.1, sem mudar a ficha. Raridade, sintonização e tipo de veneno no schema. Decisões do Claude a conferir no plano.                                                                                            |
| [efeito-da-exaustao-em-arquivo.md](plans/2026-12-04-efeito-da-exaustao-em-arquivo.md)                 | #284, parte 1 entregue (#356): o efeito de cada nível de Exaustão nas duas edições (tabela de 2014, regra por nível de 2024), conferido nos PDFs do SRD 5.1 e 5.2.1, sem mudar a ficha nem o combate. Decisões do Claude a conferir no plano.                                                                                                                                                 |
| [itens-magicos-em-arquivo.md](plans/2026-12-04-itens-magicos-em-arquivo.md)                           | #280, partes 2 a 4, aprovado; partes 2 (#357), 3 (#373) e 4 (#375) entregues. Parte 4 (maravilhosos, Barda) conferida nos PDFs em 05/12: grupos como um item por tipo, "DM" vira "GM", decisões 21 a 28 do Claude conferidas em 08/12 (nenhuma é de produto); fecha os itens mágicos do SRD. Depois: criaturas (#287) e armadilhas, perigos e doenças (#372), só dados. Sem mudar a ficha.    |
| [armadilhas-perigos-doencas-em-arquivo.md](plans/2026-12-08-armadilhas-perigos-doencas-em-arquivo.md) | #372, aprovado em 08/12 (decisão 5 corrigida pela dona) e entregue: doenças, armadilhas e perigos do SRD em arquivo, só dados, conferidos frase por frase nos PDFs; decisões 7 a 9 do Claude.                                                                                                                                                                                                 |
| [criaturas-em-arquivo.md](plans/2026-12-08-criaturas-em-arquivo.md)                                   | #287, aprovado em 08/12 (as quatro tarefas; decisões 3, 4, 6 e 7 corrigidas pela dona): criaturas do SRD das duas edições em arquivo, só dados, conferidas campo a campo nos PDFs. Entregue: as quatro tarefas (322 criaturas do 5.1, 336 do 5.2.1, covil conferido nos dois PDFs); decisões 8 a 11 aprovadas pela dona em 08/12. Falta só o PR das tags de bloco de estatística (decisão 7). |
| [Revisão das telas](revisao-telas/README.md)                                                          | Fases 1 a 4 com resultados e correções ([plano](revisao-telas/plano-por-tela.md)).                                                                                                                                                                                                                                                                                                            |

**Só ideia ou planejamento, nada implementado:**

- [dnd-2024-novo-sistema.md](plans/2026-10-15-dnd-2024-novo-sistema.md)
- [feiticeiros-e-maldicoes.md](plans/2026-10-15-feiticeiros-e-maldicoes.md) (perguntas em aberto no fim)
- [sessoes-calendario-discord.md](plans/2026-10-15-sessoes-calendario-discord.md)
- [rolagens-na-ficha.md](plans/2026-12-05-rolagens-na-ficha.md): primeira proposta de rolagens (só no navegador), substituída no mesmo dia pelo [desenho de rolagens](superpowers/specs/2026-12-05-rolagens-design.md). Saiu da [pesquisa de 05/12](research/2026-12-05-srd-ux-crescimento/README.md) (lacunas do SRD, rolagens e crescimento).

**Arquivado:** [limites-de-uso.md](plans/2026-10-15-limites-de-uso.md) (2026-10-21).

**Entregues** (o porquê das decisões continua valendo):

- [performance-modal-spells.md](plans/2026-10-14-performance-modal-spells.md) (#60)
- [revisao-frontend-ui-ux.md](plans/2026-10-14-revisao-frontend-ui-ux.md)
- [revisao-spellbook.md](plans/2026-10-14-revisao-spellbook.md)
- [compressao-de-imagens.md](plans/2026-10-15-compressao-de-imagens.md) (itens 4 e 5 pendentes; o 4 dependia do plano de limites, arquivado)
- [party-e-notas.md](plans/2026-10-15-party-e-notas.md)
- [paginas-publicas-estaticas.md](plans/2026-10-24-paginas-publicas-estaticas.md) (#118)
- [mesas-preparacao.md](plans/2026-10-28-mesas-preparacao.md) (#121)
- [mesas-fase-1-role-play.md](plans/2026-10-28-mesas-fase-1-role-play.md) (#124)
- [mesas-fase-2-combate.md](plans/2026-10-28-mesas-fase-2-combate.md) (#126)
- [condicoes-e-tags.md](plans/2026-11-01-condicoes-e-tags.md) (#134)
- [revisao-ux-mesas.md](plans/2026-11-01-revisao-ux-mesas.md) (#128)
- [itens-e-mochila.md](plans/2026-11-02-itens-e-mochila.md) (#138)
- [exclusao-de-conta.md](plans/2026-11-03-exclusao-de-conta.md) (#147)
- [r1-fronteira-do-sistema.md](plans/2026-11-26-r1-fronteira-do-sistema.md) (#298): registro de sistemas, id `dnd5e`, mapper de ficha por sistema e catraca de imports.
- [r2-conteudo-com-manifesto.md](plans/2026-11-28-r2-conteudo-com-manifesto.md) (#320): manifesto `source.json` por fonte, fornecedores, carregador e catálogo genéricos, índice e NOTICE gerados; fechou a #289. Desenho: [spec](superpowers/specs/2026-11-28-r2-conteudo-com-manifesto-design.md).
- [criacao-2024.md](plans/2026-11-29-criacao-2024.md) (#323): criação em 2024 com a classe (PV, proficiências, escolhas), conferida contra o SRD 5.2.1; fechou a #178 e a #207. Decisões do Claude a conferir no plano.
- [e2e-instaveis.md](plans/2026-12-04-e2e-instaveis.md) (#306): reprodução dos e2e reincidentes (140/140 na `main` de 04/12) e o único localizador frágil que sobrou

**Processo:** [roadmap.md](plans/2026-10-20-roadmap.md).

## Specs (desenhos)

As que têm decisões marcam quem decidiu: **(dona)** é decisão da Rebeca; "decisão do builder" ou "do Claude" é escolha técnica que ela pode rever.

- [demo-the-pioneers](superpowers/specs/2026-11-04-demo-the-pioneers-design.md): demo pública `/demo`
- [imagem-completa](superpowers/specs/2026-11-06-imagem-completa-design.md), [imagem-zoom-e-reajuste](superpowers/specs/2026-11-06-imagem-zoom-e-reajuste-design.md): imagem do personagem
- [personalizacao-e-combate-decisoes](superpowers/specs/2026-11-06-personalizacao-e-combate-decisoes.md): decisões de personalização e combate
- [aparencia-da-ficha](superpowers/specs/2026-11-07-aparencia-da-ficha-design.md)
- [combate-identificacao-e-visibilidade](superpowers/specs/2026-11-07-combate-identificacao-e-visibilidade-design.md), [combate-simplificado](superpowers/specs/2026-11-09-combate-simplificado-design.md)
- [tema-claro-e-contraste](superpowers/specs/2026-11-10-tema-claro-e-contraste-design.md)
- [grimoire-enchantments](superpowers/specs/2026-11-13-grimoire-enchantments-design.md): 31 decisões numeradas (a 31 é a do #249)
- [mochila-visual](superpowers/specs/2026-11-13-mochila-visual-design.md)
- [recursos-de-classe](superpowers/specs/2026-11-14-recursos-de-classe-design.md) (#217)
- [traducoes-do-foundry-classes](superpowers/specs/2026-11-14-traducoes-do-foundry-classes-design.md): entregue (#209); o envio para o Crowdin saiu, as sugestões do Foundry vão para o Weblate (#218)
- [r2-conteudo-com-manifesto](superpowers/specs/2026-11-28-r2-conteudo-com-manifesto-design.md): manifesto `source.json` por fonte, carregador e catálogo genéricos, NOTICE gerado e #289; só en e pt servidos **(dona)**
- [rolagens](superpowers/specs/2026-12-05-rolagens-design.md): motor de dados genérico, servidor rola sem gravar, aba Batalha com itens equipados e ações, rolagem escondida do mestre com recibo assinado, histórico no navegador, login e bot do Discord; arquitetura aprovada pela revisão independente e desenho aprovado pela dona em 05/12 (R0 a R5 e R00); a segurança do bot é etapa formal própria antes do bot; implementação depois do conteúdo do SRD **(dona)**

## Decisões pendentes

Os números das decisões são locais de cada doc e se repetem entre docs. Aqui elas ganham um prefixo só para citar sem ambiguidade (`FICHA-4` é a decisão 4 do mapa de classes). O texto e a recomendação ficam no doc.

| ID         | Onde                                                                                                | O quê                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FICHA-4    | [class-sheet-map.md](class-sheet-map.md#decisões)                                                   | O máximo dos espaços de magia segue a tabela sozinho?                                                                                                                                                |
| FICHA-5    | idem                                                                                                | Magia de Pacto: onde moram os espaços?                                                                                                                                                               |
| FICHA-6    | idem                                                                                                | Contagens no Grimório (truques, conhecidas, preparadas, fontes adicionais)                                                                                                                           |
| FICHA-11   | idem                                                                                                | CD e ataque de magia: calcular ou continuar campo?                                                                                                                                                   |
| FICHA-12   | idem                                                                                                | CA: preencher ou só dica?                                                                                                                                                                            |
| FICHA-13   | idem                                                                                                | Bônus que entram sozinhos em testes                                                                                                                                                                  |
| FOUNDRY-C  | [traducoes-do-foundry-classes](superpowers/specs/2026-11-14-traducoes-do-foundry-classes-design.md) | "Decisões tomadas por mim (Claude) — conferir", só as que ainda valem depois do Weblate (#218): pasta de saída fora do `content/`, reuso do pt 5.1 no 5.2 só com nome idêntico, na dúvida não traduz |
| CLASSE-3.x | [criacao-com-classe.md](plans/2026-11-15-criacao-com-classe.md)                                     | A conferir, o plano não foi atualizado depois da 3.4: idiomas de nível (fase 4) e aviso de perícia que deixa de valer                                                                                |

Aprovadas no mapa de classes: 1, 2, 3, 7, 8, 9 e 10 (2026-11-15).

## Lacunas conhecidas

- Não há procedimento escrito para conferir uma regra (qual fonte manda, onde no PDF).
- O porquê dos dois padrões de edição (seção acima) não está nos docs.
- As regras de idioma de código, docs e commits são prática, não estão escritas (seção "Idioma de trabalho").
- `src/frontend/components/ui/` não tem catálogo dos componentes.
