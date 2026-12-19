import { describe, expect, it } from 'vitest';

import {
  type FiveToolsItem,
  type FiveToolsItemMastery,
  type FiveToolsMagicVariant,
  isSrdItem,
  isSrdVariant,
  isSrdWeaponMastery,
  toItemData,
  toItemId,
  toItemText,
  toVariantItem,
  toWeaponMastery,
  unseenListedItems,
  withItemEntries,
} from './5etools-items';

// Real 5etools objects (v2.38.0), without the fields the conversion ignores.
const plate: FiveToolsItem = {
  name: 'Plate Armor',
  source: 'XPHB',
  srd52: true,
  type: 'HA|XPHB',
  rarity: 'none',
  weight: 65,
  value: 150000,
  ac: 18,
  strength: '15',
  stealth: true,
};

const longsword: FiveToolsItem = {
  name: 'Longsword',
  source: 'XPHB',
  srd52: true,
  type: 'M|XPHB',
  rarity: 'none',
  weight: 3,
  value: 1500,
  property: ['V|XPHB'],
  dmg1: '1d8',
  dmgType: 'S',
  dmg2: '1d10',
};

const shield: FiveToolsItem = {
  name: 'Shield',
  source: 'PHB',
  srd: true,
  type: 'S',
  rarity: 'none',
  weight: 6,
  value: 1000,
  ac: 2,
  entries: [
    'A shield is made from wood or metal and is carried in one hand. Wielding a shield increases your Armor Class by 2. You can benefit from only one shield at a time.',
  ],
};

const rope: FiveToolsItem = {
  name: 'Hempen Rope (50 feet)',
  source: 'PHB',
  srd: true,
  type: 'G',
  rarity: 'none',
  weight: 10,
  value: 100,
  entries: [
    'Rope, whether made of hemp or silk, has 2 hit points and can be burst with a {@dc 17} Strength check.',
  ],
};

const backpack: FiveToolsItem = {
  name: 'Backpack',
  source: 'XPHB',
  srd52: true,
  type: 'G|XPHB',
  rarity: 'none',
  weight: 5,
  value: 200,
  entries: [
    'A Backpack holds up to 30 pounds within 1 cubic foot. It can also serve as a saddlebag.',
  ],
};

const scholarsPack: FiveToolsItem = {
  name: "Scholar's Pack",
  source: 'XPHB',
  srd52: true,
  type: 'G|XPHB',
  rarity: 'none',
  weight: 22,
  value: 4000,
  entries: [
    "A Scholar's Pack contains the following items: {@item Backpack|XPHB}, {@item Book|XPHB}.",
  ],
  packContents: ['backpack|xphb', 'book|xphb', { item: 'oil|xphb', quantity: 10 }],
};

const arrows: FiveToolsItem = {
  name: 'Arrows (20)',
  source: 'PHB',
  srd: true,
  type: 'A',
  rarity: 'none',
  weight: 1,
  value: 100,
  packContents: [{ item: 'arrow|phb', quantity: 20 }],
};

const dart: FiveToolsItem = {
  name: 'Dart',
  source: 'XPHB',
  srd52: true,
  type: 'R|XPHB',
  rarity: 'none',
  weight: 0.25,
  value: 5,
  property: ['F|XPHB', 'T|XPHB'],
  range: '20/60',
  dmg1: '1d4',
  dmgType: 'P',
};

const healing: FiveToolsItem = {
  name: 'Potion of Healing',
  source: 'XDMG',
  srd52: true,
  type: 'P|XPHB',
  rarity: 'common',
  weight: 0.5,
  value: 5000,
  entries: [
    "This potion is a magic item. As a {@variantrule Bonus Action|XPHB}, you can drink it or administer it to another creature within 5 feet of yourself. The creature that drinks the magical red fluid in this vial regains {@dice 2d4 + 2} {@variantrule Hit Points|XPHB}. The potion's red liquid glimmers when agitated.",
  ],
};

const greaterHealing: FiveToolsItem = {
  name: 'Potion of Greater Healing',
  source: 'XDMG',
  srd52: true,
  type: 'P|XPHB',
  rarity: 'uncommon',
  weight: 0.5,
  entries: [
    "You regain {@dice 4d4 + 4} {@variantrule Hit Points|XPHB} when you drink this potion. The potion's red liquid glimmers when agitated.",
  ],
};

const supremeHealing51: FiveToolsItem = {
  name: 'Potion of Supreme Healing',
  source: 'DMG',
  srd: true,
  type: 'P',
  tier: 'minor',
  rarity: 'very rare',
  entries: [
    "You regain {@dice 10d4 + 20} hit points when you drink this potion. The potion's red liquid glimmers when agitated.",
  ],
};

const scroll1of51: FiveToolsItem = {
  name: 'Spell Scroll (1st Level)',
  source: 'DMG',
  srd: true,
  type: 'SC|DMG',
  tier: 'minor',
  rarity: 'common',
  entries: [
    "A spell scroll bears the words of a single spell, written as a mystical cipher. If the spell is on your class's spell list, you can read the scroll and cast its spell without providing any material components. Otherwise, the scroll is unintelligible. Casting the spell by reading the scroll requires the spell's normal casting time. Once the spell is cast, the words on the scroll fade, and it crumbles to dust. If the casting is interrupted, the scroll is not lost.",
    "If the spell is on your class's spell list but of a higher level than you can normally cast, you must make an ability check using your spellcasting ability to determine whether you cast it successfully. The DC is 11. On a failed check, the spell disappears from the scroll with no other effect.",
    'Once the spell is cast, the words on the scroll fade, and the scroll itself crumbles to dust.',
    'A spell cast from this scroll has a save DC of 13 and an attack bonus of {@hit 5}.',
    'A wizard spell on a spell scroll can be copied just as spells in spellbooks can be copied. When a spell is copied from a spell scroll, the copier must succeed on a {@dc 11} Intelligence ({@skill Arcana}) check. If the check succeeds, the spell is successfully copied. Whether the check succeeds or fails, the spell scroll is destroyed.',
  ],
  spellScrollLevel: 1,
};

