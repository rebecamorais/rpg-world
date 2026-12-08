import { describe, expect, it } from 'vitest';

import {
  type FiveToolsCreature,
  challengeValue,
  isSameBlockAsAnother,
  isSrdCreature,
  toCreature,
  unusedSrdFixes,
} from './5etools-creatures';

/** A plain 5etools stat block; each test changes only the field it is about. */
const creature = (fields: Partial<FiveToolsCreature> = {}): FiveToolsCreature => ({
  name: 'Test Beast',
  source: 'MM',
  size: ['M'],
  type: 'beast',
  alignment: ['U'],
  ac: [12],
  hp: { average: 11, formula: '2d8 + 2' },
  speed: { walk: 30 },
  str: 10,
  dex: 12,
  con: 12,
  int: 2,
  wis: 10,
  cha: 5,
  passive: 10,
  cr: '1/4',
  action: [{ name: 'Bite', entries: ['{@atk mw} {@hit 3} to hit, reach 5 ft., one target.'] }],
  ...fields,
});

describe('criaturas do 5etools', () => {
  it('números viram dados; as linhas impressas ficam no texto', () => {
    const { data, text } = toCreature(creature(), 'srd-5.1');
    expect(data).toEqual({
      id: 'test-beast',
      size: ['M'],
      type: 'beast',
      armorClass: [12],
      hitPoints: { average: 11, formula: '2d8 + 2' },
      speed: { walk: 30 },
      abilities: { STR: 10, DEX: 12, CON: 12, INT: 2, WIS: 10, CHA: 5 },
      passivePerception: 10,
      challenge: '1/4',
      xp: 50,
    });
    expect(text).toMatchObject({ name: 'Test Beast', alignment: 'unaligned', speed: '30 ft.' });
  });

  it('a CA com condição guarda os dois números e imprime a linha (Ankheg)', () => {
    const { data, text } = toCreature(
      creature({
        ac: [
          { ac: 14, from: ['natural armor'] },
          { ac: 11, condition: 'while prone' },
        ],
      }),
      'srd-5.1',
    );
    expect(data.armorClass).toEqual([14, 11]);
    expect(text.armorClass).toBe('14 (natural armor), 11 while prone');
  });

  it('o enxame guarda o tamanho de quem o forma', () => {
    const { data } = toCreature(creature({ type: { type: 'beast', swarmSize: 'T' } }), 'srd-5.1');
    expect(data).toMatchObject({ type: 'beast', swarmSize: 'T' });
  });

  it('o prefixo escondido da etiqueta não é impresso (Drow: "humanoid (elf)")', () => {
    const { data } = toCreature(
      creature({
        type: { type: 'humanoid', tags: [{ tag: 'elf', prefix: 'drow', prefixHidden: true }] },
      }),
      'srd-5.1',
    );
    expect(data.tags).toEqual(['elf']);
  });

  it('o sentido com condição guarda a primeira distância e imprime a linha (Grimlock)', () => {
    const sense = 'blindsight 30 ft. or 10 ft. while deafened (blind beyond this radius)';
    const { data, text } = toCreature(creature({ senses: [sense] }), 'srd-5.1');
    expect(data.senses).toEqual({ blindsight: 30 });
    expect(text.senses).toBe(sense);
  });

  it('resistência com condição fica separada da que vale sempre', () => {
    const { data, text } = toCreature(
      creature({
        resist: [
          'cold',
          {
            resist: ['bludgeoning', 'piercing', 'slashing'],
            note: 'from nonmagical attacks',
            cond: true,
          },
        ],
      }),
      'srd-5.1',
    );
    expect(data.damageResistances).toEqual({
      always: ['cold'],
      conditional: ['bludgeoning', 'piercing', 'slashing'],
    });
    expect(text.damageResistances).toBe(
      'cold; bludgeoning, piercing, and slashing from nonmagical attacks',
    );
  });

  it('o que o SRD imprime antes da errata do Monster Manual vale (Duergar, Quasit)', () => {
    const duergar = toCreature(
      creature({ name: 'Duergar', hp: { average: 26, formula: '4d8 + 4' } }),
      'srd-5.1',
    );
    expect(duergar.data.hitPoints).toEqual({ average: 26, formula: '4d8 + 8' });

    const quasit = toCreature(
      creature({
        name: 'Quasit',
        type: { type: 'fiend', tags: ['demon'] },
        action: [{ name: 'Claw (Bite in Beast Form)', entries: ['Text.'] }],
      }),
      'srd-5.1',
    );
    expect(quasit.data.tags).toEqual(['demon', 'shapechanger']);
    expect(quasit.text.actions?.[0].name).toBe('Claws (Bite in Beast Form)');
  });

  it('a correção para quando o 5etools já não tem o valor que ela troca', () => {
    expect(() =>
      toCreature(creature({ name: 'Duergar', hp: { average: 26, formula: '4d8 + 6' } }), 'srd-5.1'),
    ).toThrow('hp is no longer the one the SRD fix replaces');
  });

  it('a caixa de variante que o SRD imprime entra; a de livro pago fica fora', () => {
    const rat = toCreature(
      creature({
        name: 'Giant Rat',
        variant: [
          {
            type: 'variant',
            name: 'Diseased Giant Rats',
            entries: [
              'Some giant rats carry vile diseases that they spread with their bites.',
              'Bite.',
            ],
          },
          { type: 'variant', name: 'Imp Familiar', entries: ['Not in the SRD.'] },
        ],
      }),
      'srd-5.1',
    );
    expect(rat.text.variants?.map((v) => v.name)).toEqual(['Diseased Giant Rats']);
    expect(rat.text.variants?.[0].description).toContain(
      'A diseased giant rat has a challenge rating of 1/8 (25 XP)',
    );
  });

  it('a lista de magias que o 5etools esconde não é impressa (mefites: "1/Day")', () => {
    const { text } = toCreature(
      creature({
        spellcasting: [
          {
            name: 'Innate Spellcasting (1/Day)',
            type: 'spellcasting',
            headerEntries: ['The mephit can innately cast {@spell sleep}.'],
            will: ['{@spell sleep}'],
            ability: 'cha',
            hidden: ['will'],
          },
        ],
      }),
      'srd-5.1',
    );
    expect(text.traits?.[0].description).toBe('The mephit can innately cast {@spell sleep}.');
  });

  it('correção de um bloco que o 5etools renomeou para a importação', () => {
    expect(() =>
      toCreature(
        creature({ name: 'Bandit', action: [{ name: 'Crossbow', entries: ['Text.'] }] }),
        'srd-5.1',
      ),
    ).toThrow('Bandit:Light Crossbow');
    expect(() =>
      toCreature(
        creature({
          name: 'Quasit',
          type: { type: 'fiend', tags: ['demon'] },
          action: [{ name: 'Claws (Bite in Beast Form)', entries: ['Text.'] }],
        }),
        'srd-5.1',
      ),
    ).toThrow('Quasit:Claw (Bite in Beast Form)');
  });

  it('o enxame da caixa de variante aponta para a criatura de base', () => {
    const { data } = toCreature(creature({ name: 'Swarm of Beetles' }), 'srd-5.1');
    expect(data.variantOf).toBe('swarm-of-insects');
  });

  it('campo, caixa de variante ou cabeçalho lendário sem ações param a importação', () => {
    expect(() => toCreature(creature({ foo: 1 } as never), 'srd-5.1')).toThrow(
      "fields the importer doesn't know: foo",
    );
    expect(() =>
      toCreature(
        creature({ variant: [{ type: 'variant', name: 'Unknown Box', entries: [] }] }),
        'srd-5.1',
      ),
    ).toThrow('variant box "Unknown Box"');
    expect(() => toCreature(creature({ legendaryActions: 3 }), 'srd-5.1')).toThrow(
      'legendary actions',
    );
  });

  it('ações lendárias: o número, o parágrafo que o SRD imprime e os blocos', () => {
    const dragon = toCreature(
      creature({
        name: 'Adult Test Dragon',
        legendary: [{ name: 'Detect', entries: ['The dragon makes a Wisdom (Perception) check.'] }],
      }),
      'srd-5.1',
    );
    expect(dragon.data.legendaryActions).toBe(3);
    expect(dragon.text.legendaryIntro).toBe(
      "The dragon can take 3 legendary actions, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn. The dragon regains spent legendary actions at the start of its turn.",
    );
    expect(dragon.text.legendaryActions?.map((b) => b.name)).toEqual(['Detect']);
  });

  it('alinhamento com chance sai como o SRD imprime (Gigante das Nuvens)', () => {
    const { text } = toCreature(
      creature({
        alignment: [
          { alignment: ['N', 'G'], chance: 50 },
          { alignment: ['N', 'E'], chance: 50 },
        ],
      }),
      'srd-5.1',
    );
    expect(text.alignment).toBe('neutral good (50%) or neutral evil (50%)');
  });

  it('o Avatar da Morte: PV em palavras e ND "—", sem número', () => {
    const { data, text } = toCreature(
      creature({
        name: 'Avatar of Death',
        hp: { special: 'half the hit point maximum of its summoner' },
        cr: undefined,
        trait: [{ name: 'Turn Immunity', entries: ['Not in the SRD.'] }],
      }),
      'srd-5.1',
    );
    expect(data.hitPoints).toBeUndefined();
    expect(data.challenge).toBeUndefined();
    expect(data.xp).toBe(0);
    expect(text.hitPoints).toBe('half the hit point maximum of its summoner');
    // A block the SRD doesn't print is left out
    expect(text.traits).toBeUndefined();
  });

  it('o ND no coven é de uma caixa que o SRD 5.1 não imprime', () => {
    const { data } = toCreature(
      creature({
        cr: { cr: '3', coven: '5' },
        variant: [{ type: 'variant', name: 'Hag Covens', entries: ['x'] }],
      }),
      'srd-5.1',
    );
    expect(data.challenge).toBe('3');
    expect(data.challengeInCoven).toBeUndefined();
  });

  it('o sentido só numa forma guarda a distância (Homem-rato)', () => {
    const { data } = toCreature(
      creature({ senses: ['darkvision 60 ft. (rat form only)'] }),
      'srd-5.1',
    );
    expect(data.senses).toEqual({ darkvision: 60 });
  });

  it('Súcubo e Íncubo são um bloco só no SRD 5.1', () => {
    expect(isSameBlockAsAnother('Incubus', 'srd-5.1')).toBe(true);
    expect(isSameBlockAsAnother('Succubus', 'srd-5.1')).toBe(false);
    const { data, text } = toCreature(creature({ name: 'Succubus' }), 'srd-5.1');
    expect(data.id).toBe('succubus-incubus');
    expect(text.name).toBe('Succubus/Incubus');
  });

  it('sem ND (Avatar da Morte) fica depois de todas as partes', () => {
    expect(challengeValue({ name: 'Avatar of Death' })).toBe(Infinity);
    expect(challengeValue({ name: 'X', cr: '1/8' })).toBe(0.125);
  });

  describe('SRD 5.2.1', () => {
    const modern = (fields: Partial<FiveToolsCreature> = {}) =>
      creature({ source: 'XMM', cr: '10', ...fields });
    const items = new Map([
      ['javelin', 'Javelin'],
      ['chain-shirt', 'Chain Shirt'],
    ]);

    it('as linhas impressas com maiúscula, como no PDF (Aboleth)', () => {
      const { text } = toCreature(
        modern({
          alignment: ['L', 'E'],
          speed: { walk: 10, swim: 40 },
          resist: ['cold', 'lightning'],
          conditionImmune: ['charmed', 'poisoned'],
        }),
        'srd-5.2',
      );
      expect(text).toMatchObject({
        alignment: 'Lawful Evil',
        speed: '10 ft., Swim 40 ft.',
        damageResistances: 'Cold, Lightning',
        conditionImmunities: 'Charmed, Poisoned',
      });
    });

    it('iniciativa: Destreza mais o bônus de proficiência quantas vezes o bloco diz', () => {
      // Aboleth: Dex 9 (-1), CR 10 (PB +4), proficiency 2: +7
      const aboleth = toCreature(modern({ dex: 9, initiative: { proficiency: 2 } }), 'srd-5.2');
      expect(aboleth.data.initiative).toBe(7);
      expect(toCreature(modern({ dex: 14 }), 'srd-5.2').data.initiative).toBe(2);
      // The SRD 5.1 prints no initiative
      expect(toCreature(creature(), 'srd-5.1').data.initiative).toBeUndefined();
    });

    it('XP e usos lendários no covil, e o parágrafo do SRD 5.2.1', () => {
      const { data, text } = toCreature(
        modern({
          name: 'Adult Test Dragon',
          cr: { cr: '10', xpLair: 7200 },
          legendaryActionsLair: 4,
          legendary: [{ name: 'Pounce', entries: ['The dragon moves.'] }],
        }),
        'srd-5.2',
      );
      expect(data).toMatchObject({
        xp: 5900,
        xpInLair: 7200,
        legendaryActions: 3,
        legendaryActionsInLair: 4,
      });
      expect(text.legendaryIntro).toBe(
        "Legendary Action Uses: 3 (4 in Lair). Immediately after another creature's turn, the dragon can expend a use to take one of the following actions. The dragon regains all expended uses at the start of each of its turns.",
      );
    });

    it('a conjuração vai onde o bloco a imprime, com "At Will:" e "1/Day Each:"', () => {
      const { text } = toCreature(
        modern({
          spellcasting: [
            {
              name: 'Spellcasting',
              type: 'spellcasting',
              headerEntries: ['The mage casts one of the following spells:'],
              will: ['{@spell Light|XPHB}'],
              daily: { '1e': ['{@spell Fly|XPHB}'] },
              ability: 'int',
              displayAs: 'action',
            },
            {
              name: 'Misty Step (3/Day)',
              type: 'spellcasting',
              headerEntries: ['The mage casts {@spell Misty Step|XPHB}.'],
              daily: { '3': ['{@spell Misty Step|XPHB}'] },
              ability: 'int',
              displayAs: 'bonus',
              hidden: ['daily'],
            },
          ],
        }),
        'srd-5.2',
      );
      expect(text.actions?.at(-1)).toEqual({
        name: 'Spellcasting',
        description:
          'The mage casts one of the following spells:\nAt Will: {@spell Light|XPHB}\n1/Day Each: {@spell Fly|XPHB}',
      });
      expect(text.bonusActions).toEqual([
        { name: 'Misty Step (3/Day)', description: 'The mage casts {@spell Misty Step|XPHB}.' },
      ]);
      expect(text.traits).toBeUndefined();
    });

    it('equipamento pela chave do item; o grupo do SRD só no texto; item fora do SRD para', () => {
      const { data, text } = toCreature(
        modern({
          gear: ['chain shirt|xphb', { item: 'javelin|xphb', quantity: 6 }, 'holy symbol|xphb'],
        }),
        'srd-5.2',
        items,
      );
      expect(data.gear).toEqual([
        { item: 'dnd5e:srd-5.2:item:chain-shirt' },
        { item: 'dnd5e:srd-5.2:item:javelin', quantity: 6 },
      ]);
      expect(text.gear).toBe('Chain Shirt, Javelins (6), Holy Symbol');
      expect(() => toCreature(modern({ gear: ['wand|xphb'] }), 'srd-5.2', items)).toThrow(
        'not an SRD 5.2 item',
      );
    });

    it('deslocamento à escolha e de outra forma, tipo à escolha', () => {
      const swarm = toCreature(
        modern({
          speed: {
            walk: 20,
            choose: { from: ['climb', 'fly'], amount: 20, note: "(DM's choice)" },
          },
        }),
        'srd-5.2',
      );
      expect(swarm.data.speed).toEqual({
        walk: 20,
        choice: { modes: ['climb', 'fly'], value: 20 },
      });
      expect(swarm.text.speed).toBe("20 ft., Climb or Fly 20 ft. (GM's choice)");
      const were = toCreature(
        modern({
          speed: { walk: 30, alternate: { walk: [{ number: 40, condition: '(wolf form only)' }] } },
        }),
        'srd-5.2',
      );
      expect(were.data.speed).toEqual({ walk: 30 });
      expect(were.text.speed).toBe('30 ft., 40 ft. (wolf form only)');
      const steed = toCreature(
        creature({
          name: 'Otherworldly Steed',
          source: 'XPHB',
          type: { type: { choose: ['celestial', 'fey', 'fiend'] } },
          cr: undefined,
          hp: { special: '5 + 10 per spell level' },
          ac: [{ special: '10 + 1 per spell level' }],
          pbNote: 'equals your Proficiency Bonus',
          action: [
            {
              name: 'Otherworldly Slam',
              entries: ['{@h}{@damage 1d8 + summonSpellLevel} damage.'],
            },
          ],
          bonus: [
            {
              name: 'Healing Touch (Celestial Only; Recharges after a Long Rest)',
              entries: ['Regains {@dice 2d8 + summonSpellLevel}.'],
            },
          ],
        }),
        'srd-5.2',
      );
      expect(steed.data).toMatchObject({ typeChoices: ['celestial', 'fey', 'fiend'], xp: 0 });
      expect(steed.data.type).toBeUndefined();
      expect(steed.data.armorClass).toBeUndefined();
      expect(steed.data.initiative).toBeUndefined();
      expect(steed.text).toMatchObject({
        armorClass: '10 + 1 per spell level',
        proficiencyBonus: 'equals your Proficiency Bonus',
      });
      // The roll stays; the SRD's words are what the tag shows
      expect(steed.text.actions?.[0].description).toBe(
        "{@h}{@damage 1d8 + summonSpellLevel|1d8 plus the spell's level} damage.",
      );
    });

    it('imunidade a condição com condição fica só no texto (Arquimago)', () => {
      const { data, text } = toCreature(
        modern({
          conditionImmune: [
            { conditionImmune: ['charmed'], note: '(with Mind Blank)', cond: true },
          ] as never,
        }),
        'srd-5.2',
      );
      expect(data.conditionImmunities).toBeUndefined();
      expect(text.conditionImmunities).toBe('Charmed (with Mind Blank)');
    });

    it('o SRD 5.1 continua como era: minúsculas, "At will:", sem iniciativa nem formas novas', () => {
      const { data, text } = toCreature(
        creature({
          name: 'Mummy Lord',
          alignment: ['L', 'E'],
          speed: { walk: 20, swim: 40 },
          resist: ['cold'],
          spellcasting: [
            {
              name: 'Innate Spellcasting',
              type: 'spellcasting',
              headerEntries: ['The mummy lord casts:'],
              will: ['{@spell light}'],
              ability: 'wis',
            },
          ],
          legendary: [{ name: 'Attack', entries: ['The mummy lord attacks.'] }],
          trait: [{ name: 'Note', entries: ['As the DM decides.'] }],
        }),
        'srd-5.1',
      );
      expect(data.initiative).toBeUndefined();
      expect(text).toMatchObject({
        alignment: 'lawful evil',
        speed: '20 ft., swim 40 ft.',
        damageResistances: 'cold',
      });
      expect(text.traits?.map((b) => b.description)).toEqual([
        // The SRD 5.1 PDF says "GM" too
        'As the GM decides.',
        'The mummy lord casts:\nAt will: {@spell light}',
      ]);
      expect(text.legendaryIntro).toMatch(/^The mummy lord can take 3 legendary actions/);
      for (const fields of [
        { initiative: { proficiency: 1 } },
        { gear: ['javelin|xphb'] },
        {
          speed: { walk: 30, alternate: { walk: [{ number: 40, condition: '(wolf form only)' }] } },
        },
        {
          spellcasting: [
            { name: 'Spellcasting', type: 'spellcasting', will: ['x'], displayAs: 'action' },
          ],
        },
      ] as Partial<FiveToolsCreature>[])
        expect(() => toCreature(creature(fields), 'srd-5.1', items)).toThrow();
    });

    it('pilha de equipamento com plural irregular para a importação', () => {
      const armor = new Map([['plate-armor', 'Plate Armor']]);
      expect(() =>
        toCreature(modern({ gear: [{ item: 'plate armor|xphb', quantity: 2 }] }), 'srd-5.2', armor),
      ).toThrow('the plural of "Plate Armor"');
    });

    it('"DM" vira "GM" no texto', () => {
      const { text } = toCreature(
        modern({ trait: [{ name: 'Restoration', entries: ['A location chosen by the DM.'] }] }),
        'srd-5.2',
      );
      expect(text.traits?.[0].description).toBe('A location chosen by the GM.');
    });
  });

  it('5.1: a Mosca Gigante, que o PDF imprime (p. 222) e o 5etools não marca, entra sem ND', () => {
    const fly = creature({
      name: 'Giant Fly',
      source: 'DMG',
      size: ['L'],
      cr: undefined,
      action: undefined,
    });
    expect(isSrdCreature(fly as never, 'srd-5.1')).toBe(true);
    expect(isSrdCreature({ ...fly, name: 'Giant Goat' } as never, 'srd-5.1')).toBe(false);
    expect(isSrdCreature({ ...fly, source: 'XDMG' } as never, 'srd-5.2')).toBe(false);
    const { data } = toCreature(fly, 'srd-5.1');
    expect(data).toMatchObject({ id: 'giant-fly', xp: 0 });
    expect(data.challenge).toBeUndefined();
  });

  it('correção de criatura que o 5etools já não tem é apontada', () => {
    expect(unusedSrdFixes('srd-5.1', ['Duergar'])).toContain('Imp');
    expect(unusedSrdFixes('srd-5.1', ['Duergar'])).not.toContain('Duergar');
  });
});
