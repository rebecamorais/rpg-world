import { describe, expect, it } from 'vitest';

import { validate } from '../../validation/validate';
import { type SegmentKind, rpgworldProfile } from './profile';

/*
 * Errors planted by hand on good translations (PoC 4). For what the validator declares to guarantee
 * (tags, ICU, numbers and dice, supported units, cut answers, echo, refusal, approved glossary) every
 * planted case must be barred. Heuristics only need 28 of 30 in aggregate.
 */

// Rules text in the style of SRD 5.2 (many tags), and a good translation of it.
const RULES_EN =
  'Each creature in a 20-foot-radius {@variantrule Sphere [Area of Effect]|XPHB|Sphere} centered on a point within range must make a {@dc 15} Dexterity saving throw. On a failed save, a creature takes {@damage 8d6} fire damage and has the {@condition Prone|XPHB} condition. Roll a d20 for each creature; on a 10 or higher it is pushed 10 feet away. The fire lasts for 1 minute.';
const RULES_PT =
  'Cada criatura em uma {@variantrule Sphere [Area of Effect]|XPHB|Esfera} de 6 metros de raio centrada em um ponto dentro do alcance deve fazer uma salvaguarda de Destreza {@dc 15|CD 15}. Se falhar, a criatura sofre {@damage 8d6} de dano ígneo e fica na condição {@condition Prone|XPHB|Caído}. Role um d20 para cada criatura; com 10 ou mais, ela é empurrada 3 metros para longe. O fogo dura 1 minuto.';

// Real messages from messages/en.json and messages/pt.json.
const UI = {
  plural: [
    '{count, plural, one {# spell} other {# spells}}',
    '{count, plural, one {# magia} other {# magias}}',
  ],
  select: [
    '{name} returns: {amount, select, all {all} other {{amount}}}',
    '{name} volta: {amount, select, all {todos} other {{amount}}}',
  ],
  tag: ['To confirm, type: <bold>{text}</bold>', 'Para confirmar, digite: <bold>{text}</bold>'],
  nested: [
    "Changed somewhere else: {count, plural, one {it's now # {coin}} other {it's now # {coin}}}. What you typed was not saved.",
    'Mudou em outro lugar: {count, plural, one {agora é # {coin}} other {agora são # {coin}}}. O valor digitado não foi salvo.',
  ],
} as const;

const run = (kind: SegmentKind, source: string, target: string, finishReason?: string) =>
  validate({ source, target, finishReason }, rpgworldProfile(kind));
const errorChecks = (kind: SegmentKind, source: string, target: string, finishReason?: string) =>
  run(kind, source, target, finishReason)
    .issues.filter((i) => i.severity === 'error')
    .map((i) => i.check);

type Plant = [name: string, target: string, check: string, finishReason?: string];
const rules = (from: string, to: string) => {
  if (!RULES_PT.includes(from)) throw new Error(`plant: "${from}" is not in the base`);
  return RULES_PT.replace(from, to);
};

describe('the base translations pass', () => {
  it('rules', () => expect(errorChecks('rules', RULES_EN, RULES_PT)).toEqual([]));
  it.each(Object.entries(UI))('ui %s', (_, [en, pt]) =>
    expect(errorChecks('ui', en, pt)).toEqual([]),
  );
});