const scroll1of52: FiveToolsItem = {
  name: 'Spell Scroll (Level 1)',
  source: 'XDMG',
  srd52: true,
  type: 'SC|XPHB',
  rarity: 'common',
  value: 5000,
  entries: [
    "A Spell Scroll bears the words of a single spell, written in a mystical cipher. If the spell is on your spell list, you can read the scroll and cast its spell without Material components. Otherwise, the scroll is unintelligible. Casting the spell by reading the scroll requires the spell's normal casting time. Once the spell is cast, the scroll crumbles to dust. If the casting is interrupted, the scroll isn't lost.",
    'If the spell is on your spell list but of a higher level than you can normally cast, you make a {@dc 11} ability check using your spellcasting ability to determine whether you cast the spell. On a failed check, the spell disappears from the scroll with no other effect.',
    'If the spell requires a saving throw or an attack roll, the spell save DC is 13, and the attack bonus is {@hit 5}.',
    {
      type: 'entries',
      name: 'Copying a Scroll into a Spellbook',
      entries: [
        'A Wizard spell on a Spell Scroll can be copied into a spellbook. When a level 1 spell is copied in this way, the copier must succeed on a {@dc 11} Intelligence ({@skill Arcana|XPHB}). On a successful check, the spell is copied. Whether the check succeeds or fails, the Spell Scroll is destroyed.',
      ],
    },
  ],
  spellScrollLevel: 1,
};

// Not a real 5etools object: only the fields these tests read
const cloak: FiveToolsItem = {
  name: 'Cloak of Protection',
  source: 'XDMG',
  srd52: true,
  rarity: 'uncommon',
  reqAttune: true,
};

const haversack: FiveToolsItem = {
  name: "Heward's Handy Haversack",
  source: 'XDMG',
  srd52: 'Handy Haversack',
  rarity: 'rare',
};

const lolthsSting: FiveToolsItem = {
  name: "Lolth's Sting",
  source: 'XDMG',
  srd52: "Spider's Sting",
  type: 'G|XPHB',
  rarity: 'none',
  value: 20000,
  poison: true,
  poisonTypes: ['injury'],
  entries: [
    "A creature subjected to Lolth's Sting must succeed on a {@dc 13} Constitution saving throw or have the {@condition Poisoned|XPHB} condition for 1 hour.",
  ],
};

const crawlerMucus51: FiveToolsItem = {
  name: 'Carrion Crawler Mucus',
  source: 'DMG',
  srd: 'Crawler Mucus (Contact)',
  type: 'G',
  rarity: 'none',
  value: 20000,
  poison: true,
  poisonTypes: ['contact'],
  entries: [
    'This poison must be harvested from a dead or {@condition incapacitated} {@creature carrion crawler}. A creature subjected to this poison must succeed on a {@dc 13} Constitution saving throw or be {@condition poisoned} for 1 minute.',
  ],
};

const galley51: FiveToolsItem = {
  name: 'Galley',
  source: 'DMG',
  srd: true,
  type: 'SHP',
  rarity: 'none',
  value: 3000000,
};

describe('conversão de itens do 5etools', () => {
  it('converte a Armadura de Placas', () => {
    expect(toItemData(plate)).toEqual({
      id: 'plate-armor',
      category: 'armor',
      value: 150000,
      weight: 65,
      ac: 18,
      strength: 15,
      stealthDisadvantage: true,
    });
  });

  it('converte a Espada Longa com dano, versátil e propriedades', () => {
    expect(toItemData(longsword)).toEqual({
      id: 'longsword',
      category: 'weapon',
      value: 1500,
      weight: 3,
      damage: { dice: '1d8', type: 'slashing' },
      versatile: '1d10',
      properties: ['V'],
    });
  });

  it('converte o alcance de uma arma de arremesso', () => {
    expect(toItemData(dart)).toMatchObject({
      damage: { dice: '1d4', type: 'piercing' },
      properties: ['F', 'T'],
      range: '20/60',
    });
  });

  it('classifica escudo, equipamento, kit e munição', () => {
    expect(toItemData(shield)).toMatchObject({ category: 'shield', ac: 2 });
    expect(toItemData(rope).category).toBe('gear');
    expect(toItemData(backpack).category).toBe('gear');
    expect(toItemData(scholarsPack).category).toBe('kit');
    expect(toItemData(arrows).category).toBe('ammunition');
  });

  it('item sem tipo é equipamento e tipo desconhecido é outro', () => {
    expect(toItemData({ name: 'X', source: 'PHB' }).category).toBe('gear');
    expect(toItemData({ name: 'X', source: 'PHB', type: 'ZZ' }).category).toBe('other');
  });

  it('só aceita item comum do SRD do livro pedido', () => {
    expect(isSrdItem(plate, 'srd-5.2')).toBe(true);
    expect(isSrdItem(plate, 'srd-5.1')).toBe(false);
    expect(isSrdItem(shield, 'srd-5.1')).toBe(true);
    expect(isSrdItem({ ...shield, rarity: undefined }, 'srd-5.1')).toBe(true);
    expect(isSrdItem({ ...shield, srd: undefined }, 'srd-5.1')).toBe(false);
    expect(isSrdItem({ ...shield, source: 'TCE' }, 'srd-5.1')).toBe(false);
  });

  it('o texto mantém as tags do 5etools', () => {
    expect(toItemText(rope)).toEqual({
      name: 'Hempen Rope (50 feet)',
      description:
        'Rope, whether made of hemp or silk, has 2 hit points and can be burst with a {@dc 17} Strength check.',
    });
    expect(toItemText(scholarsPack).description).toContain('{@item Backpack|XPHB}');
  });

  it('item sem entries não tem descrição', () => {
    expect(toItemText(plate)).toEqual({ name: 'Plate Armor' });
  });

  it('o id vem do nome em inglês', () => {
    expect(toItemId(arrows)).toBe('arrows-20');
  });
});

