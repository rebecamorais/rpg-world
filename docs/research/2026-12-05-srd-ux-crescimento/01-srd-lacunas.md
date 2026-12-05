Stream: SRD (lacunas de conteúdo e uso) · Date: 2026-12-05 · Model: sonnet

# Lacunas do SRD: o que falta em `content/` e o que existe e não é usado

Base: o levantamento de 26/11 (`docs/plans/2026-11-26-srd-o-que-falta.md`), o `docs/INDEX.md` e a contagem real de `content/dnd5e/` em 05/12 (worktree `engineering-issues-1693aa`, main em `229fddfc`).

## O que há hoje em `content/` (contagem real)

| Arquivo                                                | SRD 5.1 (2014)                      | SRD 5.2 (2024)                      |
| ------------------------------------------------------ | ----------------------------------- | ----------------------------------- |
| spells                                                 | 319                                 | 339                                 |
| classes (cada uma com 1 subclasse)                     | 12                                  | 12                                  |
| conditions                                             | 15                                  | 15                                  |
| items (total)                                          | 385 (271 sem raridade, 114 mágicos) | 349 (230 sem raridade, 119 mágicos) |
| species                                                | 9                                   | 9                                   |
| backgrounds                                            | 1                                   | 4                                   |
| feats                                                  | 1                                   | 17                                  |
| optional-features                                      | 49                                  | 38                                  |
| languages                                              | 18                                  | 19                                  |
| actions / statuses                                     | 19 / 2                              | 17 / 3                              |
| rules (glossário)                                      | não existe no 5.1                   | 115                                 |
| weapon-masteries                                       | não se aplica                       | 8                                   |
| creatures, traps, hazards, diseases, tabelas do mestre | não existe                          | não existe                          |

