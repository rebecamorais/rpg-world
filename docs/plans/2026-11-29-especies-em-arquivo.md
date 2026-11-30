# Espécies em arquivo (#207, parte 1)

> **Para agentes:** execute tarefa por tarefa, com TDD. Os passos usam caixas (`- [ ]`).

**Estado:** entregue (#321). A #207 fecha com o PR da [criação em 2024](2026-11-29-criacao-2024.md): a lista da ficha continua a mesma, e as traduções pelo Foundry ficam para a nova ferramenta de tradução.

**Objetivo:** trazer as raças do SRD 5.1 e as espécies do SRD 5.2 para `content/`, do mesmo jeito que as classes (#197): schema, importador do 5etools, arquivos e créditos.

**Arquitetura:** um tipo de conteúdo novo, `species`, nas duas fontes. Pela R2 (#320), isso é um schema, um importador, os JSON e uma linha no `source.json`; o índice e o NOTICE são gerados.

**Spec:** a própria issue #207. A Rebeca pulou as perguntas (29/11); as decisões abaixo são do Claude e ela pode rever.

## Decisões do Claude (conferir)

1. **Um tipo só, `species`, arquivo `species.json` nas duas fontes.** O texto de 2014 continua dizendo "race"; o app continua chamando o campo de "Raça". Assim há um schema e um carregador só.
2. **Os ids não mudam.** As 9 raças do 5.1 e as 9 espécies do 5.2 somam exatamente os 11 ids de `CharacterRace`. Um teste falha se a lista e os arquivos se separarem. Fichas guardam esses ids em `system_data.race`; nada salvo é reinterpretado.
3. **A ficha não muda neste PR.** A lista, os nomes (`messages`) e o "Outro…" ficam como estão. O que a espécie muda na ficha fica para a #178, que vai ler estes arquivos. Por isso ainda não há catálogo nem rota: entram junto com quem usar.
4. **Dados de regra:** tamanho, deslocamento, visão no escuro, a lista de traços e, só em 2014, aumento de atributo, idiomas e sub-raças (Anão da Colina, Alto Elfo, Gnomo das Rochas, Halfling Pés-Leves). O 5.2 não tem idiomas nem atributos na espécie (vêm do antecedente).
5. **Textos:** cada traço com nome e descrição, com as tags do 5etools, como nas outras fontes. Em `pt` o arquivo nasce vazio (`{}`); as traduções vêm do Weblate.
6. **Fora deste PR:** sugestões do Foundry para o Weblate (o fluxo das classes, `import-foundry-class-names.ts`) e o componente novo no Weblate. Ficam como próximo passo da #207.

## Tarefa 1: schema e conversão do 5etools

**Arquivos:**

- Criar: `shared/systems/dnd5e/content/species.schema.ts` e o teste ao lado
- Criar: `scripts/content/5etools-species.ts` e o teste ao lado

**Interfaces:**

- `speciesDataSchema`: `{ id, size: ('small'|'medium')[] (min 1), speed: int, darkvision?: int, abilityBonuses?: { fixed: Partial<Record<Ability, int>>, choose?: { count, amount, from: Ability[] } }, languages?: { fixed: string[], anyStandard?: int }, traits: string[], subraces?: { id, abilityBonuses?, languages?, traits: string[] }[] }`
- `speciesTextSchema`: `{ name, traits: Record<id, { name, description }>, subraces?: Record<id, { name, traits: Record<id, { name, description }> }> }`
- `speciesTranslationSchema`: a mesma forma, com tudo opcional (como nas classes).
- `toSpecies(race, subraces, book) -> { data, text }`, `isSrdSpecies(race, book)`.

- [ ] Teste: o id vem do nome (`half-elf`); `['S','M']` vira `['small','medium']`; `speed` aceita número ou `{ walk }`; `ability` com `choose` vira `fixed` + `choose` (`amount` 1 quando o 5etools não diz); idiomas tiram `anyStandard` à parte; cada traço vira um id com nome e descrição sem o nome na frente; sub-raça sem nome (Humano) soma o atributo à raça; sub-raça com nome entra em `subraces`.
- [ ] Teste do schema: rejeita tamanho desconhecido e traço sem id válido.
- [ ] Implementar e passar.

## Tarefa 2: importador, arquivos e créditos

**Arquivos:**

- Criar: `scripts/content/import-5etools-species.ts`, script `content:species` no `package.json`
- Criar: `content/dnd5e/srd-5.{1,2}/species.json`, `i18n/en/species.json`, `i18n/pt/species.json` (`{}`)
- Modificar: os dois `source.json` (`types.species`, créditos `5etools`/en e `rpg-world-community`/pt), `TYPE_NAME` em `scripts/content/notice.ts` (`species: 'espécies'`)
- Gerar: `npm run content:index` e `npm run content:notice`

- [ ] Rodar o importador; conferir 9 + 9 e as 4 sub-raças.
- [ ] Teste `src/frontend/constants/species-ids.unit.test.ts`: os ids dos dois `species.json` somados são exatamente `Object.values(CharacterRace)`; todo traço dos dados tem texto em inglês.
- [ ] Rodar os testes de conteúdo (`source-manifest`, `content-index`, `notice`, `load-source`, `content-characterization`) e o `knip`.

## Tarefa 3: índice do projeto

- [ ] `docs/INDEX.md`: este plano em "Em andamento" e a linha de dados de regras citando `species`.