describe('itens do livro do mestre (DMG/XDMG, #281)', () => {
  it('aceita item comum do SRD que vem do livro do mestre', () => {
    expect(isSrdItem(galley51, 'srd-5.1')).toBe(true);
    expect(isSrdItem(galley51, 'srd-5.2')).toBe(false);
    expect(isSrdItem(lolthsSting, 'srd-5.2')).toBe(true);
    expect(toItemData(galley51)).toEqual({ id: 'galley', category: 'vehicle', value: 3000000 });
  });

  it('aceita a flag do SRD como texto', () => {
    expect(isSrdItem(crawlerMucus51, 'srd-5.1')).toBe(true);
    expect(isSrdItem({ ...lolthsSting, srd52: '' }, 'srd-5.2')).toBe(false);
  });

  it('flag como texto: o nome e o id são os do SRD', () => {
    expect(toItemId(lolthsSting)).toBe('spider-s-sting');
    expect(toItemText(lolthsSting).name).toBe("Spider's Sting");
  });

  it('no 5.1 a flag do veneno traz o tipo entre parênteses, que não é do nome', () => {
    expect(toItemId(crawlerMucus51)).toBe('crawler-mucus');
    expect(toItemText(crawlerMucus51).name).toBe('Crawler Mucus');
  });

  it('flag como texto: o nome do 5etools sai do texto', () => {
    expect(toItemText(lolthsSting).description).toBe(
      "A creature subjected to Spider's Sting must succeed on a {@dc 13} Constitution saving throw or have the {@condition Poisoned|XPHB} condition for 1 hour.",
    );
    expect(toItemText(crawlerMucus51).description).toContain(
      'dead or {@condition incapacitated} crawler.',
    );
  });

  it('flag como texto: recusa o nome que não é do SRD se ele sobrar no texto', () => {
    const unknown: FiveToolsItem = {
      ...lolthsSting,
      name: "Vecna's Tears",
      srd52: 'Lich Tears',
      entries: ["A creature subjected to vecna's tears is {@condition Poisoned|XPHB}."],
    };
    expect(toItemText({ ...unknown, entries: undefined }).name).toBe('Lich Tears');
    expect(() => toItemText(unknown)).toThrow("Vecna's Tears");
  });

  it('o texto diz GM, como os dois SRD, e não DM', () => {
    const fan: FiveToolsItem = {
      ...cloak,
      name: 'Cubic Gate',
      entries: ['The other sides are linked to planes determined by the DM.', "The DM's choice."],
    };
    expect(toItemText(fan).description).toBe(
      "The other sides are linked to planes determined by the GM.\nThe GM's choice.",
    );
    // A word that only contains the letters stays
    expect(toItemText({ ...fan, entries: ['ADMIRAL DMG'] }).description).toBe('ADMIRAL DMG');
  });

  it('para quando o texto a trocar pelo do SRD sumiu do 5etools', () => {
    expect(() => toItemText({ ...lolthsSting, entries: ['Another text.'] })).toThrow(
      'no longer in the 5etools text',
    );
  });

  it('o veneno guarda o tipo', () => {
    expect(toItemData(lolthsSting)).toEqual({
      id: 'spider-s-sting',
      category: 'gear',
      value: 20000,
      poisonType: 'injury',
    });
    expect(() => toItemData({ ...lolthsSting, poisonTypes: ['injury', 'contact'] })).toThrow(
      'poison type',
    );
  });

  it('lista o item esperado que a importação não viu', () => {
    expect(unseenListedItems('srd-5.2', [lolthsSting])).toContain('Carrion Crawler Mucus');
    expect(unseenListedItems('srd-5.2', [lolthsSting])).not.toContain("Lolth's Sting");
  });
});

// Part 2 of #280: the SRD 5.1 and 5.2 fields these tests read, from 5etools v2.38.0
const wandOfMagicMissiles: FiveToolsItem = {
  name: 'Wand of Magic Missiles',
  source: 'XDMG',
  srd52: true,
  type: 'WD|XDMG',
  rarity: 'uncommon',
  weight: 1,
  charges: 7,
  recharge: 'dawn',
  rechargeAmount: '{@dice 1d6 + 1}',
  attachedSpells: ['magic missile|xphb'],
};

const ringOfProtection: FiveToolsItem = {
  name: 'Ring of Protection',
  source: 'DMG',
  srd: true,
  type: 'RG',
  rarity: 'rare',
  reqAttune: true,
  bonusAc: '+1',
  bonusSavingThrow: '+1',
};

const staffOfTheWoodlands51: FiveToolsItem = {
  name: 'Staff of the Woodlands',
  source: 'DMG',
  srd: true,
  rarity: 'rare',
  reqAttune: 'by a druid',
  reqAttuneTags: [{ class: 'druid' }],
  weight: 4,
  weaponCategory: 'simple',
  property: ['V'],
  dmg1: '1d6',
  dmgType: 'B',
  dmg2: '1d8',
  bonusWeapon: '+2',
  bonusSpellAttack: '+2',
  staff: true,
  charges: 10,
  recharge: 'dawn',
  rechargeAmount: '{@dice 1d6 + 4}',
  entries: ['This staff can be wielded as a magic quarterstaff.'],
};

const potionOfHillGiantStrength: FiveToolsItem = {
  name: 'Potion of Hill Giant Strength',
  source: 'XDMG',
  srd52: true,
  type: 'P|XDMG',
  rarity: 'uncommon',
  weight: 0.5,
};

const rodOfLordlyMight: FiveToolsItem = {
  name: 'Rod of Lordly Might',
  source: 'DMG',
  srd: true,
  type: 'RD',
  typeAlt: 'M',
  rarity: 'legendary',
  reqAttune: true,
  weight: 2,
};

