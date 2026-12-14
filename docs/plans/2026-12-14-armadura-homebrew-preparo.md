# Armadura homebrew: o que falta antes

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-14
**Estado:** levantamento e plano, nada implementado. Feito no código de 14/12 (`feat/homebrew-magias`); decisões do Claude a conferir.
**Liga:** [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (decisão 4: sem armadura no recorte), [mapa de classes](../class-sheet-map.md#decisões) (FICHA-12: CA, preencher ou só dica?).

## Resposta curta

Armadura homebrew correta ainda não dá: nada no código calcula a CA a partir dos itens, e os dados do SRD nem dizem se uma armadura é leve, média ou pesada. A dependência da FICHA-12 continua valendo, mas está incompleta: qualquer resposta (preencher ou só dica) precisa da mesma peça que falta, um cálculo da CA pelos itens equipados.

## Como é hoje

- **A CA é um número que a pessoa digita** (`ac` em `shared/systems/dnd5e/types.ts`, 10 por padrão), editado em `CombatStatsSection.tsx`. Nenhum código calcula CA; Defesa sem Armadura e Armadura Arcana existem só no texto do mapa de classes.
- **Equipar armadura não muda número nenhum.** `equipped` só gera as ações das armas e entra nas rolagens.
- **Dados do SRD** (`item.schema.ts`): categoria `armor` ou `shield`; `ac`, `strength` e `stealthDisadvantage` opcionais. **Sem leve/média/pesada e sem limite de Destreza** nas duas edições. `ac` é a CA base na armadura e o bônus no escudo (`shield` tem `ac: 2`). A armadura mágica +1/+2/+3 tem só raridade e `appliesTo`: o +N está só no nome. No 5.2 várias armaduras mágicas (Placas Anãs, Cota Élfica…) não têm `ac` própria.
- **Proficiência em armadura** é guardada por tipo (`ARMOR_IDS = light, medium, heavy, shield`, em `proficiencies.ts`); sem o tipo no item, o app não confere a proficiência como faz com armas (`isProficientWith`).
- **O homebrew** só aceita `weapon` e `gear`; `toHomebrewItemDto` fixa `ac: null`.

## O primeiro passo, que não depende da dona

Um cálculo puro e uma tabela, que **não escrevem nem mostram nada** (o mesmo padrão de `weapon-bases.ts`):

1. `shared/systems/dnd5e/armor-bases.ts`: a tabela `ARMORS` (`id → { type, base? }`) de toda armadura do SRD e das variantes mágicas, e o limite de Destreza por tipo (leve sem limite, média 2, pesada 0; igual em 2014 e 2024). Um teste falha se uma armadura com `ac` (ou variante) de qualquer edição ficar fora.
2. `ItemDto.armorType`, preenchido pela tabela no catálogo (o par do `weaponCategory`).
3. `shared/systems/dnd5e/armor-class.ts`: `suggestArmorClass({ equipped, attributes, edition })` → valor e partes (base, Destreza limitada, escudo), resolvendo variantes pela base; `null` quando não dá para decidir (duas armaduras equipadas, item desconhecido). Testes de unidade e de propriedade.

Ele não decide a FICHA-12: não muda valor salvo, tela nem schema.

## Marcos, do menor ao maior

| Marco | O quê                                                                              | Depende de    | Muda a tela? |
| ----- | ---------------------------------------------------------------------------------- | ------------- | ------------ |
| A1    | Tabela `ARMORS` e `armorType` no item do SRD                                       | nada          | não          |
| A2    | `suggestArmorClass` puro (base, Destreza limitada, escudo, variantes)              | A1            | não          |
| A3    | Proficiência em armadura conferida pelo tipo (aviso, como a arma sem proficiência) | A1            | aviso só     |
| A4    | A CA sugerida na ficha (dica ou valor, como a dona decidir)                        | A2, FICHA-12  | sim          |
| A5    | Armadura e escudo homebrew (categoria, bloco `armor`, formulário)                  | A2, A4        | sim          |
| A6    | Fórmulas de classe, +N mágico, Armadura Arcana                                     | A4 e decisões | sim          |

## Testes que cada marco pede

- **A1:** toda armadura com `ac` (ou variante pela `appliesTo`) das duas edições está na tabela; tipo e limite conferidos no PDF (Couro 11 leve, Peitoral 14 média, Placas 18 pesada; o escudo +2).
- **A2:** unidade e propriedade: leve soma toda a Destreza; média no máximo +2; pesada nada; escudo +2 por cima; Destreza negativa reduz também na leve; duas armaduras ou item desconhecido dão `null`; 2014 e 2024 dão o mesmo para as mesmas peças; variante mágica do 5.2 sem `ac` usa a base.
- **A3:** armadura sem proficiência avisa nas duas edições; escudo sem proficiência também.
- **A4:** a ficha sem armadura continua com o número digitado; o que muda depende da FICHA-12 (o teste segue a decisão).
- **A5:** o schema recusa CA fora de faixa e tipo inventado; o item homebrew equipado entra no `suggestArmorClass` como o do SRD; a armadura homebrew estragada (`homebrew.invalid`) fica de fora do cálculo e diz por quê, como a arma e a magia.
- **Regressão:** a CA digitada de toda ficha existente não muda sozinha em nenhum marco antes da A4.

## O que precisa da dona (FICHA-12 e vizinhas)

- O valor calculado preenche o campo da CA ou só aparece como dica, e onde; o que significa divergir do número digitado.
- Fórmulas de classe entram no cálculo (Defesa sem Armadura do bárbaro e do monge, Resiliência Dracônica, o estilo de luta Defesa)?
- Armadura Arcana: o app não tem "magia ativa".
- Como o +N das armaduras e escudos mágicos entra nos dados (hoje só no nome).

## Depois: a armadura homebrew

Uma mudança em `homebrew-item.ts` e `dnd5e-homebrew-items.ts`, com testes: `category: 'armor' | 'shield'` e um bloco `armor: { type, ac, strength?, stealthDisadvantage? }` (escudo: só o bônus), passado pelo DTO. Cada valor alimenta o `suggestArmorClass` e a conferência de proficiência; nenhum é enfeite.

## Decisão do Claude

Não comecei o primeiro passo nesta noite: a prioridade era fechar a verificação dos PRs do homebrew e a #400, e o passo não entrega nada à pessoa sozinho. Ele é pequeno (uma tabela, um cálculo, testes) e pode entrar num PR próprio a qualquer momento.
