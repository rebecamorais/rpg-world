# PRD 1.0 — Proficiências em Lore e usabilidade dos seletores

**Escopo aprovado por Rebeca em 22/12/2026.** Handoff para Claude Code. Composição aprovada e V1 implementada em 22/12/2026, em dois PRs (seletores e Lore); a validação em aparelhos físicos falta. Este documento consolida as decisões da conversa e substitui as propostas anteriores para esta iniciativa.

## Comece aqui, Claude Code

Leia AGENTS.md, [índice](../INDEX.md), [passe anterior de UX](2026-12-09-ux-da-ficha.md) e os guias locais relevantes do Next.js antes de escrever código. Confira as mudanças desde 97f7f070. Siga o fluxo do projeto, com uma entrega coerente por PR.

Há duas frentes independentes. Comece pela captura do estado atual, pelos protótipos de Lore e pela reprodução dos problemas de seleção. Não espere a escolha de Lore para avançar na auditoria ou nas correções objetivas.

| Decisão                                                                                      | Autonomia                                                                                                                     |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Composição de Lore, hierarquia, posição, eventual expansão ou mudança relevante de interação | Apresente alternativas reais em desktop e mobile a Rebeca. Aguarde aprovação apenas da decisão afetada antes de consolidá-la. |
| Falha de usabilidade reproduzida em seletor                                                  | Corrija autonomamente dentro da V1, com teste de regressão e evidência visual antes/depois.                                   |
| Ajustes rotineiros que seguem padrões existentes                                             | Siga sem nova aprovação.                                                                                                      |
| Mudanças estruturais ou ampliação de escopo                                                  | Registre para V2. A aprovação da V1 não autoriza implementá-las.                                                              |

## Problema e resultado esperado

Jogadores de D&D 5e 2014 e 2024 precisam criar e editar fichas com segurança e consultar conhecimentos durante sessões, principalmente pelo celular. Hoje a formação disputa espaço com o estado mecânico e controles de alteração ficam juntos dos valores. Catálogos crescentes exigem verificar se localizar, selecionar e corrigir escolhas continua viável em telas pequenas.

O resultado esperado é conseguir descobrir e consultar proficiências sem iniciar edição, gerenciar até uma ficha vazia e concluir as tarefas de seleção sem perda de foco, dados ou acesso às opções. Preservar os cinco destinos e a identidade visual.

| Aba        | Situação atual e responsabilidade na V1                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status     | Identidade mecânica, PV, condições, recursos, testes, atributos, perícias e salvaguardas. Sai somente o bloco de proficiências e idiomas que hoje segue as perícias. Manter bônus, especializações e escolhas pendentes. |
| Lore       | Aparência, personalidade, história, relações e tesouro. Passa a reunir também formação e conhecimentos. Preservar os campos existentes.                                                                                  |
| Magias     | Consulta, preparação, filtros e adição de magias. Auditar seleção nos fluxos do Grimório.                                                                                                                                |
| Inventário | Pertences, equipamentos, moedas e configuração de ações. Preservar a edição de ações na Mochila.                                                                                                                         |
| Batalha    | Ataques, magias, testes e rolagens em sessão. Preservar efeitos mecânicos e rapidez da operação.                                                                                                                         |

## Evidências e limites da investigação

Análise de código, histórico, documentação, testes existentes e referências visuais. Não houve rodada interativa, medição com jogadores ou validação em aparelhos físicos nesta fase. Frequências no backlog são estimativas.