describe('itens mágicos: só as famílias da lista (#280)', () => {
  it('aceita a Poção de Cura e o Pergaminho de Magia nas duas edições', () => {
    expect(isSrdItem(healing, 'srd-5.2')).toBe(true);
    expect(isSrdItem(greaterHealing, 'srd-5.2')).toBe(true);
    expect(isSrdItem(scroll1of52, 'srd-5.2')).toBe(true);
    expect(isSrdItem(supremeHealing51, 'srd-5.1')).toBe(true);
    expect(isSrdItem(scroll1of51, 'srd-5.1')).toBe(true);
  });

  it('aceita poção, anel, varinha, bastão e cajado (parte 2)', () => {
    expect(isSrdItem(wandOfMagicMissiles, 'srd-5.2')).toBe(true);
    expect(isSrdItem(ringOfProtection, 'srd-5.1')).toBe(true);
    expect(isSrdItem(staffOfTheWoodlands51, 'srd-5.1')).toBe(true);
    expect(isSrdItem(potionOfHillGiantStrength, 'srd-5.2')).toBe(true);
    expect(isSrdItem(rodOfLordlyMight, 'srd-5.1')).toBe(true);
  });

  it('maravilhoso entra (parte 4), com a categoria "outro" e o nome do SRD', () => {
    expect(isSrdItem(cloak, 'srd-5.2')).toBe(true);
    expect(isSrdItem(haversack, 'srd-5.2')).toBe(true);
    expect(toItemData({ ...cloak, wondrous: true }).category).toBe('other');
    expect(toItemText(haversack).name).toBe('Handy Haversack');
  });

  it('instrumento e foco mágicos seguem a categoria do tipo', () => {
    const harp: FiveToolsItem = {
      name: 'Instrument of the Bards, Anstruth Harp',
      source: 'XDMG',
      srd52: true,
      type: 'INS|XPHB',
      rarity: 'very rare',
      reqAttune: 'by a bard',
    };
    expect(toItemData(harp).category).toBe('instrument');
    expect(toItemData({ ...harp, type: 'SCF|XPHB', focus: ['Wizard'] } as never).category).toBe(
      'focus',
    );
  });

  it('os campos novos dos maravilhosos não param a importação', () => {
    const fields = {
      wondrous: true,
      containerCapacity: { weight: [500] },
      bonusWeaponDamage: '+2',
      bonusProficiencyBonus: '+1',
      bonusSpellSaveDc: '+1',
      bonusAbilityCheck: '+1',
      conditionImmune: ['charmed'],
      seeAlsoDeck: ['Deck of Many Things|DMG'],
      seeAlsoVehicle: ['Apparatus of Kwalish|DMG'],
      alias: ['Iron Bands of Bilarro'],
    };
    expect(() => toItemData({ ...cloak, ...fields } as never)).not.toThrow();
    expect(() => toItemData({ ...cloak, newField: 1 } as never)).toThrow(/newField/);
  });

  it('anel, varinha e bastão são "outro"; poção é equipamento; cajado é arma', () => {
    expect(toItemData(ringOfProtection).category).toBe('other');
    expect(toItemData(wandOfMagicMissiles).category).toBe('other');
    expect(toItemData(rodOfLordlyMight).category).toBe('other');
    expect(toItemData(potionOfHillGiantStrength).category).toBe('gear');
    // The 2014 staffs have no type in 5etools, only the staff flag
    expect(toItemData(staffOfTheWoodlands51)).toMatchObject({
      category: 'weapon',
      damage: { dice: '1d6', type: 'bludgeoning' },
      versatile: '1d8',
      properties: ['V'],
    });
  });

  it('guarda as cargas e a recarga ao amanhecer, sem a tag do dado', () => {
    expect(toItemData(wandOfMagicMissiles)).toMatchObject({
      charges: 7,
      recharge: { at: 'dawn', amount: '1d6 + 1' },
    });
    const fixed = { ...wandOfMagicMissiles, rechargeAmount: 3 };
    expect(toItemData(fixed).recharge).toEqual({ at: 'dawn', amount: 3 });
    const none = { ...wandOfMagicMissiles, recharge: undefined, rechargeAmount: undefined };
    expect(toItemData(none)).toMatchObject({ charges: 7 });
    expect(toItemData(none)).not.toHaveProperty('recharge');
  });

  it('para em recarga que não é ao amanhecer ou em quantidade que não é dado', () => {
    expect(() => toItemData({ ...wandOfMagicMissiles, recharge: 'dusk' })).toThrow('recharge');
    expect(() =>
      toItemData({ ...wandOfMagicMissiles, rechargeAmount: 'half the charges' }),
    ).toThrow('recharge');
  });

  it('campo mecânico que o texto já descreve não para a importação', () => {
    expect(() => toItemData(ringOfProtection)).not.toThrow();
    expect(() => toItemData(staffOfTheWoodlands51)).not.toThrow();
  });

  it('item mágico da lista sem a flag do SRD fica de fora', () => {
    expect(isSrdItem({ ...healing, srd52: undefined }, 'srd-5.2')).toBe(false);
  });

  it('guarda a raridade', () => {
    expect(toItemData(healing)).toEqual({
      id: 'potion-of-healing',
      category: 'gear',
      value: 5000,
      weight: 0.5,
      rarity: 'common',
    });
    expect(toItemData(supremeHealing51)).toMatchObject({ rarity: 'very-rare' });
    expect(toItemData(plate)).not.toHaveProperty('rarity');
  });

  it('para em raridade que não conhece', () => {
    expect(() => toItemData({ ...healing, rarity: 'varies' })).toThrow('rarity');
  });

  it('guarda a sintonização; a restrição vai para o texto', () => {
    expect(toItemData(cloak)).toMatchObject({ rarity: 'uncommon', attunement: true });
    expect(toItemData(healing)).not.toHaveProperty('attunement');
    expect(toItemData(staffOfTheWoodlands51)).toMatchObject({ attunement: true });
    expect(toItemText(staffOfTheWoodlands51)).toEqual({
      name: 'Staff of the Woodlands',
      description: 'This staff can be wielded as a magic quarterstaff.',
      attunementBy: 'by a druid',
    });
    expect(toItemText(cloak)).not.toHaveProperty('attunementBy');
  });

  it('para em campo de item mágico que não conhece', () => {
    expect(() => toItemData({ ...healing, sentient: true } as FiveToolsItem)).toThrow(
      "fields the importer doesn't know",
    );
    // A mundane item is not checked: its other fields were never read
    expect(() => toItemData({ ...plate, sentient: true } as FiveToolsItem)).not.toThrow();
  });

  it('as poções de 2024 usam o nome da tabela do SRD 5.2.1', () => {
    expect(toItemText(greaterHealing).name).toBe('Potion of Healing (greater)');
    expect(toItemId(greaterHealing)).toBe('potion-of-healing-greater');
    expect(toItemId(supremeHealing51)).toBe('potion-of-supreme-healing');
  });

  it('a Poção de Cura de 2014 fica com o texto do equipamento do SRD 5.1', () => {
    const healing51: FiveToolsItem = {
      ...supremeHealing51,
      name: 'Potion of Healing',
      rarity: 'common',
      entries: [
        "You regain {@dice 2d4 + 2} hit points when you drink this potion. The potion's red liquid glimmers when agitated.",
      ],
    };
    expect(toItemText(healing51).description).toBe(
      "A character who drinks the magical red fluid in this vial regains {@dice 2d4 + 2} hit points. Drinking or administering a potion takes an action. The potion's red liquid glimmers when agitated.",
    );
  });

  it('o pergaminho de 2014 fica com a redação do SRD 5.1', () => {
    const { description } = toItemText(scroll1of51);
    expect(description).toContain('written in a mystical cipher');
    expect(description).toContain("The DC equals 10 + the spell's level.");
    expect(description).not.toContain('the scroll itself crumbles to dust');
    expect(description).toContain(
      "the copier must succeed on an Intelligence ({@skill Arcana}) check with a DC equal to 10 + the spell's level.",
    );
    expect(description).toContain('save DC of 13 and an attack bonus of {@hit 5}');
  });

  it('o pergaminho de 2024 fica com a redação do SRD 5.2.1', () => {
    const { description } = toItemText(scroll1of52);
    expect(description).toContain(
      "you make an ability check using your spellcasting ability to determine whether you cast the spell. The DC equals 10 plus the spell's level.",
    );
    expect(description).toContain(
      "When a spell is copied in this way, the copier must succeed on an Intelligence ({@skill Arcana|XPHB}) check with a DC equal to 10 plus the spell's level.",
    );
    expect(description).not.toContain('{@dc');
  });
});

const cleave: FiveToolsItemMastery = {
  name: 'Cleave',
  source: 'XPHB',
  srd52: true,
  entries: [
    "If you hit a creature with a melee attack roll using this weapon, you can make a melee attack roll with the weapon against a second creature within 5 feet of the first that is also within your reach. On a hit, the second creature takes the weapon's damage, but don't add your ability modifier to that damage unless that modifier is negative. You can make this extra attack only once per turn.",
  ],
};

