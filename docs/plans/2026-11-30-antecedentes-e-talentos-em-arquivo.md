# Antecedentes e talentos em arquivo (#278 e #279, parte 1)

**Estado:** em revisão. Só os dados; a ficha e a criação de 2024 ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** trazer os antecedentes e os talentos do SRD 5.1 e do SRD 5.2.1 para `content/`, do mesmo jeito que as espécies ([especies-em-arquivo](2026-11-29-especies-em-arquivo.md)): schema, importador do 5etools, arquivos e créditos.

**Arquitetura:** dois tipos de conteúdo novos, `background` e `feat`, nas duas fontes. Pela R2 (#320), cada um é um schema, um importador, os JSON e uma linha no `source.json`; o índice e o NOTICE são gerados.

| Fonte   | Antecedentes                           | Talentos                                                       |
| ------- | -------------------------------------- | -------------------------------------------------------------- |
| SRD 5.1 | 1 (Acólito)                            | 1 (Agarrador)                                                  |
| SRD 5.2 | 4 (Acólito, Criminoso, Sábio, Soldado) | 17: 4 de origem, 2 gerais, 4 estilos de luta, 7 dádivas épicas |

## Decisões do Claude (conferir)

1. **Os ids dos antecedentes são os de `CharacterBackground`**, que a ficha guarda em `system_data.background`. Um teste falha se a lista e os arquivos se separarem. Nada salvo muda.
2. **Dados de regra do antecedente:** os três atributos do aumento de 2024 (a regra +2/+1 ou +1/+1/+1 é fixa), o talento de origem (com a lista de magia do Iniciado em Magia), perícias, ferramentas (ou a escolha de um jogo, no Soldado) e, só em 2014, quantos idiomas escolher. O importador confere que o talento e as ferramentas existem na mesma fonte.
3. **O equipamento inicial fica só no texto.** As opções A/B e o ouro voltam a ser dados quando a criação usar.
4. **Dados de regra do talento:** categoria (só 2024), pré-requisito (nível, mínimos de atributo, Estilo de Luta, Conjuração), se repete, aumento de atributo (+1 até 20, ou 30 nas dádivas; o Aumento no Valor de Atributo é +2 ou +1/+1), listas de magia (Iniciado em Magia) e escolha de proficiências (Habilidoso). O resto (visão verdadeira, as variantes por lista do Iniciado em Magia) fica no texto.
5. **O importador para em campo que não conhece**, para nada se perder sem ninguém ver.
6. **Textos:** nome e descrição, com as tags do 5etools. Em `pt` o arquivo nasce vazio (`{}`); as traduções vêm pela ferramenta de tradução.
7. **Correção junto:** o texto de um item de lista do 5etools (`entry`, no singular) saía vazio, e títulos com dois-pontos ganhavam um ponto a mais. Isso mudou 37 descrições de ferramentas do SRD 5.2 ("Ability:. Intelligence" → "Ability: Intelligence"); a caracterização dos itens foi atualizada por isso.

## O que fica para o PR da ficha

- Mostrar na ficha a lista de antecedentes da edição da ficha (hoje uma ficha de 2014 oferece Criminoso, Sábio e Soldado).
- Lista de talentos na ficha, com texto livre para talentos de fora do SRD.
- Na criação de 2024: aumento de atributo, perícias, ferramenta e talento de origem como pendências (#246), sem mexer em fichas existentes (#248).
- Ligar o ASI e o Estilo de Luta das classes de 2024 aos talentos; talentos com recurso pela #182.
- O texto dos talentos não traz o pré-requisito nem a linha "Aumento no Valor de Atributo" (Agarrador e as Dádivas Épicas): no 5etools essas linhas estão nos campos de regra (`prerequisite`, `abilityIncrease`), não no texto. A tela monta essas linhas a partir dos dados.
- O Acólito de 2014 está sem o parágrafo de abertura do SRD, que o 5etools guarda em outro arquivo (fluff). Incluir quando a ficha mostrar o texto.
- Iniciado em Magia guarda só as listas de magia; quantos truques, a magia de 1º círculo e o atributo de conjuração continuam no texto.
