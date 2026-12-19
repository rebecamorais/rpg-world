# Armadura homebrew: o que falta antes

**Issue:** [#91](https://github.com/rebecamorais/rpg-world/issues/91)
**Data:** 2026-12-14
**Estado:** A1 e A2 feitos em 16/12 ([o que mudou do plano](#entregue-a1-e-a2-1612)); o resto é plano. **FICHA-12 aprovada pela dona em 14/12** (abaixo): a CA passa a ser calculada, num PR próprio, com valor manual explícito. Feito no código de 14/12 (`feat/homebrew-magias`); decisões do Claude a conferir.
**Liga:** [homebrew-gap-analysis.md](homebrew-gap-analysis.md) (decisão 4: sem armadura no recorte), [mapa de classes](../class-sheet-map.md#decisões) (FICHA-12: CA, preencher ou só dica?).

## Resposta curta

Armadura homebrew correta ainda não dá: em 14/12 nada no código calculava a CA a partir dos itens, e os dados do SRD nem dizem se uma armadura é leve, média ou pesada. A FICHA-12 foi decidida (calcular, com manual explícito), e a peça que falta é a mesma de antes: um cálculo da CA pelos itens equipados.

## Como era em 14/12

- **A CA é um número que a pessoa digita** (`ac` em `shared/systems/dnd5e/types.ts`, 10 por padrão), editado em `CombatStatsSection.tsx`. Nenhum código calcula CA; Defesa sem Armadura e Armadura Arcana existem só no texto do mapa de classes.
- **Equipar armadura não muda número nenhum.** `equipped` só gera as ações das armas e entra nas rolagens.
- **Dados do SRD** (`item.schema.ts`): categoria `armor` ou `shield`; `ac`, `strength` e `stealthDisadvantage` opcionais. **Sem leve/média/pesada e sem limite de Destreza** nas duas edições. `ac` é a CA base na armadura e o bônus no escudo (`shield` tem `ac: 2`). A armadura mágica +1/+2/+3 tem só raridade e `appliesTo`: o +N está só no nome. No 5.2 várias armaduras mágicas (Placas Anãs, Cota Élfica…) não têm `ac` própria.
- **Proficiência em armadura** é guardada por tipo (`ARMOR_IDS = light, medium, heavy, shield`, em `proficiencies.ts`); sem o tipo no item, o app não confere a proficiência como faz com armas (`isProficientWith`).
- **O homebrew** só aceita `weapon` e `gear`; `toHomebrewItemDto` fixa `ac: null`.

## O primeiro passo, que não depende da dona

Um cálculo puro e uma tabela, que **não escrevem nem mostram nada** (o mesmo padrão de `weapon-bases.ts`):

1. `shared/systems/dnd5e/armor-bases.ts`: a tabela `ARMORS` (`id → { type, base? }`) de toda armadura do SRD e das variantes mágicas, e o limite de Destreza por tipo (leve sem limite, média 2, pesada 0; igual em 2014 e 2024, a conferir no PDF de cada SRD no marco A1). Um teste falha se uma armadura com `ac` (ou variante) de qualquer edição ficar fora.
2. `ItemDto.armorType`, preenchido pela tabela no catálogo (o par do `weaponCategory`).
3. `shared/systems/dnd5e/armor-class.ts`: `suggestArmorClass({ equipped, attributes, edition })` → valor e partes (base, Destreza limitada, escudo), resolvendo variantes pela base; `null` quando não dá para decidir (duas armaduras equipadas, item desconhecido). Testes de unidade e de propriedade.

Ele não muda valor salvo, tela nem schema: é a base da A4.

## Marcos, do menor ao maior

| Marco | O quê                                                                               | Depende de    | Muda a tela? |
| ----- | ----------------------------------------------------------------------------------- | ------------- | ------------ |
| A1    | Tabela `ARMORS` e `armorType` no item do SRD                                        | nada          | não          |
| A2    | `suggestArmorClass` puro (base, Destreza limitada, escudo, variantes)               | A1            | não          |
| A3    | Proficiência em armadura conferida pelo tipo (aviso, como a arma sem proficiência)  | A1            | aviso só     |
| A4    | A CA calculada na ficha, com valor manual explícito e volta ao calculado (FICHA-12) | A2            | sim          |
| A5    | Armadura e escudo homebrew (categoria, bloco `armor`, formulário)                   | A2, A4        | sim          |
| A6    | Fórmulas de classe, +N mágico, Armadura Arcana                                      | A4 e decisões | sim          |

## Testes que cada marco pede

- **A1:** toda armadura com `ac` (ou variante pela `appliesTo`) das duas edições está na tabela; tipo e limite conferidos no PDF (Couro 11 leve, Peitoral 14 média, Placas 18 pesada; o escudo +2).
- **A2:** unidade e propriedade: leve soma toda a Destreza; média no máximo +2; pesada nada; escudo +2 por cima; Destreza negativa reduz também na leve; duas armaduras ou item desconhecido dão `null`; 2014 e 2024 dão o mesmo para as mesmas peças; variante mágica do 5.2 sem `ac` usa a base. _(Entregue diferente: veja [A1 e A2](#entregue-a1-e-a2-1612).)_
- **A3:** armadura sem proficiência avisa nas duas edições; escudo sem proficiência também.
- **A4:** toda ficha existente fica com o número digitado como valor manual (a CA de ninguém muda no deploy); sem manual, a CA é a calculada; voltar ao calculado apaga só o manual; a tela diz qual dos dois vale.
- **A5:** o schema recusa CA fora de faixa e tipo inventado; o item homebrew equipado entra no `suggestArmorClass` como o do SRD; a armadura homebrew estragada (`homebrew.invalid`) fica de fora do cálculo e diz por quê, como a arma e a magia.
- **Regressão:** a CA digitada de toda ficha existente não muda sozinha em nenhum marco antes da A4.

## FICHA-12: o que a dona decidiu (14/12)

1. **A CA é calculada sozinha**, num PR próprio, a partir do que está equipado: armadura, escudo, limite de Destreza por tipo, diferenças entre 2014 e 2024 e as mecânicas que a ficha já tem.
2. **Um valor manual explícito vence o calculado**, e a tela mostra qual dos dois está valendo, com um jeito de voltar ao calculado (o mesmo padrão da FICHA-11 para o ataque e a CD de magia).
3. **Proficiência segue a regra da edição, e não muda a CA por conta própria.** A conferir no PDF de cada SRD antes do marco A3: em 2014, armadura sem proficiência dá desvantagem e impede conjurar, sem mudar a CA; em 2024 vale o mesmo para a armadura, mas o escudo sem treino não soma o bônus. Só o que o livro diz entra no cálculo.
4. **A armadura homebrew usa o mesmo cálculo** (marco A5), sem caminho próprio.

O que muda nos marcos: a A4 deixa de esperar decisão (é "calculado, com manual explícito"); a A3 passa a ter efeito na CA só no caso do escudo de 2024, se o PDF confirmar.

**Migração da CA existente:** toda ficha tem hoje um número digitado. Ao ligar o cálculo, esse número vira o valor manual (nada muda sozinho para ninguém); quem quiser o calculado escolhe voltar a ele. Um teste confere que nenhuma ficha existente muda de CA no deploy.

**Respondido pela dona em 16/12** ([decisões](2026-12-16-decisoes-da-dona.md)): as fórmulas de classe são as que o SRD da edição confirma, uma base por vez (AC-F); a Armadura Arcana e parecidas ficam no valor manual (AC-E); a armadura base e o bônus mágico viram dados (AC-M). O resto abaixo continua em aberto.

**Ainda em aberto, para o PR da A4** (perguntas, não bloqueios): que fórmulas de classe entram (Defesa sem Armadura do bárbaro e do monge, Resiliência Dracônica, o estilo de luta Defesa); como fica a Armadura Arcana sem "magia ativa"; onde o +N mágico de armaduras e escudos entra nos dados (hoje só no nome).

## Depois: a armadura homebrew

Uma mudança em `homebrew-item.ts` e `dnd5e-homebrew-items.ts`, com testes: `category: 'armor' | 'shield'` e um bloco `armor: { type, ac, strength?, stealthDisadvantage? }` (escudo: só o bônus), passado pelo DTO. Cada valor alimenta o `suggestArmorClass` e a conferência de proficiência; nenhum é enfeite.

## Decisão do Claude

Não comecei o primeiro passo nesta noite: a prioridade era fechar a verificação dos PRs do homebrew e a #400, e o passo não entrega nada à pessoa sozinho. Ele é pequeno (uma tabela, um cálculo, testes) e pode entrar num PR próprio a qualquer momento.

## Entregue: A1 e A2 (16/12)

`armor-bases.ts`, `ItemDto.armorType` e `armor-class.ts`. Nada na tela nem no banco mudou, e a CA da ficha continua a digitada.

- **Conferido nos PDFs:** a tabela de armaduras é a mesma no SRD 5.1 (p. 63-64) e no 5.2.1 (p. 92). Em 2024 o escudo só soma para quem tem treino; em 2014 a falta de proficiência não muda a CA. Por isso `suggestArmorClass` recebe `shieldTraining`.
- **No lugar de `null`, o motivo.** Sem resposta, o resultado diz por quê (`several-armors`, `several-shields`, `unknown-armor`) e quais itens, para a A4 poder explicar.
- **Variante sem `ac` não usa uma base adivinhada.** As Placas Anãs de 2024 podem ser meia armadura ou placas, e a Armadura +1 pode ser qualquer uma: o item não diz qual, então a CA fica desconhecida. Perguntar a armadura base à pessoa fica para a A4 ou a A6.
- **O que existe e não é somado sai com nome** (`notCounted`): o bônus mágico da armadura e do escudo (a maioria pede sintonização, que a ficha não guarda), a Defesa sem Armadura, a Resiliência Dracônica, o Cajado do Poder e o escudo sem treino em 2024. Ainda não aparecem (A6): o que a ficha não equipa (Anel de Proteção), o estilo de luta Defesa e a arma Defensora, que divide o bônus a cada turno.
- **Para quem for fazer a A4:** um item equipado que saiu do catálogo não chega ao cálculo, então a tela precisa avisar.