const sap: FiveToolsItemMastery = {
  name: 'Sap',
  source: 'XPHB',
  srd52: true,
  entries: [
    'If you hit a creature with this weapon, that creature has {@variantrule Disadvantage|XPHB} on its next attack roll before the start of your next turn.',
  ],
};

describe('maestria de armas (2024)', () => {
  it('a arma guarda o id da maestria, sem o livro', () => {
    expect(toItemData({ ...longsword, mastery: ['Sap|XPHB'] })).toMatchObject({
      id: 'longsword',
      mastery: 'sap',
    });
  });

  it('arma sem maestria não ganha o campo', () => {
    expect(toItemData(longsword)).not.toHaveProperty('mastery');
  });

  it('para com mais de uma maestria', () => {
    expect(() => toItemData({ ...longsword, mastery: ['Sap|XPHB', 'Vex|XPHB'] })).toThrow(
      'mastery',
    );
  });

  it('converte a propriedade: id pelo nome e texto com as tags', () => {
    expect(toWeaponMastery(cleave)).toEqual({
      data: { id: 'cleave' },
      text: { name: 'Cleave', description: cleave.entries[0] },
    });
    expect(toWeaponMastery(sap).text.description).toContain('{@variantrule Disadvantage|XPHB}');
  });

  it('só aceita a propriedade do SRD 5.2', () => {
    expect(isSrdWeaponMastery(cleave)).toBe(true);
    expect(isSrdWeaponMastery({ ...cleave, srd52: undefined })).toBe(false);
    expect(isSrdWeaponMastery({ ...cleave, source: 'XDMG' })).toBe(false);
  });

  it('para em campo da propriedade que não conhece', () => {
    expect(() => toWeaponMastery({ ...cleave, foo: 1 } as FiveToolsItemMastery)).toThrow(
      "fields the importer doesn't know",
    );
  });
});

describe('texto compartilhado de um grupo (itemEntry, #280)', () => {
  const shared = [
    {
      name: 'Ring of Resistance',
      source: 'DMG',
      entriesTemplate: [
        'You have resistance to {{item.resist}} damage while wearing this ring. The ring is set with {{item.detail1}}.',
      ],
    },
    {
      name: 'Potion of Resistance',
      source: 'XDMG',
      entriesTemplate: [
        'When you drink this potion, you have {@variantrule Resistance|XPHB} to {{getFullImmRes item.resist}} damage for 1 hour.',
      ],
    },
  ];
  const ring: FiveToolsItem = {
    name: 'Ring of Acid Resistance',
    source: 'DMG',
    srd: true,
    type: 'RG',
    rarity: 'rare',
    resist: ['acid'],
    detail1: 'pearl',
    entries: ['{#itemEntry Ring of Resistance}'],
  };
  const potion: FiveToolsItem = {
    name: 'Potion of Fire Resistance',
    source: 'XDMG',
    srd52: true,
    type: 'P|XPHB',
    rarity: 'uncommon',
    resist: ['fire'],
    entries: ['{#itemEntry Potion of Resistance|XDMG}'],
  };

  it('troca a referência pelo texto do grupo, preenchido para o item', () => {
    expect(toItemText(withItemEntries(ring, shared)).description).toBe(
      'You have resistance to acid damage while wearing this ring. The ring is set with pearl.',
    );
    expect(toItemText(withItemEntries(potion, shared)).description).toBe(
      'When you drink this potion, you have {@variantrule Resistance|XPHB} to fire damage for 1 hour.',
    );
  });

  it('item sem referência fica igual', () => {
    expect(withItemEntries(rope, shared)).toBe(rope);
  });

  it('para em grupo que não existe e em campo de molde que não conhece', () => {
    expect(() =>
      withItemEntries({ ...ring, entries: ['{#itemEntry Ioun Stone|XDMG}'] }, shared),
    ).toThrow('Ioun Stone');
    expect(() => withItemEntries({ ...ring, detail1: undefined }, shared)).toThrow('item.detail1');
  });
});

describe('nome e texto do SRD nos itens mágicos da parte 2 (#280)', () => {
  const staffOfWithering52: FiveToolsItem = {
    name: 'Staff of Withering',
    source: 'XDMG',
    srd52: true,
    rarity: 'rare',
    reqAttune: 'by a cleric, druid, or warlock',
  };
  const hillGiant52: FiveToolsItem = {
    name: 'Potion of Hill Giant Strength',
    source: 'XDMG',
    srd52: true,
    type: 'P|XPHB',
    rarity: 'uncommon',
    entries: [
      "This potion's transparent liquid has floating in it a sliver of fingernail from a hill giant.",
    ],
  };

  it('o Cajado do Definhamento de 2024 pede sintonização sem restrição, como no SRD 5.2.1', () => {
    expect(toItemData(staffOfWithering52)).toMatchObject({ attunement: true });
    expect(toItemText(staffOfWithering52)).not.toHaveProperty('attunementBy');
    expect(() => toItemText({ ...staffOfWithering52, reqAttune: true })).toThrow('attunement');
  });

  it('as poções de força de gigante de 2024 usam o nome e o texto da tabela do SRD 5.2.1', () => {
    expect(toItemId(hillGiant52)).toBe('potion-of-giant-strength-hill');
    expect(toItemText(hillGiant52)).toEqual({
      name: 'Potion of Giant Strength (hill)',
      description:
        "This potion's transparent liquid has floating in it a sliver of light resembling a giant's fingernail.",
    });
  });
});

// --- Parte 3: armas e armaduras mágicas (#280) -------------------------------------------------

const daggerOfVenom51: FiveToolsItem = {
  name: 'Dagger of Venom',
  source: 'DMG',
  srd: true,
  baseItem: 'dagger|phb',
  type: 'M',
  rarity: 'rare',
  weight: 1,
  weaponCategory: 'simple',
  property: ['F', 'L', 'T'],
  range: '20/60',
  dmg1: '1d4',
  dmgType: 'P',
  bonusWeapon: '+1',
  entries: ['You gain a +1 bonus to attack and damage rolls made with this magic weapon.'],
};

const daggerOfVenom52: FiveToolsItem = {
  name: 'Dagger of Venom',
  source: 'XDMG',
  srd52: true,
  baseItem: 'dagger|xphb',
  type: 'M|XPHB',
  rarity: 'rare',
  weight: 1,
  weaponCategory: 'simple',
  property: ['F|XPHB', 'L|XPHB', 'T|XPHB'],
  mastery: ['Nick|XPHB'],
  range: '20/60',
  dmg1: '1d4',
  dmgType: 'P',
  bonusWeapon: '+1',
  entries: ['You gain a +1 bonus to attack rolls and damage rolls made with this magic weapon.'],
  classFeatures: ['replicate magic item|artificer|efa|2|efa'],
};

