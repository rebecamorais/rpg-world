# Homebrew: magias próprias

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-13
**Estado:** plano; M1 e M2 aprovadas pela dona em 13/12. Implementação numa branch própria, empilhada sobre o #412. Depende do recorte de itens (PR #412) estar aprovado; a ordem (magias depois de itens) é a D4, aprovada pela dona em 13/12.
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

## Decisões do Claude

1. **Um idioma só no texto da magia homebrew:** o de quem escreve. Tradução de homebrew fica com o plano de origem (comunidade), não aqui.
2. **Sem números de rolagem agora:** a ficha ainda não rola magia nenhuma; inventar um formato antes da #400 seria adivinhar.
3. **Busca do SRD intocada:** a seção própria evita misturar homebrew na paginação e no total do servidor.

## Decisões para a dona

| ID  | Pergunta                                              | Recomendação                                                                                                                                                                                                                                                                             |
| --- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Começar as magias homebrew antes da #400 (sem rolar)? | **Aprovada pela dona (13/12):** sim. A magia homebrew faz tudo o que a do SRD já faz na ficha; nada de motor de conjuração próprio nem rolagem de mentira; quando a #400 chegar, as duas usam a mesma execução                                                                           |
| M2  | Magia homebrew no filtro por classe?                  | **Aprovada pela dona (13/12):** sim, quando associada a classes compatíveis, pelos ids de classe que já existem (não texto livre), com a edição considerada; a associação é opcional; sem classe, a magia **não** aparece em todas as classes: acha-se na biblioteca e na seleção manual |
