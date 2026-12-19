# Dados de magia estruturados: ataque, dano, cura, salvaguarda e escala

**Issue:** [#400](https://github.com/rebecamorais/rpg-world/issues/400) (o que falta depois da primeira fatia)
**Data:** 2026-12-14
**Estado:** M1 a M4 entregues em 16/12 (só dados, nada na tela): veja [Entregue](#entregue-m1-a-m4-1612). M6 feita em 17/12: veja [o formulário do homebrew](#entregue-m6-o-formulário-do-homebrew-1712). Falta a M5. Pedido pela dona na R401 (aprovada em 14/12). Decisões do Claude a conferir.
**Liga:** [magias-na-batalha.md](2026-12-14-magias-na-batalha.md) (a primeira fatia: só o ataque de magia), [homebrew-magias.md](2026-12-13-homebrew-magias.md) (M1: SRD e homebrew pelo mesmo caminho), [desenho de rolagens](../superpowers/specs/2026-12-05-rolagens-design.md).

## Por que

A Batalha rola o ataque de magia, mas não o dano, a cura, a salvaguarda nem a escala por espaço ou por nível, porque os dados não têm isso: está só no texto. O app não tira regra executável de texto (nem por IA na hora de rolar, nem por script de quem cria homebrew). Este plano põe a mecânica nos dados, igual para o SRD e para o homebrew.

## O que os dados têm hoje (conferido em 14/12)

| Campo                                                                                                           | SRD 5.1 (319 magias)                                                      | SRD 5.2 (339)  | Homebrew |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------- | -------- |
| Nível, escola, classes, tempo, alcance, componentes, duração, concentração, ritual                              | sim                                                                       | sim            | sim      |
| `damageType` (um tipo só)                                                                                       | 73 magias                                                                 | 86 magias      | sim      |
| `spellCategory`                                                                                                 | `utility`, `buff`, `control` (nenhuma `damage`: Bola de Fogo é `utility`) | idem           | —        |
| `isScaling`                                                                                                     | sempre `false`                                                            | sempre `false` | —        |
| Dado de dano ou cura, salvaguarda (atributo e efeito no sucesso), ataque (corpo a corpo ou à distância), escala | **não**                                                                   | **não**        | **não**  |

O importador (`scripts/content/5etools-spells.ts`) lê do 5etools só `damageInflict` para o tipo. O 5etools tem mais (as marcas `{@damage}`, `{@dice}` e `{@scaledamage}` no texto e campos como o ataque, a salvaguarda e a escala dos truques), mas o projeto não usa nenhum deles ainda: **cada campo precisa ser conferido na versão fixada** (`scripts/content/5etools-source.ts`) antes de ser lido.

## Fonte e licença

- **Valores:** os PDFs do SRD 5.1 e do SRD 5.2.1, os dois CC BY 4.0, com as atribuições que o `NOTICE.md` já tem. Nenhum número de livro pago, nem de errata fora do SRD.
- **O 5etools ajuda a extrair** (dados sob MIT, só entradas marcadas como SRD, como hoje), mas **o PDF manda**: um número que o 5etools dá diferente do PDF entra pela correção do PDF (`SRD_FIXES`, o padrão dos outros importadores).
- **Conferência:** cada magia com mecânica nova é conferida no PDF da edição, como as tabelas de classe (#237). O PR registra quantas foram conferidas e quais ficaram de fora e por quê.

## Uma representação para o SRD e o homebrew

> O rascunho abaixo é o de 14/12. O schema que valeu está em [Entregue](#entregue-m1-a-m4-1612).

Um bloco opcional `mechanics` no `SpellData` (`shared/systems/dnd5e/content/spell.schema.ts`) e o **mesmo** schema no homebrew (`shared/systems/dnd5e/homebrew/homebrew-spell.ts`). Rascunho, a acertar no PR:

```ts
mechanics?: {
  attack?: 'melee' | 'ranged';
  save?: { ability: Ability; onSuccess: 'half' | 'none' | 'other' };
  effects: Array<{
    kind: 'damage' | 'healing';
    dice: string;              // fórmula fechada do motor (`shared/dice/`), ex. '8d6'
    damageType?: DamageType;   // obrigatório em 'damage'
    addAbility?: boolean;      // soma o atributo de conjuração (Curar Ferimentos)
  }>;
  scaling?:
    | { by: 'slot'; perLevel: string }                 // '+1d6 por nível acima do da magia'
    | { by: 'character'; at: Record<5 | 11 | 17, string> }; // truques
}
```

- **Sem `mechanics`, a magia continua como hoje:** texto, e no máximo o ataque de magia. Nada de inferir.
- **O que não cabe fica fora, de propósito:** escolha de tipo (Orbe Cromático), vários alvos com dados separados (Mísseis Mágicos: o dano entra, a distribuição não), áreas e alvos, condições, efeitos que duram e rolam de novo a cada turno, dano que depende de outra coisa (Destruição). Uma lista no PR diz quais magias ficaram de fora e por quê.
- **O homebrew valida igual:** a mesma fórmula fechada, os mesmos limites; um bloco estragado não rola e mostra o aviso que já existe (`homebrew.invalid`).

## Diferenças entre edições

As duas edições são dados separados (`srd-5.1`, `srd-5.2`), então cada magia tem os números da sua. Exemplos para conferir no PDF, não para copiar daqui: Curar Ferimentos e Palavra Curativa mudaram os dados de 2014 para 2024; os truques escalam nos mesmos níveis de personagem (5, 11, 17) nas duas. Nenhuma regra de edição entra no código da rolagem: está nos dados.

## Marcos

| Marco | O quê                                                                                                                                                    | Muda a tela? |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| M1    | Schema `mechanics` (SRD e homebrew) com testes do schema; nenhum dado ainda                                                                              | não          |
| M2    | Importador lê ataque e salvaguarda de um lote conferido; uma catraca de cobertura (o número só sobe)                                                     | não          |
| M3    | Dano e cura com dado, conferidos no PDF, nas duas edições                                                                                                | não          |
| M4    | Escala (espaço e truque)                                                                                                                                 | não          |
| M5    | Batalha: `spell:<chave>:damage` e `:healing` pela rota, CD por magia com o atributo da salvaguarda, nível do espaço escolhido na hora (sem gastar: R400) | sim          |
| M6    | Formulário do homebrew com os mesmos campos                                                                                                              | sim          |

Gastar o espaço é outra coisa (R400): só numa conjuração explícita, atômica no servidor, depois.

## Testes

- Schema: fórmula fora da gramática, tipo de dano inventado, escala com nível fora de 5, 11 e 17 são recusados, no SRD e no homebrew.
- Dados: toda magia com `mechanics` tem a fórmula válida no motor; a catraca de cobertura; amostra conferida no PDF fixada num teste (Bola de Fogo 8d6 fogo, salvaguarda de Destreza, metade no sucesso, +1d6 por espaço acima do 3º, nas duas edições se o PDF confirmar).
- Rolagem: servidor e navegador pela mesma função (como o ataque hoje); o dano escalado pelo espaço escolhido; truque pelo nível do personagem; crítico dobra só os dados do ataque de magia que acertou crítico.
- Homebrew: o mesmo bloco rola igual ao SRD; o estragado é recusado.

## Decisões do Claude

1. Um bloco opcional e cobertura parcial, em vez de esperar todas as magias: o que não tem `mechanics` continua como hoje.
2. O PDF manda sobre o 5etools, como nos outros importadores.
3. A escala do truque é pelo nível do personagem, não pelo da classe, como dizem os dois SRDs (conferir no PDF no M4).

## Decisões para a dona

Nenhuma para começar. Antes do M5: o que a Batalha mostra quando a magia não tem `mechanics` (hoje: só o ataque, se for de ataque).

## Entregue: M1 a M4 (16/12)

**English summary:** the `mechanics` block exists for SRD and homebrew spells with one schema, filled in for 95 of 319 spells (SRD 5.1) and 118 of 339 (SRD 5.2.1). Every block was compared with the spell's own entry in the official PDF; every other spell whose text has a roll is listed with the reason it has no block. Nothing on screen or in the API changed.

### O schema que valeu

`shared/systems/dnd5e/content/spell-mechanics.schema.ts`, usado por `spellDataSchema` e por `homebrewSpellInputSchema`. O que mudou do rascunho, e a magia que pediu:

| Mudança                                                                                                                        | Por quê                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| A escala é de cada linha, não da magia                                                                                         | Tempestade Glacial: só o dano de concussão cresce                                                             |
| `every: 1 \| 2` na escala por espaço                                                                                           | Arma Espiritual de 2014: +1d8 a cada dois níveis                                                              |
| `formula` no lugar de `dice`: dados e números somados, sem tag nem `-`                                                         | Cura Completa: 70, +10 por nível                                                                              |
| `projectiles`: quantos dardos, raios ou feixes, com escala própria                                                             | Mísseis Mágicos, Raio Ardente, Raio Místico. Quem cada um acerta continua fora                                |
| `repeats`: o mesmo ataque ou a mesma salvaguarda se repete depois                                                              | Arma Espiritual, Convocar Relâmpagos, Raio Lunar de 2024                                                      |
| `partial`: o dano ou a cura que o bloco **não** tem (`later-effect`, `conditional-effect`, `derived-healing`, `upcast-choice`) | Flecha Ácida (2d4 no turno seguinte), Coluna de Chamas de 2014 (o espaço maior soma a um dos dois, à escolha) |
| Ataque **ou** salvaguarda, nunca os dois                                                                                       | Uma magia com as duas rolagens (Ice Knife) fica fora                                                          |

O bloco fala só do momento da conjuração. Alvos, áreas, condições e durações continuam no texto, e não contam como `partial`, que fala só de dano e cura: PV temporários (Polimorfia de 2024), PV máximo menor (Moléstia) e penalidade em outras rolagens (Raio do Enfraquecimento) também ficam só no texto. Um bloco sem linhas (`effects: []`) diz só que ataque ou salvaguarda a magia pede (Imobilizar Pessoa).

### Cobertura

| Estado                                                         | SRD 5.1 (319) | SRD 5.2.1 (339) |
| -------------------------------------------------------------- | ------------- | --------------- |
| Com `mechanics`                                                | 95            | 118             |
| · com linha de dano ou cura                                    | 53            | 67              |
| · só ataque ou salvaguarda                                     | 42            | 51              |
| · com `partial` (falta dano ou cura, e o bloco diz por quê)    | 15            | 18              |
| Sem nada a rolar: texto sem nenhum sinal de rolagem            | 107           | 102             |
| Sem nada a rolar: o texto só fala de dano ou de PV (`mention`) | 35            | 37              |
| Fora, com motivo                                               | 82            | 82              |

Os motivos de quem ficou fora (`content/dnd5e/spell-mechanics-coverage.json`, com a lista por magia):

| Motivo                                                            | 5.1 | 5.2.1 |
| ----------------------------------------------------------------- | --- | ----- |
| `ongoing`: só rola depois da conjuração (turno, área, gatilho)    | 31  | 31    |
| `attack-rider`: soma a outro ataque ou muda a arma                | 6   | 11    |
| `conditional`: só rola se algo acontecer                          | 10  | 10    |
| `other-dice`: os dados são de outra coisa (bônus, tabela, turnos) | 7   | 7     |
| `summon`: os números são da ficha do que a magia chama            | 10  | 5     |
| `several-options`: efeitos à escolha, cada um com os seus números | 4   | 5     |
| `two-rolls`: duas rolagens que decidem coisas diferentes          | 5   | 2     |
| `temporary-hit-points`                                            | 3   | 4     |
| `pool`: um total de PV a repartir ou comparar                     | 3   | 1     |
| `hit-point-maximum`                                               | 2   | 2     |
| `choice-of-type`: o tipo de dano é escolha                        | 0   | 2     |
| `caster-save`: quem conjura faz a salvaguarda                     | 1   | 1     |
| `all-hit-points`: recupera todos os PV                            | 0   | 1     |

Quando mais de um motivo serve, vale um só: Glifo de Proteção é `ongoing`, embora o tipo de dano também seja escolha.

### Como foi conferido

1. **Importação** (`npm run content:spells`): o texto do 5etools fixado é lido pelas frases que os dois SRDs repetem, e comparado com as marcas do próprio 5etools (`spellAttack`, `savingThrow`, `damageInflict`, `scaledamage`, `scalingLevelDice`). Se não batem, para. Todo dado do texto precisa estar no bloco, ou o bloco precisa dizer que falta algo.
2. **PDF** (`npm run content:check-spells -- <texto 5.1> <texto 5.2.1>`): a mesma leitura sobre a entrada da magia no PDF tem de dar o mesmo bloco. As 213 passaram, e o arquivo de cobertura guarda a página e uma marca do bloco. Um bloco mudado depois é recusado pelo teste até nova conferência.
3. **À mão:** os 213 blocos foram lidos ao lado do texto do PDF por quem implementou (o Claude). Foi essa leitura que achou dois erros que a comparação automática não pega, porque a mesma leitura errava nos dois textos: o "metade" da Tempestade da Vingança era do raio de um turno posterior, e a Muralha de Gelo cresce 2d6, não 1d6. O que a frase não diz (repete, falta número, o que o sucesso faz) está em `scripts/content/spell-mechanics-review.ts`.
4. **Amostra fixa em teste:** 12 magias em cada edição, com a página (`content/dnd5e/spell-mechanics.unit.test.ts`).

Nenhum número do 5etools diferia do PDF, então não houve `SRD_FIXES` de mecânica. Duas marcas dele estavam erradas e o texto certo: falta o ataque de Invocar Feérico (5.2.1 p. 118), e a base da escala da Tempestade Glacial ainda é a de 2014 (5.2.1 p. 141).

**Truques:** os 5, 11 e 17 são os mesmos nas duas edições. O 5.2.1 diz que é o nível total do personagem (p. 25); o 5.1 só diz "when you reach 5th level" em cada truque, e lemos como o nível do personagem, porque é assim que ele chama a soma das classes.

### O que não mudou

- **Tela e API:** a lista, a busca e a ficha recebem o mesmo que antes. `spells.json` cresce cerca de 10%, só no servidor.
- **Homebrew:** o servidor aceita `mechanics`, e o formulário o ganhou na M6. Uma edição que não fala do bloco guarda o que está salvo (uma aba antiga não o apaga), a não ser que o novo nível da magia não sirva mais para ele. Entradas antigas, sem o bloco, continuam iguais; um bloco estragado marca a magia como inválida, como os outros campos.
- **Sem migração** e sem gasto de espaço (R400).

### Para a M5 e a M6

- **M5:** `resolveSpellMechanics` dá as fórmulas do espaço ou do nível; o atributo entra à parte (`addAbility`). A tela precisa mostrar `partial` (falta dano ou cura no bloco), deixar o texto sempre à mão, mesmo sem `partial`, e não tratar `repeats` como um dano só. O ataque por magia pode passar a sair do `attack` do bloco, nas magias que o têm. O DTO decide então o que servir.
- **M6:** feita, veja [abaixo](#entregue-m6-o-formulário-do-homebrew-1712).

### Achado fora do escopo

O texto em inglês **servido** de algumas magias de 2014 não é o do PDF (a primeira fonte do 5.1 era outra). Duas atrapalham a leitura da mecânica: Imobilizar Monstro ("make a saving throw of Wisdom") e Despedaçar ("for each level of higher spell slot 2"). Os blocos delas vêm do PDF. Uma comparação simples aponta umas 59 magias com alguma diferença, muitas só de uma palavra. Corrigir mexe nas traduções e pede um PR próprio.

## Entregue: M6, o formulário do homebrew (17/12)

**English summary:** the homebrew spell form has an optional Mechanics section: attack or save, damage and healing lines, growth, and projectiles. An edit says `null` to take the block out; an edit that doesn't mention it (an old tab) keeps it. The library and the open spell card show a one-line summary. Nothing rolls yet (M5).

### O que o formulário tem

Uma seção **Mecânica** no fim, fechada até a pessoa pedir. Cada campo só aparece quando a escolha anterior precisa dele:

- **Ataque ou salvaguarda**, um ou outro, numa lista só. A salvaguarda pede o atributo e o que acontece se passar; os dois começam em "Escolha…", porque um padrão seria uma regra que ninguém escreveu.
- **Até 4 linhas de dano ou cura**: dados, tipo, modificador do atributo e crescimento. O tipo de uma linha nova começa no tipo de dano do cartão, se já houver um. **Nada é lido da descrição.**
- **Crescimento** pelo espaço (a cada 1 ou 2 níveis) nas magias de nível, ou nos níveis 5, 11 e 17 nos truques.
- **Dardos, raios ou feixes**, atrás de uma caixa: magias próprias parecidas com Mísseis Mágicos e Raio Místico são comuns, e somar os dados numa linha só diria outra coisa (cada raio faz o seu ataque).

**O que ele não edita:** `repeats` e `partial`. Quando a magia os tem, o formulário diz isso em texto e os devolve como vieram. Um teste passa os 213 blocos do SRD pelo formulário e confere que nenhum perde nada.

### Contrato da edição

| `mechanics` no pedido | Efeito                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| ausente               | Não mexe (aba antiga): guarda o bloco salvo, a não ser que o novo nível não sirva mais para ele, como na M1 |
| `null`                | Tira o bloco. Ao criar, é o mesmo que não mandar. Nunca é gravado: a magia fica igual às de antes do campo  |
| um bloco              | Troca pelo que veio                                                                                         |

O formulário novo sempre manda um bloco ou `null`. Uma versão velha é recusada com 409 nos três casos, e uma contradição com 400 (`app/api/homebrew/spells/[id]/route.integration.test.ts`).

### Trocar o nível, e dados estragados

- De magia de nível para truque, ou o contrário, o crescimento escrito **continua no campo**, marcado na hora como errado, com um aviso também ao lado do nível. A magia só salva quando a pessoa escolhe outro crescimento ou nenhum; voltar ao nível antigo deixa tudo como estava.
- **Estragado:** uma entrada que não passa no schema **nunca** é servida com `mechanics`, em nenhum caminho de leitura (biblioteca, busca, ficha da dona, ficha pelo mestre): uma linha perdida faria a magia rolar um número errado. O que dá para ler do bloco vai à parte, só para o formulário (`homebrew.salvagedMechanics`), e `homebrew.mechanicsLost` diz que algo salvo não deu para ler. O formulário abre com essas partes, avisa que o resto sai ao salvar, e o resumo não aparece.
- **Para a M5:** rolar só do `mechanics` servido, que é sempre um bloco validado de uma entrada válida; nunca de `salvagedMechanics`.

### Onde aparece

Uma linha na lista do Homebrew e no cartão aberto da magia (ficha e busca): "Salvaguarda de Destreza, metade se passar · Dano Fogo: 8d6 (+1d6 por nível de espaço acima do 3)". Quem já podia ler a magia lê a linha, inclusive o mestre pela ficha. As magias do SRD ainda não a têm, porque a API não serve a mecânica delas (a M5 decide).

O aviso de conflito diz qual parte mudou: ataque ou salvaguarda, dano e cura, dardos, ou o resto.

Sem migração.

### O tipo de dano da magia concorda com a mecânica

O `damageType` de cima de cada magia (o filtro de dano usa) vem do 5.1 curado e não era conferido com o bloco. Sete discordavam do texto do SRD: Tempestade de Vingança e Muralha de Vento nas duas edições (tinham `null` e causam dano de trovão e de concussão), Invocar Feérico e Contágio de 2024 (psíquico e necrótico) e Raio do Enfraquecimento de 2014 (tinha `force`, mas a magia não causa dano). O importador agora fixa o tipo pela primeira linha de dano do bloco quando o tipo curado não é de nenhuma delas (`mainDamageType`, em `scripts/content/5etools-spells.ts`) e tem uma lista curta de magias sem tipo; o `spell-mechanics.unit.test.ts` falha se um arquivo voltar a discordar. Magia com dano só depois ou condicional (sem linha de dano, com `partial`) mantém o tipo curado.