const dwarvenPlate51: FiveToolsItem = {
  name: 'Dwarven Plate',
  source: 'DMG',
  srd: true,
  baseItem: 'plate armor|phb',
  type: 'HA',
  rarity: 'very rare',
  weight: 65,
  ac: 18,
  strength: '15',
  bonusAc: '+2',
  stealth: true,
  entries: ['While wearing this armor, you gain a +2 bonus to AC.'],
};

const sunBlade52: FiveToolsItem = {
  name: 'Sun Blade',
  source: 'XDMG',
  srd52: true,
  baseItem: 'longsword|xphb',
  type: 'M|XPHB',
  rarity: 'rare',
  reqAttune: true,
  weight: 3,
  property: ['F|XPHB', 'V|XPHB'],
  mastery: ['Sap|XPHB'],
  dmg1: '1d8',
  dmgType: 'R',
  dmg2: '1d10',
  entries: ['This item appears to be a sword hilt.'],
  light: [{ bright: 15, dim: 30 }],
};

// Mundane SRD items a variant can be made from (only the fields the match reads)
const bases51: FiveToolsItem[] = [
  {
    name: 'Longsword',
    source: 'PHB',
    srd: true,
    type: 'M',
    weapon: true,
    sword: true,
    dmgType: 'S',
    weaponCategory: 'martial',
  },
  {
    name: 'Scimitar',
    source: 'PHB',
    srd: true,
    type: 'M',
    weapon: true,
    sword: true,
    dmgType: 'S',
    weaponCategory: 'martial',
  },
  {
    name: 'Rapier',
    source: 'PHB',
    srd: true,
    type: 'M',
    weapon: true,
    sword: true,
    dmgType: 'P',
    weaponCategory: 'martial',
  },
  {
    name: 'Dagger',
    source: 'PHB',
    srd: true,
    type: 'M',
    weapon: true,
    dmgType: 'P',
    weaponCategory: 'simple',
  },
  {
    name: 'Net',
    source: 'PHB',
    srd: true,
    type: 'R',
    weapon: true,
    net: true,
    weaponCategory: 'martial',
  },
  { name: 'Hide Armor', source: 'PHB', srd: true, type: 'MA', armor: true },
  { name: 'Chain Mail', source: 'PHB', srd: true, type: 'HA', armor: true },
  { name: 'Leather Armor', source: 'PHB', srd: true, type: 'LA', armor: true },
  { name: 'Shield', source: 'PHB', srd: true, type: 'S' },
];

const bases52: FiveToolsItem[] = [
  {
    name: 'Battleaxe',
    source: 'XPHB',
    srd52: true,
    type: 'M|XPHB',
    weapon: true,
    axe: true,
    weaponCategory: 'martial',
  },
  {
    name: 'Greataxe',
    source: 'XPHB',
    srd52: true,
    type: 'M|XPHB',
    weapon: true,
    axe: true,
    weaponCategory: 'martial',
  },
  {
    name: 'Halberd',
    source: 'XPHB',
    srd52: true,
    type: 'M|XPHB',
    weapon: true,
    weaponCategory: 'martial',
  },
  {
    name: 'Handaxe',
    source: 'XPHB',
    srd52: true,
    type: 'M|XPHB',
    weapon: true,
    axe: true,
    weaponCategory: 'simple',
  },
  { name: 'Leather Armor', source: 'XPHB', srd52: true, type: 'LA|XPHB', armor: true },
  { name: 'Plate Armor', source: 'XPHB', srd52: true, type: 'HA|XPHB', armor: true },
];

const flameTongue51: FiveToolsMagicVariant = {
  name: 'Flame Tongue',
  type: 'GV|DMG',
  requires: [{ sword: true }],
  inherits: {
    namePrefix: 'Flame Tongue ',
    source: 'DMG',
    srd: true,
    rarity: 'rare',
    reqAttune: true,
    entries: ["You can use a bonus action to speak this magic sword's command word."],
    light: [{ bright: 40, dim: 80 }],
  },
};

const plus1Weapon51: FiveToolsMagicVariant = {
  name: '+1 Weapon',
  type: 'GV|DMG',
  requires: [{ weapon: true }],
  excludes: { net: true },
  inherits: {
    namePrefix: '+1 ',
    source: 'DMG',
    srd: true,
    rarity: 'uncommon',
    bonusWeapon: '+1',
    entries: [
      'You have a {=bonusWeapon} bonus to attack and damage rolls made with this magic weapon.',
    ],
  },
};

const plus2Shield51: FiveToolsMagicVariant = {
  name: '+2 Shield (*)',
  type: 'GV|DMG',
  requires: [{ type: 'S' }, { type: 'S|XPHB' }],
  entries: [
    '{@note * This generic variant has the same name and source as the item {@item +2 shield}}.',
    "While holding this shield, you have a +2 bonus to AC. This bonus is in addition to the shield's normal bonus to AC.",
  ],
  inherits: {
    namePrefix: '+2 ',
    source: 'DMG',
    srd: true,
    rarity: 'rare',
    bonusAc: '+2',
    entries: ['While holding this shield, you have a {=bonusAc} bonus to AC.'],
  },
};

const fireResistance52: FiveToolsMagicVariant = {
  name: 'Armor of Fire Resistance',
  type: 'GV|XDMG',
  requires: [{ type: 'LA|XPHB' }, { type: 'MA|XPHB' }, { type: 'HA|XPHB' }],
  inherits: {
    nameSuffix: ' of Fire Resistance',
    source: 'XDMG',
    srd52: true,
    resist: ['fire'],
    rarity: 'rare',
    reqAttune: true,
    hasRefs: true,
    entries: ['{#itemEntry Armor of Resistance|XDMG}'],
  },
};

const berserkerAxe52: FiveToolsMagicVariant = {
  name: 'Berserker Axe',
  type: 'GV|XDMG',
  requires: [
    { name: 'Battleaxe', source: 'XPHB' },
    { name: 'Greataxe', source: 'XPHB' },
    { name: 'Halberd', source: 'XPHB' },
  ],
  inherits: {
    namePrefix: 'Berserker ',
    source: 'XDMG',
    srd52: true,
    rarity: 'rare',
    reqAttune: true,
    curse: true,
    bonusWeapon: '+1',
    entries: ['You gain a +1 bonus to attack rolls and damage rolls made with this magic weapon.'],
  },
};