const DECLARED: Record<string, Plant[]> = {
  tags: [
    [
      'identifier translated',
      rules('{@condition Prone|XPHB|Caído}', '{@condition Caído|XPHB|Caído}'),
      'tags',
    ],
    ['tag removed', rules('{@condition Prone|XPHB|Caído}', 'caída'), 'tags'],
    [
      'tag invented',
      rules('salvaguarda de Destreza', 'salvaguarda de Destreza {@saving throw}'),
      'tags',
    ],
    ['tag type changed', rules('{@condition Prone', '{@status Prone'), 'tags'],
    ['dice inside a tag changed', rules('{@damage 8d6}', '{@damage 6d8}'), 'tags'],
    ['DC inside a tag changed', rules('{@dc 15|CD 15}', '{@dc 13|CD 13}'), 'tags'],
    [
      'tag left open',
      rules('{@condition Prone|XPHB|Caído}', '{@condition Prone|XPHB|Caído'),
      'markup',
    ],
    ['tag repeated', rules('Caído}', 'Caído} {@condition Prone|XPHB|caída}'), 'tags'],
  ],
  icu: [
    [
      'argument renamed ({coin} → {moeda})',
      UI.nested[1].replace('# {coin}}', '# {moeda}}'),
      'icu-structure',
    ],
    ['argument removed', UI.select[1].replace('{name} ', ''), 'icu-structure'],
    ['argument type changed', UI.plural[1].replace('plural', 'select'), 'icu-structure'],
    ['plural key translated', UI.plural[1].replace('one {', 'um {'), 'icu-structure'],
    ['select key translated', UI.select[1].replace('all {', 'todos {'), 'icu-structure'],
    ['tag removed', UI.tag[1].replace('<bold>{text}</bold>', '{text}'), 'icu-structure'],
    ['tag renamed', UI.tag[1].replace(/bold>/g, 'b>'), 'icu-structure'],
    [
      'count lost in other',
      UI.plural[1].replace('other {# magias}', 'other {magias}'),
      'icu-structure',
    ],
    ['syntax broken', UI.plural[1].replace('# magias}}', '# magias}'), 'icu-syntax'],
  ],
  numbers: [
    ['d20 became 1d20', rules('Role um d20', 'Role um 1d20'), 'dice'],
    ['dice dropped', rules('Role um d20', 'Role um dado'), 'dice'],
    ['plain number changed', rules('dura 1 minuto', 'dura 10 minutos'), 'numbers'],
    ['plain number dropped', rules('com 10 ou mais', 'com resultado alto'), 'numbers'],
  ],
  units: [
    ['not converted', rules('6 metros de raio', '20 pés de raio'), 'units'],
    ['converted wrong', rules('6 metros de raio', '7 metros de raio'), 'units'],
    ['converted twice', rules('3 metros para longe', '0,9 metro para longe'), 'units'],
    ['number converted, unit kept', rules('3 metros para longe', '3 pés para longe'), 'units'],
    ['unit word kept in English', rules('3 metros para longe', '10 feet para longe'), 'units'],
  ],
  answer: [
    ['cut in the middle', RULES_PT.slice(0, 180), 'truncated'],
    ['stopped by the token limit', RULES_PT, 'truncated', 'length'],
    ['empty', '   ', 'empty'],
    ['refusal', 'Não tenho a capacidade de traduzir esse texto sobre regras de jogo.', 'refusal'],
    [
      'retry message translated instead of the text (maze)',
      'Essa resposta é inválida (marcadores). Os marcadores permitidos são <t0>, <t1>, <t2/> e <t3/>.',
      'instruction-echo',
    ],
    ['preamble', `Aqui está a tradução: ${RULES_PT}`, 'instruction-echo'],
    [
      'masking left over',
      rules('{@condition Prone|XPHB|Caído}', '<t3>Caído</t3>'),
      'instruction-echo',
    ],
  ],
  glossary: [
    [
      'saving throw',
      rules('salvaguarda de Destreza', 'teste de resistência de Destreza'),
      'glossary',
    ],
    ['fire damage', rules('dano ígneo', 'dano de fogo'), 'glossary'],
    ['roll', rules('Role um d20', 'Jogue um d20'), 'glossary'],
  ],
};

describe.each(Object.entries(DECLARED))('declared invariant: %s', (_, plants) => {
  it.each(plants)('%s', (_name, target, check, finishReason) => {
    const source = check.startsWith('icu')
      ? Object.values(UI).find(([, pt]) => target !== pt && similar(pt, target))?.[0]
      : RULES_EN;
    if (!source) throw new Error('no source for the plant');
    const kind: SegmentKind = check.startsWith('icu') ? 'ui' : 'rules';
    expect(errorChecks(kind, source, target, finishReason)).toContain(check);
  });
});

// Which UI base a planted target came from: the one that shares the longest prefix.
function similar(base: string, target: string): boolean {
  const prefix = (a: string, b: string) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i;
  };
  const best = Math.max(...Object.values(UI).map(([, pt]) => prefix(pt, target)));
  return prefix(base, target) === best;
}

it('units in miles and pounds follow the policy, not the old factors', () => {
  expect(
    errorChecks('rules', 'It can travel up to 10 miles.', 'Ele pode viajar até 15 quilômetros.'),
  ).toEqual([]);
  // stage A table: mile x1.6
  expect(
    errorChecks('rules', 'It can travel up to 10 miles.', 'Ele pode viajar até 16 quilômetros.'),
  ).toContain('units');
  expect(errorChecks('rules', 'The chest weighs 10 pounds.', 'O baú pesa 5 quilos.')).toEqual([]);
  // stage A table: pound x0.45
  expect(errorChecks('rules', 'The chest weighs 10 pounds.', 'O baú pesa 4,5 quilos.')).toContain(
    'units',
  );
});