- [StatusView](../../src/frontend/components/character/StatusView.tsx#L92) e [ProficienciesSection](../../src/frontend/components/character/stats/ProficienciesSection.tsx) mostram quatro grupos, adição de 28 px nominais, ícone de ação de 12 px e origem em título e texto para leitor de tela. Medir a área efetiva. A dificuldade de toque ainda requer observação.
- [Modelo](../../shared/systems/dnd5e/proficiencies.ts#L63) distingue classe, subclasse, característica, escolha de classe, adição de catálogo e texto próprio. [A primeira origem vence](../../shared/systems/dnd5e/proficiencies.ts#L186). A seção usa a classe inicial. Não há rastreabilidade completa de multiclasse, espécie, antecedente, talento ou Homebrew.
- [LoreTab](../../src/frontend/components/character/sheet/LoreTab.tsx) carrega a narrativa separadamente. A barra compartilhada coordena dois rascunhos. [SheetViewer](../../src/frontend/components/character/sheet/SheetViewer.tsx) oferece consulta com quatro abas. Preservar essa variante.
- [Select](../../src/frontend/components/ui/select.tsx) já limita altura, reposiciona, permite rolagem interna e trata foco e teclas iniciais. [ChoiceSelect](../../src/frontend/components/character/ChoiceSelect.tsx) permite Outro e não tem pesquisa explícita. A ausência de pesquisa sozinha não comprova falha.
- [Registro de 16/12](homebrew-gap-analysis.md#L258) documenta teclas perdidas durante carregamento ou abertura, seleção antecipada por letra e foco perdido quando a opção desaparece. Reproduzir na versão atual. Corte, rolagem indevida, interferência do teclado virtual e toque acidental são hipóteses. Diferenciar rolagem do navegador ao focar de deslocamento causado pela lista.

## V1 — Proficiências e idiomas

Decisões aprovadas 1A, 2A, 3A e 4A. Reutilizar a seção, componentes visuais e padrões de edição local existentes.

1. **Consulta.** Agrupar chips de texto por armaduras, armas, ferramentas e idiomas. Exibir ativos, ocultar desativados e categorias vazias. Quebrar linhas sem rolagem horizontal. Manter grupos abertos por padrão. Não duplicar a seção em Status.
2. **Estado vazio.** Mesmo sem valores ativos, manter título e acesso textual claro ao gerenciamento para quem pode editar. Distinguir ficha vazia de ficha com entradas desativadas, orientando como restaurar sem listar os valores na consulta. Em somente leitura, apresentar estado informativo sem convite para editar.
3. **Detalhes.** Toque, clique e teclado revelam categoria, estado e origem disponível em camada secundária, inclusive em consulta somente leitura para valores visíveis. Fechar devolve o foco. Não inferir origens pelo nome. Usar rótulo genérico confiável quando faltar identificação específica.
4. **Editar.** Uma ação local explícita abre os quatro grupos, inclusive vazios, e mostra desativados com ação Restaurar. Permitir adicionar do catálogo ou por Outro, cancelar a inclusão, remover adições manuais e desativar ou restaurar concessões sem apagar escolhas de classe. Diferenciar essas ações com nomes acessíveis. Encerrar a edição local mantém a semântica de rascunho da ficha.
5. **Persistência.** Proficiências continuam no personagem. Preservar salvamento da ficha, da narrativa e de ambos, descarte, proteção ao sair, conflitos e permissões. Não acoplar a disponibilidade das proficiências à resposta do catálogo narrativo sem avaliar erros e lentidão. Preservar criação, atualizações por classe, edições e fichas legadas.

### Comparação visual obrigatória

Usar o app real e os mesmos personagens em cada variante. Comparar A, bloco no início para acesso rápido, e B, após Aparência para manter a sequência de identidade. Em desktop incluir C, lado a lado com Aparência, e comparar com uma composição empilhada. O fim de Lore aumenta a distância com histórias longas. Dividir entre abas fragmenta a gestão. Essas duas opções ficam descartadas na V1.

Preparar capturas identificadas por variante, dimensão e volume com 0, 5, 15 e 30+ entradas, incluindo nomes extensos, grupos vazios e caso com todas desativadas. Mostrar consulta, edição, restauração e detalhes. Comparar altura, rolagem até idiomas e história, legibilidade, descoberta e alvos de toque. Apresentar recomendação e registrar a escolha. Só propor expansão mobile se a comparação revelar prejuízo. Não fixar um limite automático.

### Decisão visual registrada (Rebeca, 22/12/2026)

**Posição A, bloco de largura inteira no início da Lore, com a edição em janela.** Escolhida na comparação feita no app real com 0, 5, 15 e 34 entradas.

| Medida, em px a partir do topo da página (celular 390) | A               | B, depois de Aparência |
| ------------------------------------------------------ | --------------- | ---------------------- |
| Até os idiomas, com 5, 15 e 34 entradas                | 434 / 674 / 918 | 816 / 1056 / 1300      |

- C (lado a lado, só no desktop) e a edição dentro do cartão ficaram de fora: com 34 entradas, a edição no cartão chega a 1976 px de altura.
- Sem recolher grupos no celular: a comparação não mostrou prejuízo.
- As etiquetas abrem categoria, estado e origem. Têm 28 px de altura no mouse e 36 px no toque; as ações de adicionar, desativar, restaurar e remover têm 44 px ou mais.

O que a implementação decidiu, dentro da V1:

- Enquanto a classe carrega, ou se ela falha, o cartão e a janela dizem isso, em vez de "nada ainda".
- A narrativa que não carrega mostra o erro com "Tentar de novo", e as proficiências seguem utilizáveis. Antes, a aba ficava carregando para sempre.
- Os avisos de armadura sem proficiência agora apontam para a Lore.
- Nos seletores com "Outro…": aberta perto do fim da tela enquanto o catálogo carregava, a lista ficava presa em 85 px depois de as opções chegarem (3 em 3). Agora guarda a altura durante a espera, com teste em `long-select`.

## V1 — Inventário e auditoria transversal

Cada linha representa fluxos a conferir. Campos condicionais e repetidos variam por personagem. Distinguir seleção simples, múltipla, busca de catálogo e menu de ações.

| Superfície              | Campos e componentes de referência                                                                                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Criação e identidade    | NewCharacterForm, CharacterHeader, ClassLevels e ClassChoicesStep. Classe, espécie/raça, antecedente, tendência, classe por nível, escolhas múltiplas e pendentes.                                                |
| Status, recursos e Lore | Dado de vida, recuperação, origem, classe, recurso e quatro grupos de proficiências. Verificar Outro, catálogo lento e opções já selecionadas.                                                                    |
| Grimório                | SpellbookFilterBar e SpellSearchDialog. Busca, edição do SRD, nível, escola, classe, dano, condição e tempo de conjuração.                                                                                        |
| Inventário              | AddItemDialog, CoinPouch, ActionDialog e ArmorBasePicker. Busca de equipamento, edição, categoria, moeda, atributo, dano e armadura base.                                                                         |
| Batalha                 | SpellCards e RollTargetPicker. Espaço de magia e destino dinâmico da rolagem.                                                                                                                                     |
| Homebrew de magias      | HomebrewSpellDialog e SpellMechanicsFields. Nível, escola, edição, conjuração, unidades de alcance e duração, dano, progressão, dano por efeito, ataque ou salvaguarda, atributo, sucesso, classes e componentes. |
| Homebrew de itens       | HomebrewItemDialog. Categoria, edição, categoria e tipo de arma, dano, tipo de armadura e propriedades múltiplas.                                                                                                 |
| Outras superfícies      | Edição da mesa, ficha inimiga, lado do NPC, idioma global, tipo de feedback e menu do personagem. Verificar consumidores afetados sem redesenhar os fluxos.                                                       |

Conservar Select para a base, SelectField para listas simples, ChoiceSelect para catálogo com Outro, controles múltiplos para escolhas simultâneas e diálogos de pesquisa para catálogos detalhados. Menus de comandos continuam separados. Corrigir na base quando houver causa compartilhada, com regressão em consumidores distintos. Evitar abstração universal, dependências novas e busca automática por contagem de opções.

Para cada achado registrar tela, componente, dispositivo, navegador, dimensão, pré-condições, passos, esperado, observado, reproduções/tentativas, severidade, impacto, esforço, risco e evidência. Classificar como reproduzido, histórico não reproduzido, hipótese, oportunidade ou não testado. Anexar antes/depois e teste para correções. Usar gravação para falhas de rolagem ou foco quando a imagem estática for insuficiente.

## Critérios de aceite e testes

Cobrir SRD 5.1 e 5.2.1, fichas novas e salvas, legado sem edição, português e inglês, temas claro e escuro. Testar desktop 1280×800 e 1440×900, celular 360×640 e 390×844, paisagem, Chrome Android e Safari iPhone físicos para toque e teclado. Registrar lacunas explicitamente. Emulação não comprova comportamento do teclado real.

| ID  | Cenário e resultado verificável                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | Criar personagem com concessões, abrir Lore e conferir os valores. Status conserva perícias, bônus e salvaguardas. Batalha conserva os efeitos.                                                                          |
| P2  | Em ficha sem ativos, acessar gerenciamento diretamente. Editar mostra os quatro grupos. Adicionar o primeiro valor, salvar e recarregar.                                                                                 |
| P3  | Desativar a última concessão de um grupo, sair da edição e verificar que o grupo desaparece. Reabrir edição, restaurar, salvar e recarregar sem duplicação. Repetir com todos desativados.                               |
| P4  | Adicionar, cancelar e remover valores oficiais e personalizados. Conferir origem fiel, sem mudança de dados ao consultar detalhes. Verificar permissões no visualizador próprio e da mesa.                               |
| P5  | Editar apenas ficha, apenas narrativa e ambas. Testar Salvar tudo, descarte, troca de aba, falha parcial e conflito. Nenhum rascunho deve ser perdido silenciosamente.                                                   |
| P6  | A 360 px, sem corte essencial ou rolagem horizontal. Medir áreas efetivas das ações de adicionar, remover e restaurar, com meta de 44×44 px no toque, sem sobreposição. Conferir nomes longos, foco e leitura assistiva. |
| D1  | Abrir listas curtas e extensas no topo, rodapé e diálogo com barras fixas. Alcançar primeira e última opções, selecionar, trocar e cancelar sem alteração involuntária nem deslocamento indevido da página.              |
| D2  | Usar Tab, setas, Home, End, Enter, Espaço e Escape conforme o controle. Verificar foco visível e retorno, teclado rápido, opção removida e catálogo tardio.                                                              |
| D3  | Simular demora e falha. Preservar carregamento, limite de espera e acesso a Outro. Digitar com teclado virtual e alcançar campo, confirmação e cancelamento.                                                             |
| D4  | Combinar três filtros de magia, buscar equipamento, escolher espaço de magia e alterar destino de rolagem. Confirmar resultado e valor selecionado.                                                                      |
| D5  | Adicionar e retirar escolhas múltiplas, atingir limite de classe, editar propriedades de arma e efeitos repetidos Homebrew. Preservar escolhas válidas e limites.                                                        |
| D6  | Cada correção tem reprodução anterior, teste posterior, evidência visual e verificação dos consumidores afetados. Sem novas violações graves ou críticas de acessibilidade nas superfícies alteradas.                    |

Atualizar [matriz de Status](../../e2e/status-matrix.e2e.test.ts) e [lista longa](../../e2e/long-select.e2e.test.ts) para o novo destino, preservando as asserções de comportamento. Cobrir LoreTab, consulta somente leitura, barras fixas e referências visuais de Status e Lore. Usar banco de teste descartável conforme o projeto. Manter a internacionalização e o fluxo Weblate existentes.

## Backlog e encerramento

| Ordem | Entrega                                                    | Impacto            | Frequência estimada                   | Esforço  | Risco de regressão          |
| ----- | ---------------------------------------------------------- | ------------------ | ------------------------------------- | -------- | --------------------------- |
| P0    | Capturas, protótipos e comparação de Lore                  | Alto               | Consulta recorrente                   | Médio    | Baixo                       |
| P0    | Auditoria transversal e reprodução em mobile               | Alto               | Uso recorrente                        | Médio    | Baixo                       |
| P0    | Corrigir bloqueios comprovados de seleção                  | Crítico            | Medir por falha                       | Variável | Conforme alcance            |
| P0    | Migrar seção com edição, vazio, restauração e persistência | Alto               | Consulta recorrente, edição ocasional | Médio    | Alto                        |
| P1    | Detalhes de origem, toque e acessibilidade                 | Alto               | Ocasional                             | Médio    | Médio                       |
| P1    | Demais falhas reproduzidas e registro dos padrões          | Conforme evidência | Medir                                 | Variável | Maior na base compartilhada |

P0 e P1 integram a V1. Repriorizar os achados conforme impacto na tarefa, recorrência, esforço e risco. Entregar comparativo com decisão visual registrada, relatório da auditoria, PRs com testes e evidências, pendências de validação e oportunidades de V2. Não declarar aprovado um cenário não executado.

**V2, sujeita a novo escopo.** Rastreabilidade avançada e múltiplas fontes, pesquisa compartilhada, painel mobile ou padronização estrutural quando justificados. Fora da V1 ficam redesign, novas abas, reorganização geral do frontend, substituição global do Radix, mudanças de regras, migrações e novas automações de concessão.