describe('armas e armaduras mágicas com nome (#280, parte 3)', () => {
  it('entram nas duas edições', () => {
    expect(isSrdItem(daggerOfVenom51, 'srd-5.1')).toBe(true);
    expect(isSrdItem(daggerOfVenom52, 'srd-5.2')).toBe(true);
    expect(isSrdItem(dwarvenPlate51, 'srd-5.1')).toBe(true);
  });

  it('a arma guarda o dano, as propriedades e a maestria da base', () => {
    expect(toItemData(daggerOfVenom51)).toEqual({
      id: 'dagger-of-venom',
      category: 'weapon',
      weight: 1,
      damage: { dice: '1d4', type: 'piercing' },
      properties: ['F', 'L', 'T'],
      range: '20/60',
      rarity: 'rare',
      weaponBonus: 1,
    });
    expect(toItemData(daggerOfVenom52)).toMatchObject({
      damage: { dice: '1d4', type: 'piercing' },
      properties: ['F', 'L', 'T'],
      mastery: 'nick',
    });
  });

  it('a armadura guarda a CA, a Força e a desvantagem em Furtividade da base', () => {
    expect(toItemData(dwarvenPlate51)).toMatchObject({
      category: 'armor',
      ac: 18,
      strength: 15,
      stealthDisadvantage: true,
      rarity: 'very-rare',
    });
  });

  it('dano de tipo que não é de arma comum (Lâmina Solar: radiante)', () => {
    expect(toItemData(sunBlade52)).toMatchObject({
      damage: { dice: '1d8', type: 'radiant' },
      versatile: '1d10',
      attunement: true,
    });
  });
});

describe('variantes genéricas (#280, parte 3)', () => {
  it('só aceita a variante do SRD do livro pedido', () => {
    expect(isSrdVariant(flameTongue51, 'srd-5.1')).toBe(true);
    expect(isSrdVariant(flameTongue51, 'srd-5.2')).toBe(false);
    expect(isSrdVariant(fireResistance52, 'srd-5.2')).toBe(true);
    const notSrd = { ...flameTongue51, inherits: { ...flameTongue51.inherits, srd: undefined } };
    expect(isSrdVariant(notSrd, 'srd-5.1')).toBe(false);
  });

  it('a Barda (equipamento comum do 5.1) entra como variante sem raridade, de qualquer armadura', () => {
    const barding: FiveToolsMagicVariant = {
      name: 'Barding',
      type: 'GV|DMG',
      requires: [{ armor: true }],
      inherits: {
        nameSuffix: ' Barding',
        nameRemove: ' Armor',
        source: 'PHB',
        page: 157,
        srd: true,
        basicRules: true,
        type: 'TAH',
        rarity: 'none',
        weightMult: 2,
        weightExpression: '[[baseItem.weight]] * 2',
        valueMult: 4,
        valueExpression: '[[baseItem.value]] * 4',
        barding: true,
        entries: [
          'Any type of armor shown on the Armor table in this chapter can be purchased as barding.',
        ],
      } as never,
    };
    expect(isSrdVariant(barding, 'srd-5.1')).toBe(true);
    const item = toVariantItem(barding, bases51);
    expect(toItemData(item)).toEqual({
      id: 'barding',
      category: 'armor',
      appliesTo: { kind: 'armor' },
    });
    // the SRD 5.1 lists barding with the armor, not in a chapter of its own (p. 71)
    expect(toItemText(item).description).toBe(
      'Any type of armor shown on the Armor table can be purchased as barding.',
    );
  });

  it('vira um item só, sem dano, com o que aceita como base', () => {
    const item = toVariantItem(flameTongue51, bases51);
    expect(toItemData(item)).toEqual({
      id: 'flame-tongue',
      category: 'weapon',
      rarity: 'rare',
      attunement: true,
      appliesTo: { kind: 'weapon', only: ['longsword', 'rapier', 'scimitar'] },
    });
    expect(toItemText(item).name).toBe('Flame Tongue');
  });

  it('base que é toda arma vira só o tipo; a exceção vai em except', () => {
    // A variant the SRD doesn't correct (the "+1 Weapon" of 2014 is "any", see below)
    const anyButNet = { ...plus1Weapon51, name: 'Weapon of Testing' };
    expect(toItemData(toVariantItem(anyButNet, bases51)).appliesTo).toEqual({
      kind: 'weapon',
      except: ['net'],
    });
    const item = toVariantItem(plus1Weapon51, bases51);
    expect(toItemData(item)).toMatchObject({ id: '1-weapon' });
    expect(toItemText(item).description).toBe(
      'You have a +1 bonus to attack and damage rolls made with this magic weapon.',
    );
  });

  it('foco com categoria de arma (o Cajado arcano de 2024) não é base', () => {
    const staff: FiveToolsItem = {
      name: 'Staff',
      source: 'XPHB',
      srd52: true,
      type: 'SCF|XPHB',
      weaponCategory: 'simple',
    };
    const anyWeapon: FiveToolsMagicVariant = {
      ...berserkerAxe52,
      requires: [{ weaponCategory: 'simple' }, { weaponCategory: 'martial' }],
    };
    expect(toItemData(toVariantItem(anyWeapon, [...bases52, staff])).appliesTo).toEqual({
      kind: 'weapon',
    });
  });

  it('campo que cancela o da base para, menos na Armadura de Mithral (lista nomeada)', () => {
    const cancels = (name: string) =>
      toVariantItem(
        {
          ...plus1Weapon51,
          name,
          requires: [{ armor: true }],
          excludes: undefined,
          inherits: { ...plus1Weapon51.inherits, strength: null, stealth: false } as never,
        },
        bases51,
      );
    expect(() => cancels('Feather Armor')).toThrow(/cancels/);
    expect(toItemData(cancels('Mithral Armor'))).not.toHaveProperty('strength');
  });

  it('cargas sorteadas quando o item é achado (Lâmina da Sorte) ficam só no texto', () => {
    const luckBlade: FiveToolsMagicVariant = {
      ...flameTongue51,
      name: 'Luck Blade',
      inherits: { ...flameTongue51.inherits, charges: '{@dice 1d4 - 1}' as never },
    };
    expect(toItemData(toVariantItem(luckBlade, bases51)).charges).toBeUndefined();
    expect(() =>
      toItemData(
        toVariantItem(
          { ...luckBlade, inherits: { ...luckBlade.inherits, charges: 'many' as never } },
          bases51,
        ),
      ),
    ).toThrow(/charges/);
  });

  it('base pelo nome', () => {
    expect(toItemData(toVariantItem(berserkerAxe52, bases52)).appliesTo).toEqual({
      kind: 'weapon',
      only: ['battleaxe', 'greataxe', 'halberd'],
    });
  });

  it('armadura de qualquer tipo; o texto do grupo é preenchido depois (itemEntry)', () => {
    const item = toVariantItem(fireResistance52, bases52);
    expect(toItemData(item).appliesTo).toEqual({ kind: 'armor' });
    expect(item.resist).toEqual(['fire']);
    expect(item.entries).toEqual(['{#itemEntry Armor of Resistance|XDMG}']);
  });

  it('o "(*)" sai do nome e a nota do 5etools sai do texto', () => {
    const item = toVariantItem(plus2Shield51, bases51);
    expect(toItemText(item)).toEqual({
      name: '+2 Shield',
      description:
        "While holding this shield, you have a +2 bonus to AC. This bonus is in addition to the shield's normal bonus to AC.",
    });
    expect(toItemData(item)).toMatchObject({
      id: '2-shield',
      category: 'shield',
      appliesTo: { kind: 'shield' },
    });
  });

  it('para em requires que não sabe traduzir, em base que não existe e em campo desconhecido', () => {
    expect(() =>
      toVariantItem({ ...flameTongue51, requires: [{ hammer: true }] }, bases51),
    ).toThrow(/requires/);
    expect(() =>
      toVariantItem({ ...berserkerAxe52, requires: [{ name: 'Glaive', source: 'XPHB' }] }, bases52),
    ).toThrow(/no base/);
    expect(() => toVariantItem({ ...flameTongue51, cursed: true } as never, bases51)).toThrow(
      /fields/,
    );
    expect(() =>
      toVariantItem(
        {
          ...plus1Weapon51,
          inherits: { ...plus1Weapon51.inherits, entries: ['A {=weird} bonus'] },
        },
        bases51,
      ),
    ).toThrow(/weird/);
  });

  it('para em requires ou excludes com lista, que o 5etools já usa fora do SRD', () => {
    expect(() =>
      toVariantItem({ ...flameTongue51, excludes: { name: ['Net', 'Whip'] } }, bases51),
    ).toThrow(/list/);
    expect(() =>
      toVariantItem(
        { ...flameTongue51, requires: [{ name: ['Longsword', 'Shortsword'] }] },
        bases51,
      ),
    ).toThrow(/list/);
  });
});