// Heuristics: flagged means an error or a warning.
const HEURISTIC: [string, SegmentKind, string, string][] = [
  ['far too long', 'rules', RULES_EN, `${RULES_PT} ${RULES_PT} ${RULES_PT}`],
  [
    'a sentence added',
    'rules',
    RULES_EN,
    `${RULES_PT} Além disso, a criatura fica atordoada e perde a reação até o fim do próximo turno dela, a critério do Mestre.`,
  ],
  [
    'half the text dropped',
    'rules',
    RULES_EN,
    RULES_PT.slice(0, Math.round(RULES_PT.length * 0.6)) + '.',
  ],
  ...(
    [
      [
        'bonus action',
        'As a bonus action, you can hide.',
        'Como ação extra, você pode se esconder.',
      ],
      [
        'reaction',
        'You can use your reaction to block the attack.',
        'Você pode usar sua resposta para bloquear o ataque.',
      ],
      [
        'initiative',
        'Roll initiative for each creature in the fight.',
        'Role a ordem de combate para cada criatura da luta.',
      ],
      [
        'advantage',
        'You have advantage on the next attack roll you make.',
        'Você tem benefício na próxima jogada de ataque que fizer.',
      ],
      [
        'disadvantage',
        'The target has disadvantage on attack rolls until then.',
        'O alvo tem penalidade nas jogadas de ataque até lá.',
      ],
      [
        'long rest',
        'You regain all spent uses when you finish a long rest.',
        'Você recupera todos os usos gastos ao terminar um repouso prolongado.',
      ],
      [
        'short rest',
        'You regain one use when you finish a short rest.',
        'Você recupera um uso ao terminar uma pausa breve.',
      ],
      [
        'cantrip',
        'You learn one cantrip of your choice from the wizard list.',
        'Você aprende um feitiço menor à sua escolha da lista do mago.',
      ],
      [
        'spell slot',
        'You expend a spell slot to cast this spell again.',
        'Você gasta uma vaga de feitiço para conjurar esta magia de novo.',
      ],
      [
        'concentration',
        'You must concentrate on this spell to keep it going.',
        'Você precisa se focar nesta magia para mantê-la ativa.',
      ],
      [
        'blinded',
        'The creature is blinded until the end of your next turn.',
        'A criatura fica sem visão até o fim do seu próximo turno.',
      ],
      [
        'frightened',
        'The target is frightened of you for the duration.',
        'O alvo fica com medo de você enquanto durar.',
      ],
      [
        'proficiency bonus',
        'Add your proficiency bonus to the roll you make.',
        'Some seu bônus de treinamento à jogada que fizer.',
      ],
      [
        'armor class',
        'Your armor class increases by 2 while you wear it.',
        'Sua defesa aumenta em 2 enquanto você a usar.',
      ],
      [
        'hit points',
        'You gain 10 temporary hit points for the duration.',
        'Você ganha 10 pontos de saúde extras enquanto durar.',
      ],
      [
        'difficult terrain',
        'The area becomes difficult terrain for the duration.',
        'A área vira chão difícil enquanto durar.',
      ],
      [
        'ritual',
        'You can cast this spell as a ritual at any time.',
        'Você pode conjurar esta magia como cerimônia a qualquer momento.',
      ],
      [
        'creature',
        'Choose one creature that you can see within range.',
        'Escolha um ser que você possa ver dentro do alcance.',
      ],
      [
        'unconscious',
        'The target falls unconscious and drops what it holds.',
        'O alvo desmaia e larga o que estiver segurando.',
      ],
      [
        'darkvision',
        'You have darkvision out to a range of 60 feet.',
        'Você enxerga no escuro até 18 metros de distância.',
      ],
      [
        'attunement',
        'This item requires attunement by a spellcaster.',
        'Este item exige vínculo de um conjurador.',
      ],
      [
        'opportunity attack',
        'Its movement does not provoke opportunity attacks.',
        'O movimento dele não provoca ataques livres.',
      ],
      [
        'ability check',
        'Make a Strength ability check to break the door.',
        'Faça uma prova de Força para quebrar a porta.',
      ],
      [
        'speed',
        'Your speed increases by 10 feet until the spell ends.',
        'Seu movimento aumenta em 3 metros até a magia acabar.',
      ],
      [
        'poisoned',
        'The creature is poisoned while it remains in the cloud.',
        'A criatura fica intoxicada enquanto permanecer na nuvem.',
      ],
      [
        'stunned',
        'The target is stunned until the start of your next turn.',
        'O alvo fica tonto até o início do seu próximo turno.',
      ],
      [
        'incapacitated',
        'An incapacitated creature cannot take actions.',
        'Uma criatura indefesa não pode realizar ações.',
      ],
    ] as const
  ).map(
    ([name, en, pt]) =>
      [`glossary: ${name}`, 'rules', en, pt] as [string, SegmentKind, string, string],
  ),
];

it('heuristics flag at least 28 of 30 planted cases', () => {
  expect(HEURISTIC).toHaveLength(30);
  const missed = HEURISTIC.filter(([, kind, en, pt]) => run(kind, en, pt).issues.length === 0).map(
    ([name]) => name,
  );
  expect(missed.length, `missed: ${missed.join(', ')}`).toBeLessThanOrEqual(2);
});