Mágicos em arquivo: poções, pergaminhos, anéis, varinhas, bastões e cajados (partes 1 e 2 da #280). Faltam armas e armaduras mágicas e os itens maravilhosos (partes 3 e 4, planejadas).

## Findings

### Tabela 1: no SRD e fora de `content/`

| Tema                                                                                                | 2014                                                                        | 2024                                              | Issue                                           | Tam. | Valor para quem joga                                                                                           |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------- |
| Itens mágicos: armas e armaduras mágicas (+1/+2/+3, Flame Tongue etc.)                              | faltam (SRD ~236 entradas, 114 em arquivo)                                  | faltam (249 entradas, 119 em arquivo)             | #280 (parte 3 planejada)                        | M    | Tesouro mais comum da mesa; hoje só dá para anotar à mão.                                                      |
| Itens mágicos: maravilhosos (Bag of Holding, Cloak, Boots, Amulet…)                                 | faltam                                                                      | faltam                                            | #280 (parte 4)                                  | M    | O maior grupo de itens mágicos; muitos mudam a ficha (CA, atributo).                                           |
| Criaturas / monstros (statblocks)                                                                   | 0 de ~317-322                                                               | 0 de ~330                                         | #287                                            | L    | O mestre cria PdM do SRD no combate em vez de digitar PV/CA/ataques.                                           |
| Equipamento do mestre: armadilhas                                                                   | 0 de 8                                                                      | 0 de 8                                            | só nota na #286 (B9), sem issue própria         | S    | Consulta rápida do mestre; baixo uso de ficha.                                                                 |
| Perigos ambientais / doenças / venenos de ambiente                                                  | doenças 3                                                                   | perigos 14 (queda, sufocamento, fogo…)            | sem issue                                       | S    | Dano de queda e sufocamento surgem em toda campanha.                                                           |
| Tabela de bugigangas (trinkets)                                                                     | 4 do SRD (a tabela completa não é SRD)                                      | n/a                                               | sem issue                                       | XS   | Charme na criação; baixo valor.                                                                                |
| Regras de 2014 como texto: descanso, visão e luz, viagem, cobertura, combate, condições de ambiente | não há arquivo (o 5etools não traz o texto de regras de 2014 como entradas) | glossário de 115 entradas já está em `rules.json` | #286 só cobre 2024                              | M    | Quem joga 2014 não tem onde consultar cobertura, visão no escuro, viagem; precisa de importação manual do PDF. |
| Deidades (panteões do 5.1)                                                                          | ~49 no 5etools                                                              | não existe no SRD 5.2                             | sem issue                                       | XS   | Cosmético; fora do escopo hoje (docs dizem "não servem à ficha").                                              |
| Multiclasse (tabela de espaços combinados, pré-requisitos)                                          | texto no SRD                                                                | texto no SRD                                      | #181 / #175 (fases)                             | M    | Muita gente multiclassa; hoje é tudo manual. Regra existe no SRD, não em `content/`.                           |
| Subclasses além das 12 do SRD, mais raças, antecedentes e talentos                                  | fora do SRD                                                                 | fora do SRD                                       | n/a                                             | n/a  | Não adicionar (fora da licença); só registrar para não virar pedido.                                           |
| Atribuição do SRD 5.2.1 no NOTICE e na página de termos                                             | n/a                                                                         | n/a                                               | #289 (já citada como feita no INDEX; confirmar) | S    | Obrigação legal CC-BY; não é gameplay.                                                                         |
| Tradução oficial es do SRD 5.2.1 (publicada em 08/12/2025)                                          | n/a                                                                         | n/a                                               | sem issue                                       | S    | Poderia conferir ou substituir o módulo comunitário em es.                                                     |

### Tabela 2: em `content/` mas a ficha/app não usa

Evidência: só `spells`, `items`, `conditions` e `classes` têm catálogo carregado (`src/backend/contexts/{spells,items,conditions,classes}`, via `ContentStore`). Os demais arquivos aparecem só no `content-index.generated.ts`, em schemas e em testes de conteúdo. O INDEX repete "a ficha ainda não usa" para quase todos.

| Tema                                                                                                         | 2014                                                                                     | 2024                                                                   | Issue                                                 | Tam. | Valor para quem joga                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------- |
| Espécies: traços, tamanho, deslocamento, visão no escuro (`species.json`)                                    | 9 em arquivo, sem uso; a ficha usa a lista fixa `CharacterRace`                          | 9 em arquivo, sem uso                                                  | #207 fechada; sem issue para "a espécie muda a ficha" | M    | Criar personagem preenche deslocamento, tamanho e visão sozinho.                            |
| Antecedentes (perícias, ferramenta, talento de origem, equipamento)                                          | 1, sem uso                                                                               | 4, sem uso                                                             | #278 (conteúdo entregue, uso sem issue)               | M    | Criação em 2024 é um pacote: espécie + antecedente + talento; sem o pacote fica incoerente. |
| Talentos (Origem, Geral, Estilo de Luta, Dádiva Épica)                                                       | 1 (Grappler), sem uso                                                                    | 17, sem uso                                                            | #279, #182                                            | M    | Talento aplicado à ficha (bônus, magias) em vez de nota livre.                              |
| Invocações, Metamagia, Estilos de Luta, Pactos (`optional-features`)                                         | 49, sem uso (a ficha só guarda a escolha)                                                | 38, sem uso                                                            | #285, #204                                            | M    | Bruxo e Feiticeiro consultam o texto toda sessão.                                           |
| Idiomas (`languages.json`)                                                                                   | 18                                                                                       | 19; ficha ainda usa `languages.ts`                                     | #288                                                  | S    | Lista correta por edição (inclui Língua de Sinais Comum).                                   |
| Maestria de armas (propriedade por arma, texto das 8, contagem por classe)                                   | n/a                                                                                      | em arquivo, sem uso na ficha                                           | #282                                                  | M    | Guerreiro, Bárbaro e outros 2024 escolhem e vêem a maestria na ficha.                       |
| Glossário de regras, ações e estados (`rules`, `actions`, `statuses`)                                        | ações 19, estados 2; sem tags clicáveis                                                  | rules 115, ações 17, estados 3; sem tags clicáveis                     | #286 (parte 2 pendente)                               | M    | Tooltip de regra em magias e características durante o combate.                             |
| Efeito da Exaustão (`exhaustion` na condição)                                                                | tabela de 6 níveis em arquivo                                                            | −2 por nível em arquivo                                                | #284                                                  | S    | Combate e ficha mostram penalidade; hoje só há o nível de 1 a 6.                            |
| Itens: raridade, sintonização, cargas, tipo de veneno                                                        | `rarity`, `attunement`, `poisonType` no schema, sem leitura no app (só no índice gerado) | idem                                                                   | #280                                                  | S    | Limite de 3 itens sintonizados, filtro por raridade, cargas na mochila.                     |
| Itens mágicos como itens na mochila                                                                          | 114 em arquivo                                                                           | 119                                                                    | #280                                                  | S    | A pessoa já acha Poção de Cura e anéis, mas efeito é só texto.                              |
| Contagens de magias e tabelas da classe 2024 (truques, preparadas, grimório, Fúria, Furtivo, Artes Marciais) | n/a                                                                                      | em `classes.json`; `CLASS_AUTOMATION.spellProgression` é só `['2014']` | #277 (conteúdo entregue; uso na ficha pendente)       | M    | Conjurador de 2024 vê quantas magias preparar e o número de Fúria/Furtivo sozinho.          |
| Classe 2024 nas fases 4 e 5 (subir de nível, grimório)                                                       | em andamento para 2014                                                                   | pendente                                                               | #181                                                  | L    | Subir de nível guiado é a maior dor de quem usa o app por meses.                            |
| Inspiração (2014) / Inspiração Heroica (2024)                                                                | sem campo na ficha (só no demo)                                                          | idem                                                                   | #283                                                  | S    | Usado quase toda sessão; muda por edição (Humano 2024 ganha uma).                           |
| Recuperação fora do descanso e contadores especiais                                                          | n/a                                                                                      | n/a                                                                    | #213                                                  | M-L  | Recursos que voltam em condições especiais.                                                 |
| Descanso que aplica sozinho                                                                                  | n/a                                                                                      | n/a                                                                    | #205                                                  | M    | Descanso longo/curto restaura PV, dados de vida, espaços e recursos.                        |
| Lista de raças e antecedentes por edição/antecedentes                                                        | ficha de 2014 oferece Golias, Orc, Soldado                                               | idem                                                                   | #288                                                  | S    | Evita escolha de opção que não existe na edição.                                            |

## Resumo por prioridade sugerida (visão de jogo)

1. Uso na ficha do que já está em arquivo: espécie + antecedente + talento de origem juntos (criação 2024), contagens de magia 2024, Inspiração, Exaustão, raridade/sintonização. Melhor retorno por esforço, sem novo conteúdo.
2. Itens mágicos partes 3 e 4 (#280): fecha o conteúdo do SRD de itens.
3. Glossário clicável (#286 parte 2): barato e útil no combate.
4. Criaturas (#287): grande volume, serve ao mestre; deve vir depois de decidir o modelo de PdM.
5. Regras de 2014 como texto, perigos, armadilhas, multiclasse: sem issue; candidatas a issue nova.

## Sources

- `docs/INDEX.md` (seção "Regras do jogo"), lido em 05/12/2026.
- `docs/plans/2026-11-26-srd-o-que-falta.md` (levantamento de 26/11), `docs/class-sheet-map.md`, `docs/class-sheet-coverage.md`.
- Contagem direta de `content/dnd5e/srd-5.1/*.json` e `srd-5.2/*.json` por script, 05/12/2026.
- `src/backend/shared/content/content-store.ts` e os catálogos `file-*-catalog.ts` (só items, spells, conditions, classes); `shared/systems/dnd5e/sheet-values.ts` (`CLASS_AUTOMATION`); `src/frontend/constants/character-choices.ts`.
- `gh issue list --state open` (somente leitura), 05/12/2026: #277 a #288, #204, #205, #213, #175, #181, #182, #95.
- SRD oficial (não rebaixado nesta rodada, só citado do levantamento de 26/11): https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf e https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf.

## Limitations

- Não li os PDFs do SRD nesta rodada; as contagens do SRD (criaturas, itens mágicos, perigos) vêm do levantamento de 26/11, que usou o 5etools como espelho. Números de itens mágicos do SRD (~236 e 249) são estimativas.
- "Não usa" foi medido por grep (loaders e nomes de campo em `src/` e `shared/`), não por execução do app; uma leitura indireta (por exemplo via `classes.json`) pode escapar do grep.
- Não verifiquei o status exato da #289 nem o conteúdo atual dos issues abertos além do título.
- Traduções (pt, es, sv) dos arquivos novos não foram auditadas.
- O INDEX diz "a ficha ainda não usa" para cada arquivo; confiei nisso e confirmei só por grep.

## Confidence per finding

- Contagens de `content/`: alta (script direto).
- Só spells/items/conditions/classes têm catálogo carregado: média-alta (grep em `ContentStore` e nomes de arquivo; não li todos os componentes).
- Raridade, sintonização e maestria sem uso no app: média-alta (grep por nome de campo só achou o índice gerado e o schema).
- Criaturas 0 em arquivo: alta; volume ~330: média (vem do 5etools).
- Armadilhas, perigos e doenças (8 / 14 / 3): média (do levantamento de 26/11).
- Regras de 2014 como texto, deidades e multiclasse sem issue: média; não procurei issue por palavra-chave além do título.
- Tamanhos XS/S/M/L: baixa-média, estimativas de esforço sem olhar o código de cada ficha.

## Unresolved questions

- A #289 (NOTICE e termos do 5.2.1) foi fechada? Não está na lista de abertas, mas o INDEX não confirma a entrega.
- Haverá issue para regras de 2014 como texto (descanso, visão, cobertura, viagem)? O 5etools não as traz como entradas; seria importação do PDF.
- Qual o modelo de PdM no combate (#287): criatura no catálogo copiada para a linha de combate, ou ficha de mestre?
- A tradução oficial es do SRD 5.2.1 (08/12/2025) substitui o módulo comunitário?
- O Project 1 já tem prioridade para os "usos" da tabela 2 (a maioria dos issues está em Idea)?
