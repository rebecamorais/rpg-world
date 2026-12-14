# Dados de magia estruturados: ataque, dano, cura, salvaguarda e escala

**Issue:** [#400](https://github.com/rebecamorais/rpg-world/issues/400) (o que falta depois da primeira fatia)
**Data:** 2026-12-14
**Estado:** só plano, pedido pela dona na R401 (aprovada em 14/12). Nada implementado; não entra nos PRs abertos (#412, #415, #417, #418). Decisões do Claude a conferir.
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