describe('texto do SRD nas armas e armaduras da parte 3 (#280)', () => {
  it('2014: o dano crítico é o do SRD 5.1 (2d6), sem a nota do 5etools', () => {
    const mace: FiveToolsItem = {
      name: 'Mace of Smiting',
      source: 'DMG',
      srd: true,
      type: 'M',
      rarity: 'rare',
      entries: [
        "When you roll a 20 on an attack roll made with this weapon, the target takes an extra 7 bludgeoning damage, or an extra 14 bludgeoning damage if it's a construct. If a construct has 25 hit points or fewer after taking this damage, it is destroyed.",
        '{@note Note: According to the SRD, it is an extra {@damage 2d6} and {@damage 4d6} bludgeoning damage, although {@link this is incorrect|https://rpg.stackexchange.com/a/174522/53884}}.',
      ],
    };
    expect(toItemText(mace).description).toBe(
      "When you roll a 20 on an attack roll made with this weapon, the target takes an extra {@damage 2d6} bludgeoning damage, or {@damage 4d6} bludgeoning damage if it's a construct. If a construct has 25 hit points or fewer after taking this damage, it is destroyed.",
    );
  });

  it('2024: "a propriedade Arremesso", como o SRD 5.2.1 escreve', () => {
    const thrower: FiveToolsItem = {
      name: 'Dwarven Thrower',
      source: 'XDMG',
      srd52: true,
      type: 'M|XPHB',
      rarity: 'very rare',
      entries: [
        'It has {@itemProperty T|XPHB|Thrown} with a normal range of 20 feet and a long range of 60 feet.',
      ],
    };
    expect(toItemText(thrower).description).toBe(
      'It has the {@itemProperty T|XPHB|Thrown} property with a normal range of 20 feet and a long range of 60 feet.',
    );
  });

  it('2024: a munição +1 sem o preço que o 5etools acrescenta', () => {
    const ammo = toVariantItem(
      {
        name: '+1 Ammunition',
        type: 'GV|XDMG',
        requires: [{ type: 'A|XPHB' }],
        entries: [
          'You have a +1 bonus to attack and damage rolls made with this piece of magic ammunition.',
          'Ten pieces of this ammunition are equivalent in value to a potion of the same rarity {@note ({@table Magic Item Values by Rarity; Magic Item Rarities and Values|XDMG|200 GP})}.',
        ],
        inherits: { source: 'XDMG', srd52: true, rarity: 'uncommon', bonusWeapon: '+1' },
      },
      [{ name: 'Arrow', source: 'XPHB', srd52: true, type: 'A|XPHB', arrow: true }],
    );
    expect(toItemText(ammo).description).toBe(
      'You have a +1 bonus to attack rolls and damage rolls made with this piece of magic ammunition.\nTen pieces of this ammunition are equivalent in value to a potion of the same rarity.',
    );
  });
});

describe('base da variante como o SRD escreve (#280, parte 3)', () => {
  it('2014: Arma +1 é "Weapon (any)", com a rede; a Flecha Assassina é só flecha', () => {
    expect(toItemData(toVariantItem(plus1Weapon51, bases51)).appliesTo).toEqual({ kind: 'weapon' });
    const arrowOfSlaying: FiveToolsMagicVariant = {
      name: 'Arrow of Slaying (*)',
      type: 'GV|DMG',
      requires: [{ arrow: true }, { bolt: true }],
      inherits: { source: 'DMG', srd: true, rarity: 'very rare', entries: ['An arrow.'] },
    };
    const ammo: FiveToolsItem[] = [
      { name: 'Arrows (20)', source: 'PHB', srd: true, type: 'A', arrow: true },
      { name: 'Crossbow Bolts (20)', source: 'PHB', srd: true, type: 'A', bolt: true },
    ];
    expect(toItemData(toVariantItem(arrowOfSlaying, ammo)).appliesTo).toEqual({
      kind: 'ammunition',
      only: ['arrows-20'],
    });
  });

  it('para quando o 5etools deixa de diferir do SRD', () => {
    expect(() => toVariantItem({ ...plus1Weapon51, excludes: undefined }, bases51)).toThrow(
      /no longer/,
    );
    const arrowOnly: FiveToolsMagicVariant = {
      name: 'Arrow of Slaying (*)',
      type: 'GV|DMG',
      requires: [{ arrow: true }],
      inherits: { source: 'DMG', srd: true, rarity: 'very rare', entries: ['An arrow.'] },
    };
    const ammo: FiveToolsItem[] = [
      { name: 'Arrows (20)', source: 'PHB', srd: true, type: 'A', arrow: true },
    ];
    expect(() => toVariantItem(arrowOnly, ammo)).toThrow(/no longer/);
  });

  it('a lista do SRD entra na lista de nomes que a importação precisa ver', () => {
    expect(unseenListedItems('srd-5.1', [])).toEqual(
      expect.arrayContaining(['Arrow of Slaying', '+1 Weapon', 'Vicious Weapon']),
    );
  });
});
