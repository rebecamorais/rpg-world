# Homebrew: magias próprias

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-13
**Estado:** tarefas 1 a 6 feitas em 13/12 e entregues no #415; M1 e M2 aprovadas pela dona em 13/12, M3 decidida em 15/12 (o homebrew aparece nas duas edições). O que mudou do plano está em [Como ficou](#como-ficou). Depende do recorte de itens (PR #412) estar aprovado; a ordem (magias depois de itens) é a D4, aprovada pela dona em 13/12.
**Liga:** [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (o recorte de itens, a chave, o ciclo de vida), [conteudo-e-homebrew.md](2026-10-15-conteudo-e-homebrew.md) (o plano de origem), [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md), [magias-por-edicao.md](2026-10-21-magias-por-edicao.md).

Escrito a partir do código de 13/12 (`feat/dropdown-e-homebrew-armas`). Cada afirmação sobre o código traz o arquivo; as decisões técnicas são **(Claude)** e as da dona estão no fim.

## O que a ficha faz hoje com uma magia do SRD

| Parte                                                  | Onde                                                                                                                                           | Depende do conteúdo da magia?                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Dados e textos                                         | `content/dnd5e/srd-5.*/spells.json` e `i18n/<idioma>/spells.json`; schema em `shared/systems/dnd5e/content/spell.schema.ts`                    | —                                                                           |
| Catálogo e busca                                       | `FileSpellCatalog` (`src/backend/contexts/spells/infrastructure/file-spell-catalog.ts`): filtra, ordena e pagina em memória; `GET /api/spells` | Sim                                                                         |
| Magias da ficha                                        | `character_spells.spell_ref` (TEXT, `CHECK ^dnd5e:[a-z0-9.-]+:spell:[a-z0-9-]+$`), `SpellLookup` em `character-spell.repo.ts`                  | Aprender confere no catálogo; esquecer e preparar não                       |
| Leitura do mestre                                      | `get-party-character-spells.use-case.ts`, mesma busca do dono                                                                                  | Sim                                                                         |
| Spellbook, busca, Grimório                             | `SpellsTab`, `SpellSearchDialog` (paginação no servidor), `spellbook-filter.ts`, efeitos por tipo de dano e escola                             | Escola, tipo de dano, categoria, concentração, ritual e tempo de conjuração |
| Espaços, preparadas, CD, ataque                        | Campos da ficha (`spellSlots`, `spellSaveDc`, `spellAttackBonus`, `spellcastingAbility`)                                                       | **Não:** dependem da classe e do nível, ou do que a pessoa escreve          |
| Conjurar, ataque, salvaguarda, dano, cura, nível maior | **Não existe** nem para o SRD: a rolagem de magias é a #400, fora do desenho de rolagens                                                       | —                                                                           |

## O que muda para uma magia homebrew

### Dados

- **Chave:** `dnd5e:homebrew:spell:<uuid>`. Passa no `CHECK` de `character_spells` e no `SPELL_KEY` sem migração (por isso a chave dos itens ficou nesse formato; veja a [decisão final](homebrew-gap-analysis.md#chave-decisão-final)).
- **Schema** `shared/systems/dnd5e/homebrew/homebrew-spell.ts`, `strict`, com os campos que o app já usa no SRD e nada mais:
  - nome (1 a 80), edição (rótulo, como nos itens), nível 0 a 9, escola, componentes V, S, M e o texto do material, tempo de conjuração (os valores do `spellDataSchema`), alcance e duração em texto curto, concentração, ritual;
  - opcionais: tipo de dano (para o Grimório e o filtro), categoria (`buff`, `control`, `utility`), classes (as do SRD, para o filtro por classe);
  - descrição até 4000 caracteres e "em níveis maiores" até 1000, num idioma só, o de quem escreve. As tags (`{@condition prone}`, `{@damage 2d6}`) valem como no SRD, com links para o livro da edição (`rulesSource`, como nos itens).
  - **Nada de fórmula nem script.** Os números da rolagem entram quando a #400 definir o bloco de rolagem das magias do SRD; o homebrew recebe o mesmo bloco, validado pela mesma gramática de `shared/dice/`.
- **Banco** (uma migração que só alarga):
  - `homebrew_entries.type` passa a aceitar `spell`;
  - `character_homebrew_entries` passa a olhar também `character_spells.spell_ref` da ficha, com as mesmas regras (quem lê a ficha, só o que ela tem, só do dono dela);
  - o limite continua por pessoa, somando itens e magias.

### Backend

- `HomebrewEntry['type']` ganha `spell`; o `resolve` de `HomebrewItems` vira genérico por tipo (hoje filtra `type === 'item'`, `dnd5e-homebrew-items.ts`).
- `HomebrewSpells` (listar, criar, editar com a trava de `updatedAt`, arquivar, `findByKeys`, `findOnCharacter`) e `SpellsWithHomebrew`, que implementa o `SpellLookup` com `onCharacter`, como o `ItemsWithHomebrew`.
- `createCharacterContext` ganha `spells?`, como já tem `items?`, ligado em `providers/contexts.ts`. Aprender usa a biblioteca (só ativos); a lista da ficha e a leitura do mestre usam a ficha.
- Rotas `GET/POST /api/homebrew/spells` e `PUT/DELETE /api/homebrew/spells/[id]`, com os mesmos erros traduzidos.
- `toHomebrewSpellDto` devolve o mesmo `SpellDto` do SRD, com `homebrew: { updatedAt, archived, rulesSource }`; `conditions` sai das tags da descrição, pela mesma função do SRD (`conditionIdsOf`).

### Frontend

- Página **Homebrew** com duas seções, "Itens" e "Magias", e um diálogo de magia com os componentes da casa.
- **Busca de magias:** uma seção "Meu homebrew" acima dos resultados do SRD, filtrada no navegador, como no Adicionar item. Não entra na paginação do servidor, que continua só do SRD.
- **Carta da magia:** selo "Homebrew", "Atualizado em …", Grimório pelo tipo de dano e pela escola (funciona sem mudança); sem `bgStyleId`, o fundo padrão.
- `SpellDetails` passa `homebrew.rulesSource` ao `RulesText`, como `ItemDetails` já faz (hoje passaria a fonte `homebrew`, que não existe).
- `inferEdition` já ignora chaves sem edição (`editionOfKey` devolve `null` para `homebrew`); a magia homebrew não puxa a edição do spellbook.

## Fora deste plano

- **Rolar a magia** (ataque, salvaguarda, dano, cura, nível maior, truque que cresce): depende da #400, que ainda não tem desenho. Quando tiver, o schema homebrew ganha o mesmo bloco.
- Espaços, preparadas, CD e bônus de ataque: já não dependem da magia; nada muda.
- Compartilhar com a mesa (`party`) e versões adotadas (D1 e D5 do levantamento).

## Tarefas

| #   | Tarefa                                                                  | Tamanho | Testes                                                                                                                                |
| --- | ----------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Schema e chave da magia homebrew                                        | P       | Unidade: campos, limites, `strict`, chave, tags                                                                                       |
| 2   | Migração: tipo `spell`, leitura pela ficha também em `character_spells` | P       | Integração: dono, mestre, colega, estranho, magia que sai da ficha, chave alheia gravada direto                                       |
| 3   | `HomebrewSpells`, `SpellsWithHomebrew`, rotas                           | M       | Unidade dos casos de uso (com o repositório falso); integração das rotas e da trava de versão                                         |
| 4   | Ficha: aprender, listar, preparar, leitura do mestre                    | M       | Unidade dos casos de uso com `onCharacter`; integração do mestre lendo a magia do jogador                                             |
| 5   | Página Homebrew com magias, diálogo                                     | M       | Unidade do diálogo (validação, erros por campo, acessibilidade)                                                                       |
| 6   | Busca de magias com "Meu homebrew", carta da magia                      | M       | Unidade da busca e da carta; e2e: criar, aprender, preparar, ver na carta, editar, arquivar, a ficha continua com a magia; 390 e 1280 |

Em PRs empilhados sobre o #412: 1 a 4 num, 5 e 6 noutro.

## Como ficou

O que a implementação mudou do plano, e o porquê:

- **Schema** (`homebrew-spell.ts`): alcance e duração não são texto curto, são a unidade e o número do SRD (`rangeUnit`/`rangeValue`, `durationUnit`/`durationValue`), com as mesmas palavras dos arquivos; o número só existe quando a unidade pede (pés, milhas, rodadas, minutos, horas, dias). O gatilho (`trigger`) da reação e da ação bônus entrou, porque a carta já o mostra. A categoria (`buff`, `control`, `utility`) **não** entrou: no SRD ela vem do importador, não do livro, e o formulário ficaria com um campo que a pessoa não sabe preencher. Um teste passa todas as magias do SRD 5.1 e 5.2 pelo schema homebrew: o formulário nunca recusa o que os livros escrevem.
- **Classes (M2):** os ids das oito classes com lista de magias, iguais nos `classes.json` das duas edições (um teste confere). Sem classe, a magia não entra no filtro de classe nenhuma; a busca diz quantas magias suas ficaram de fora dos filtros e que as sem classe aparecem em "Todas as classes".
- **Biblioteca comum** (`application/homebrew-library.ts`): listar, criar, editar com a trava de versão, arquivar e ler pela chave ou pela ficha são o mesmo código para itens e magias; cada tipo só diz o schema, a chave e o DTO (`HomebrewKind`). Não é um motor genérico de conteúdo: são os dois tipos que existem.
- **Achado no caminho:** com dois tipos na mesma tabela, `PUT /api/homebrew/items/<id de uma magia>` sobrescrevia a magia com dados de item, porque editar e arquivar filtravam só pelo dono. Agora o repositório filtra também sistema e tipo (`EntryKind`); teste de integração.
- **Página Homebrew:** uma biblioteca com abas (Armas e itens, Magias), uma busca para as duas, a mesma linha, o mesmo formulário em diálogo e a mesma exclusão; a aba fica no endereço (`?category=spells`). Categorias que ainda não funcionam não aparecem.
- **Dado gravado por fora do app** (a Data API deixa o dono escrever `data` sem o schema): a magia aparece só com os campos de tipo e palavra certos, nunca derruba o grimório do dono nem o do mestre (revisão independente de 13/12; teste de unidade e de integração).
- **Limite:** os 200 ativos e 1000 no total são por pessoa, **somando itens e magias** (a mesma função do banco).
- **Filtro de edição na busca:** vale só para o SRD. A magia homebrew aparece em "Meu homebrew" nas fichas das duas edições (M3, decisão final da dona em 15/12), como já era com os itens; os outros filtros (nome, nível, escola, classe, dano, condição) continuam valendo para ela. A busca abre na edição da ficha, que decide qual SRD aparece. A edição da magia homebrew continua gravada e à vista no cartão (`SpellHeader.tsx`), e o grimório da ficha (`listCharacterSpells`) não filtra por edição. Até o `550bedef` o filtro escondia a magia de outra edição.
- **Carta:** selo "Homebrew" no cabeçalho; o fundo do Grimório sai do id (um dos cinco do SRD), sempre o mesmo para a mesma magia.

### Onde a magia homebrew difere da do SRD na ficha

| Fluxo                                          | SRD                          | Homebrew                                                                                                                                                             | Por quê                                                        |
| ---------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Busca                                          | Paginada no servidor         | Seção "Meu homebrew" na primeira página, filtrada no navegador pelos mesmos filtros, menos a edição (nome, nível, escola, classe, dano, condição; M3); fora do total | Não misturar na paginação nem no total do servidor (decisão 3) |
| Filtro de classe                               | Lista da classe no livro     | Só com a classe marcada pela autora (M2)                                                                                                                             | Decisão da dona                                                |
| Idioma                                         | Traduzida quando há tradução | Como foi escrita                                                                                                                                                     | Decisão 1                                                      |
| Aprender                                       | Qualquer magia do catálogo   | Só da própria biblioteca, ativa (por isso esquecer ou remover uma arquivada é para sempre: a confirmação diz e não há Desfazer, revisão de 14/12)                    | Privada por padrão; arquivada não entra em ficha nova          |
| Preparar, esquecer, ler, mestre ler            | Igual                        | Igual                                                                                                                                                                | Mesmo caminho (`SpellLookup` com `onCharacter`)                |
| Arquivada                                      | —                            | Continua na ficha que a tem, para o dono e o mestre; sai da biblioteca e da busca                                                                                    | Ciclo de vida do levantamento                                  |
| Custo do material, outros tempos de conjuração | Do livro                     | Não há (0 e nenhum)                                                                                                                                                  | Campos que o app não usa para nada além de mostrar             |
| Rolar                                          | Não existe (#400)            | Não existe (#400)                                                                                                                                                    | M1: a mesma execução quando a #400 chegar                      |

## Correções da #420 (16/12)

- **Nível salvo que não dá para ler:** a magia chegava como nível 0 e passava por truque, então não dava para despreparar e ela entrava no filtro de truques. Agora `homebrew.levelUnknown` diz isso: grupo "Nível desconhecido" no fim do grimório e da Batalha, fora de qualquer filtro de nível, com o botão de preparar, e o formulário pede o nível em vez de salvar um truque. Quem agrupa ou filtra por nível usa `listedLevel` (`src/frontend/lib/spell-level.ts`), não `spell.level`.
- **Contagens da busca:** o total anunciado diz as do SRD e as suas; "não aparecem com estes filtros" conta só o que a busca por texto achou; sem nenhuma do SRD, a tela diz isso sem negar as suas; se as suas ou as do SRD não carregam, há um aviso; enquanto a busca nova carrega, o total antigo não é anunciado.
- **Muitas referências:** `character_homebrew_entries` não devolve nada com mais de 500 ids, e uma ficha assim perdia todo o homebrew, sem erro. O repositório lê em partes (500 na função, 100 nos filtros que vão na URL). Continua o limite geral da API do banco (1000 linhas por leitura, no ambiente local), que vale para qualquer grimório.
- **M3 não mudou:** o homebrew das duas edições aparece; só o SRD segue a edição.

## Decisões do Claude

1. **Um idioma só no texto da magia homebrew:** o de quem escreve. Tradução de homebrew fica com o plano de origem (comunidade), não aqui.
2. **Sem números de rolagem agora:** a ficha ainda não rola magia nenhuma; inventar um formato antes da #400 seria adivinhar.
3. **Busca do SRD intocada:** a seção própria evita misturar homebrew na paginação e no total do servidor.

## Decisões para a dona

| ID  | Pergunta                                                                                                                                                                     | Recomendação                                                                                                                                                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Começar as magias homebrew antes da #400 (sem rolar)?                                                                                                                        | **Aprovada pela dona (13/12):** sim. A magia homebrew faz tudo o que a do SRD já faz na ficha; nada de motor de conjuração próprio nem rolagem de mentira; quando a #400 chegar, as duas usam a mesma execução                                                                                      |
| M2  | Magia homebrew no filtro por classe?                                                                                                                                         | **Aprovada pela dona (13/12):** sim, quando associada a classes compatíveis, pelos ids de classe que já existem (não texto livre); a edição não filtra o homebrew (M3); a associação é opcional; sem classe, a magia **não** aparece em todas as classes: acha-se na biblioteca e na seleção manual |
| M3  | A busca de magias abre na edição da ficha: a magia homebrew de outra edição fica fora até "Todas as edições". Manter igual ao SRD, ou mostrar o homebrew em qualquer edição? | **Decidida pela dona (15/12), no lugar do registro de 14/12:** o homebrew aparece nas duas edições; só o SRD é filtrado pela edição. O rótulo da edição continua no cartão; classe, dono e as magias já nas fichas não mudam                                                                        |
