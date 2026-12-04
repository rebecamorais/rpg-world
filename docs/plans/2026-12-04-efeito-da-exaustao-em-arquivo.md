# Efeito da Exaustão em arquivo (#284, parte 1)

> **Para agentes:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Estado:** parte 1 entregue (#356). Só os dados; a ficha e o combate ficam para o fim, depois de todo o conteúdo do SRD estar em arquivo (decisão da Rebeca, 30/11).

**Objetivo:** dizer em `content/` o que cada nível de Exaustão faz, nas duas edições, para que a ficha e o combate possam aplicar o efeito depois. Hoje o `conditions.json` só tem `maxLevel: 6`; o efeito está apenas no texto em inglês.

**Arquitetura:** um campo novo, `exhaustion`, no dado da condição (`condition.schema.ts`), só na Exaustão. Dois modelos, um por edição:

| Fonte   | Modelo      | Dado                                                                                                                    |
| ------- | ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| SRD 5.1 | `table`     | `levels[n]` são os efeitos ganhos no nível n + 1; a criatura sofre o do nível atual e os de todos os anteriores         |
| SRD 5.2 | `per-level` | `d20TestPenalty: 2` (o d20 cai 2 × nível), `speedPenaltyFt: 5` (o deslocamento cai 5 pés × nível), `deathAt: 6` (morte) |

O importador (`scripts/content/5etools-conditions.ts`) escreve o efeito pelo livro da condição (`PHB` ou `XPHB`), porque o 5etools só tem o texto. Ele para numa Exaustão de livro que não conhece.

**Tecnologia:** TypeScript, zod, vitest. Fonte: `conditionsdiseases.json` do 5etools fixado (v2.38.0), conferido nos PDFs oficiais: [SRD 5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf) e [SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

## Conferência nos PDFs (04/12)

Texto extraído com `pypdf`.

- **SRD 5.1, p. 358 ("Exhaustion"):** tabela _Level | Effect_: 1 desvantagem em testes de atributo; 2 deslocamento pela metade; 3 desvantagem em jogadas de ataque e salvaguardas; 4 PV máximo pela metade; 5 deslocamento 0; 6 morte. "A creature suffers the effect of its current level of exhaustion as well as all lower levels."
- **SRD 5.2.1, p. 181 ("Exhaustion [Condition]"):** "You die if your Exhaustion level is 6"; "the roll is reduced by 2 times your Exhaustion level" em todo D20 Test; "Your Speed is reduced by a number of feet equal to 5 times your Exhaustion level".

Os dois batem com o texto em inglês que já está em `i18n/en/conditions.json`.

## Decisões

Do Claude (conferir):

1. **Efeito como dado, não como função.** A conta (somar os efeitos dos níveis de 2014, multiplicar a penalidade de 2024) fica para a fase da ficha, em `shared/systems/dnd5e/`, onde ela vai ser usada. Nada lê o campo novo ainda.
2. **2014 guarda o efeito de cada nível, não o acumulado.** É como a tabela do SRD; a regra "sofre também os níveis anteriores" está no comentário do schema e no texto.
3. **Nomes dos efeitos em inglês e kebab-case** (`ability-check-disadvantage`, `speed-halved`, `attack-disadvantage`, `saving-throw-disadvantage`, `hp-max-halved`, `speed-zero`, `death`). O nível 3 vira dois efeitos (ataque e salvaguarda), porque a ficha vai aplicá-los em lugares diferentes.
4. **2024 em pés**, como no SRD (5 pés por nível). A conversão para metros, se a ficha mostrar metros, fica na ficha.
5. **O schema recusa `exhaustion` numa condição sem `maxLevel`.** Só a Exaustão tem níveis.
6. **Sem texto novo.** O nome e a descrição continuam os de hoje; a tradução do efeito, quando a ficha mostrar, vem pelo `messages` e pelo Weblate.

## Fora deste PR

- Aplicar o efeito na ficha (testes, ataques, salvaguardas, deslocamento, PV máximo) e no combate da mesa. Fica para a fase da ficha.
- Recuperar Exaustão no descanso longo (2014 pede comida e bebida). É regra de descanso, não dado da condição.

## Tarefas

- [x] Teste do schema: aceita os dois modelos, recusa tabela sem 6 níveis, nível sem efeito, efeito desconhecido, penalidade zero, morte acima de 6, e `exhaustion` em condição sem nível.
- [x] Teste do importador: 2024 por nível, 2014 pela tabela, para em livro desconhecido.
- [x] Schema (`exhaustionEffectSchema`, `exhaustionRulesSchema`, campo `exhaustion`).
- [x] Importador com o efeito por livro, conferido nos PDFs.
- [x] `npm run content:conditions`, `content:index` e `content:notice`; só a linha da Exaustão muda nos dois `conditions.json`.
- [x] Typecheck e suíte de unitários.
- [x] Plano e linha no `docs/INDEX.md`.
