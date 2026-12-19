import { contentIdFromName } from '@shared/content/content-key';
import type { ItemCategory, ItemData, ItemText } from '@shared/systems/dnd5e/content/item.schema';
import type {
  WeaponMasteryData,
  WeaponMasteryText,
} from '@shared/systems/dnd5e/content/weapon-mastery.schema';

import { toGm } from './5etools-common';
import { type Entry, renderEntries } from './5etools-spells';

/*
 * Converts 5etools items (data/items-base.json and items.json) and the weapon mastery properties
 * (`itemMastery` in items-base.json) to the content format. Only the fields the conversion reads
 * are typed.
 */

export interface FiveToolsItem {
  name: string;
  source: string;
  /** The SRD 5.2 item (on the 2024 books'). A text when the SRD calls it by another name. */
  srd52?: boolean | string;
  /** The SRD 5.1 item (on the 2014 books'). A text when the SRD calls it by another name. */
  srd?: boolean | string;
  /** `none` or missing for mundane items. */
  rarity?: string;
  /** `true`, or who can attune, e.g. `"by a cleric"`. */
  reqAttune?: boolean | string;
  /** Item type code, with the source after a `|` in the 2024 book, e.g. `HA|XPHB`. */
  type?: string;
  /** In copper pieces. */
  value?: number;
  /** In pounds. */
  weight?: number;
  ac?: number;
  /** A number written as text, e.g. `"15"`. */
  strength?: string;
  stealth?: boolean;
  dmg1?: string;
  dmg2?: string;
  dmgType?: string;
  /** A code, or an object with the code in `uid` (e.g. the Lance's two-handed note). */
  property?: (string | { uid: string })[];
  range?: string;
  /** 2024 weapons: the mastery property, with its source, e.g. `["Sap|XPHB"]`. */
  mastery?: string[];
  poison?: boolean;
  /** How the poison is delivered, e.g. `["ingested"]`. */
  poisonTypes?: string[];
  packContents?: unknown[];
  entries?: Entry[];
  /**
   * Magic items with charges: how many. A die roll with its tag when they're rolled once, when the
   * item is found (`{@dice 1d4 - 1}`, the Luck Blade).
   */
  charges?: number | string;
  /** When the charges come back: always `dawn` in the SRD. */
  recharge?: string;
  /** How many come back: a die roll with its tag, `{@dice 1d6 + 1}`, or a number. */
  rechargeAmount?: string | number;
  /** The 2014 staffs have no type, only this flag. */
  staff?: boolean;
  /** Wondrous items have no type, only this flag. */
  wondrous?: boolean;
  /** Magic items: fields the conversion knows and doesn't use. */
  tier?: string;
  spellScrollLevel?: number;
  /** Magic items: mechanics the text already describes, not modeled yet (see NOT_MODELED). */
  attachedSpells?: unknown;
  bonusAc?: string;
  bonusSavingThrow?: string;
  bonusSpellAttack?: string;
  bonusWeapon?: string;
  /** Damage types the item gives resistance to, e.g. `["acid"]`. */
  resist?: string[];
  /** The gem or color in the name, e.g. `pearl`. */
  detail1?: string;
  reqAttuneTags?: unknown[];
  classFeatures?: string[];
  light?: unknown[];
  curse?: boolean;
  vulnerable?: string[];
  typeAlt?: string;
  weaponCategory?: string;
  baseItem?: string;
  /** Mundane items: the groups a magic variant's `requires` names, e.g. `sword`. */
  weapon?: boolean;
  armor?: boolean;
  sword?: boolean;
  axe?: boolean;
  arrow?: boolean;
  bolt?: boolean;
  net?: boolean;
  /** Set by toVariantItem: what a generic magic variant is made from. */
  appliesTo?: ItemData['appliesTo'];
}

/**
 * The SRD books the items are imported for: content folder -> 5etools sources and SRD flag. The
 * player's book has the common items; the master's has the poisons, the 2014 ships and the magic
 * items.
 */
const BOOKS = {
  'srd-5.1': { sources: ['PHB', 'DMG'], flag: 'srd' },
  'srd-5.2': { sources: ['XPHB', 'XDMG'], flag: 'srd52' },
} as const;

export type ItemBook = keyof typeof BOOKS;

const BOOK_IDS = Object.keys(BOOKS) as ItemBook[];

const isFrom = (item: FiveToolsItem, book: ItemBook) =>
  (BOOKS[book].sources as readonly string[]).includes(item.source);

const bookOf = (item: FiveToolsItem) => BOOK_IDS.find((book) => isFrom(item, book));

const SCROLL_LEVELS = {
  'srd-5.1': [
    'Cantrip',
    ...['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'].map((n) => `${n} Level`),
  ],
  'srd-5.2': ['Cantrip', ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Level ${n}`)],
} as const satisfies Record<ItemBook, readonly string[]>;

const scrolls = (book: ItemBook) => SCROLL_LEVELS[book].map((level) => `Spell Scroll (${level})`);

/** Magic items the import must see in both books: if one goes missing, the import stops. */
const EXPECTED_MAGIC: Readonly<Record<ItemBook, readonly string[]>> = {
  'srd-5.1': [
    'Potion of Healing',
    ...scrolls('srd-5.1'),
    'Wand of Magic Missiles',
    'Sun Blade',
    '+1 Weapon',
    'Flame Tongue',
    'Bag of Holding',
  ],
  'srd-5.2': [
    'Potion of Healing',
    ...scrolls('srd-5.2'),
    'Wand of Magic Missiles',
    'Sun Blade',
    '+1 Weapon',
    'Flame Tongue',
    'Bag of Holding',
  ],
};

const GIANTS = ['hill', 'frost', 'stone', 'fire', 'cloud', 'storm'];

/**
 * Items 5etools flags with `true` whose name in the SRD is another: the SRD 5.2.1 names the
 * stronger potions in the Potions of Healing table, "Potion of Healing (greater)".
 */
const SRD_NAMES: Readonly<Record<ItemBook, Readonly<Record<string, string>>>> = {
  'srd-5.1': {},
  'srd-5.2': {
    'Potion of Greater Healing': 'Potion of Healing (greater)',
    'Potion of Superior Healing': 'Potion of Healing (superior)',
    'Potion of Supreme Healing': 'Potion of Healing (supreme)',
    // The Potion (p. 235) and Belt (p. 211) of Giant Strength tables name frost and stone in one
    // row; each stays an item
    ...Object.fromEntries(
      ['Potion', 'Belt'].flatMap((kind) =>
        GIANTS.map((giant) => [
          `${kind} of ${giant[0].toUpperCase()}${giant.slice(1)} Giant Strength`,
          `${kind} of Giant Strength (${giant})`,
        ]),
      ),
    ),
  },
};

interface SrdFix {
  /** A pattern replaces its first match; a text replaces every occurrence. */
  from: string | RegExp;
  to: string;
}

/*
 * 5etools writes one Spell Scroll per spell level, with that level's numbers in the text; the SRD
 * has one entry and a table. The save DC and attack bonus stay per level (the table's row); the two
 * DCs the SRD gives as a formula go back to the SRD's sentence.
 */
const scrollFixes51 = (level: string): SrdFix[] => [
  { from: 'written as a mystical cipher', to: 'written in a mystical cipher' },
  { from: /The DC is \d+\./, to: "The DC equals 10 + the spell's level." },
  {
    from: '\nOnce the spell is cast, the words on the scroll fade, and the scroll itself crumbles to dust.',
    to: '',
  },
  // 5etools leaves the copying paragraph out of the cantrip scroll
  ...(level === 'Cantrip'
    ? []
    : [
        {
          from: /succeed on a \{@dc \d+\} Intelligence \(\{@skill Arcana\}\) check\./,
          to: "succeed on an Intelligence ({@skill Arcana}) check with a DC equal to 10 + the spell's level.",
        },
      ]),
];

const scrollFixes52 = (level: string): SrdFix[] => [
  {
    from: /you make a \{@dc \d+\} ability check using your spellcasting ability to determine whether you cast the spell\./,
    to: "you make an ability check using your spellcasting ability to determine whether you cast the spell. The DC equals 10 plus the spell's level.",
  },
  ...(level === 'Cantrip'
    ? []
    : [
        {
          from: /When a level \d spell is copied in this way, the copier must succeed on a \{@dc \d+\} Intelligence \(\{@skill Arcana\|XPHB\}\)\./,
          to: "When a spell is copied in this way, the copier must succeed on an Intelligence ({@skill Arcana|XPHB}) check with a DC equal to 10 plus the spell's level.",
        },
      ]),
];

const scrollFixes = (book: ItemBook, fixes: (level: string) => SrdFix[]) =>
  Object.fromEntries(SCROLL_LEVELS[book].map((level) => [`Spell Scroll (${level})`, fixes(level)]));

/**
 * 5etools writes the DMG errata's fixed damage on a 20 and a note that the SRD 5.1 gives dice; the
 * SRD 5.1 is the one that stays (#280, part 3).
 */
const SRD51_DICE_NOTE: SrdFix = { from: /\n\{@note Note: According to the SRD[^\n]*/, to: '' };

/** The SRD 5.2.1 writes "the Thrown property" where 5etools has the tag alone. */
const propertyFix = (code: string, name: string): SrdFix => ({
  from: `{@itemProperty ${code}|XPHB|${name}}`,
  to: `the {@itemProperty ${code}|XPHB|${name}} property`,
});

/** The +1, +2 and +3 rows of the SRD 5.2.1 tables, in its words (pp. 209, 210 and 253). */
const bonusFixes52 = Object.fromEntries(
  [1, 2, 3].flatMap((n) => [
    [
      `+${n} Ammunition`,
      [
        { from: 'attack and damage rolls', to: 'attack rolls and damage rolls' },
        // 5etools adds the price from the paid book's table
        { from: / \{@note \(\{@table Magic Item Values[^}]*\}\)\}/, to: '' },
      ],
    ],
    [`+${n} Weapon`, [{ from: 'attack and damage rolls', to: 'attack rolls and damage rolls' }]],
    [`+${n} Armor`, [{ from: 'bonus to AC', to: 'bonus to Armor Class' }]],
  ]),
) as Record<string, SrdFix[]>;

/** "19 or higher" in the SRD's words, for the items that set an ability score. */
const abilityFixes = (fixes: Record<string, [string, string]>) =>
  Object.fromEntries(
    Object.entries(fixes).map(([name, [from, to]]) => [name, [{ from, to }]]),
  ) as Record<string, SrdFix[]>;

/**
 * The same fixes for every item of a group the SRD writes as one entry (decision 22): 5etools
 * repeats the group's paragraphs in each item, with the book's wording.
 */
const groupFixes = (names: readonly string[], fixes: readonly SrdFix[]) =>
  Object.fromEntries(names.map((name) => [name, fixes])) as Record<string, readonly SrdFix[]>;

const HORNS = ['Brass', 'Bronze', 'Iron', 'Silver'].map((metal) => `Horn of Valhalla, ${metal}`);
const GOLEM_MANUALS = ['Clay', 'Flesh', 'Iron', 'Stone'].map(
  (golem) => `Manual of ${golem} Golems`,
);
const SEE_MONSTERS = '“Monsters”';

/** The SRDs call it the handy haversack: the wizard's name is the book's, so the link drops it too. */
const HAVERSACK_51: SrdFix = {
  from: "{@item Heward's handy haversack}",
  to: '{@item handy haversack}',
};
const HAVERSACK_52: SrdFix = {
  from: "{@item Heward's Handy Haversack|XDMG}",
  to: '{@item Handy Haversack|XDMG}',
};

/** The Iron Flask table of the SRD 5.1 (p. 228). */
const IRON_FLASK_51 = [
  'd100 | Contents',
  '01-50 | Empty',
  '51-54 | Demon (type 1)',
  '55-58 | Demon (type 2)',
  '59-62 | Demon (type 3)',
  '63-64 | Demon (type 4)',
  '65 | Demon (type 5)',
  '66 | Demon (type 6)',
  '67 | {@creature Deva}',
  '68-69 | Devil (greater)',
  '70-73 | Devil (lesser)',
  '74-75 | {@creature Djinni}',
  '76-77 | {@creature Efreeti}',
  '78-83 | Elemental (any)',
  '84-86 | {@creature Invisible stalker}',
  '87-90 | {@creature Night hag}',
  '91 | {@creature Planetar}',
  '92-95 | {@creature Salamander}',
  '96 | {@creature Solar}',
  // The block is "Succubus/Incubus" (p. 349): its id is succubus-incubus
  '97-99 | {@creature Succubus/Incubus||Succubus/incubus}',
  '100 | {@creature Xorn}',
].join('\n');

/**
 * Where the 5etools text (DMG/XDMG) isn't the SRD's: names the SRD doesn't use, a sentence from
 * the paid book and typos, by the item's 5etools name. Each `from` was found by comparing every
 * sentence with the SRD 5.1 and 5.2.1 PDFs (plan 2026-12-04-venenos-e-pocoes-em-arquivo). If
 * 5etools stops having one, the import stops.
 */
const SRD_FIXES: Readonly<Record<ItemBook, Readonly<Record<string, readonly SrdFix[]>>>> = {
  'srd-5.1': {
    'Carrion Crawler Mucus': [{ from: '{@creature carrion crawler}', to: 'crawler' }],
    // The SRD 5.1 describes the common potion with the adventuring gear, as the XDMG entry does
    'Potion of Healing': [
      {
        from: 'You regain {@dice 2d4 + 2} hit points when you drink this potion.',
        to: 'A character who drinks the magical red fluid in this vial regains {@dice 2d4 + 2} hit points. Drinking or administering a potion takes an action.',
      },
    ],
    Rowboat: [{ from: 'lakes and rivers, If going', to: 'lakes and rivers. If going' }],
    ...scrollFixes('srd-5.1', scrollFixes51),
    // #280, part 2 (SRD 5.1 pp. 240-250)
    'Ring of the Ram': [
      {
        from: 'charges to make a ranged spell attack against one creature',
        to: 'charges to attack one creature',
      },
    ],
    'Rod of Lordly Might': [
      {
        from: 'attack and damage roll made with it. The rod has',
        to: 'attack and damage rolls made with it. The rod has',
      },
      {
        from: "{@item flame tongue} as a fiery blade sprouts from the end opposite the rod's flanged head (you choose the type of sword).",
        to: "{@item flame tongue}, as a fiery blade sprouts from the end opposite the rod's flanged head.",
      },
      { from: 'the target rakes an extra', to: 'the target takes an extra' },
    ],
    'Staff of Power': [
      { from: 'attack and damage roll but loses', to: 'attack and damage rolls but loses' },
      {
        from: 'the staff regain {@dice 1d8 + 2} charges',
        to: 'the staff regains {@dice 1d8 + 2} charges',
      },
    ],
    'Wand of Fear': [
      {
        from: 'an effect that prevent it from moving',
        to: 'an effect that prevents it from moving',
      },
    ],
    // #280, part 3 (SRD 5.1 pp. 219, 229, 246 and 248)
    'Demon Armor': [
      { from: 'attack and damage rolls and', to: 'attack rolls and damage rolls and' },
    ],
    'Mace of Smiting': [
      {
        from: 'takes an extra 7 bludgeoning damage, or an extra 14 bludgeoning damage',
        to: 'takes an extra {@damage 2d6} bludgeoning damage, or {@damage 4d6} bludgeoning damage',
      },
      SRD51_DICE_NOTE,
    ],
    'Sword of Life Stealing': [
      {
        from: "takes an extra 10 necrotic damage if it isn't a construct or an undead. You also gain 10 temporary hit points.",
        to: "takes an extra {@damage 3d6} necrotic damage, provided that the target isn't a construct or an undead. You gain temporary hit points equal to the extra damage dealt.",
      },
      SRD51_DICE_NOTE,
    ],
    'Sword of Sharpness': [
      {
        from: 'takes an extra 14 slashing damage',
        to: 'takes an extra {@damage 4d6} slashing damage',
      },
      SRD51_DICE_NOTE,
      { from: "speak the sword's command to", to: "speak the sword's command word to" },
    ],
    'Vicious Weapon': [
      {
        from: "When you roll a 20 with this magic weapon, the target takes an extra 7 damage of the weapon's type.",
        to: "When you roll a 20 on your attack roll with this magic weapon, your critical hit deals an extra {@damage 2d6} damage of the weapon's type.",
      },
      SRD51_DICE_NOTE,
    ],
    // A rule of the DMG, not in the SRD (p. 71); found in part 4
    "Poisoner's Kit": [
      { from: /\nAdditionally, the \{@book Crafting and Harvesting Poison[^\n]*$/, to: '' },
    ],
    // #280, part 4 (SRD 5.1 pp. 207-252)
    ...abilityFixes({
      'Amulet of Health': [
        'your Constitution score is already 19 or higher without it',
        'your Constitution is already 19 or higher',
      ],
      'Gauntlets of Ogre Power': ['already 19 or higher without them', 'already 19 or higher'],
      'Headband of Intellect': ['already 19 or higher without it', 'already 19 or higher'],
    }),
    'Apparatus of Kwalish': [
      { from: 'apparatus of Kwalish', to: 'apparatus of the Crab' },
      { from: 'Apparatus of Kwalish', to: 'Apparatus of the Crab' },
    ],
    'Bag of Holding': [HAVERSACK_51],
    'Portable Hole': [HAVERSACK_51],
    Barding: [{ from: 'Armor table in this chapter', to: 'Armor table' }],
    'Deck of Illusions': [
      { from: 'Succubus/Incubus}', to: 'Succubus or incubus}' },
      // The block is "Succubus/Incubus" (p. 349): its id is succubus-incubus
      { from: '{@creature Succubus||', to: '{@creature Succubus/Incubus||' },
    ],
    // A sidebar from the DMG, not in the SRD
    'Deck of Many Things': [{ from: /A Question of Enmity\.[^\n]*\n[^\n]*betrayer\.\n/, to: '' }],
    // The SRD keeps the older table, without the creatures that aren't in it (p. 228)
    'Iron Flask': [{ from: /\{@dice d100\} \| Contents\n[\s\S]*$/, to: IRON_FLASK_51 }],
    // The SRD leaves out the Dragonlance names (p. 252)
    'Orb of Dragonkind': [
      { from: 'Ages past, on the world of Krynn, elves', to: 'Ages past, elves' },
      {
        from: 'the wizards of the Towers of High Sorcery came together',
        to: 'powerful wizards came together',
      },
      { from: 'each of the five towers', to: 'each of the five wizard towers' },
      { from: 'As the Towers of High Sorcery fell', to: 'As the wizard towers fell' },
      { from: "Takhisis ({@creature Tiamat|RoT|Tiamat's} name on Krynn)", to: 'Tiamat' },
      // Tiamat and the artifact property tables aren't in the SRD 5.1, which prints plain text
      { from: '{@creature Tiamat|RoT}', to: 'Tiamat' },
      {
        from: '{@table Artifact Properties; Minor Beneficial Properties|dmg|minor beneficial properties}',
        to: 'minor beneficial properties',
      },
      {
        from: '{@table Artifact Properties; Minor Detrimental Properties|dmg|minor detrimental property}',
        to: 'minor detrimental property',
      },
      {
        from: '{@table Artifact Properties; Major Detrimental Properties|dmg|major detrimental property}',
        to: 'major detrimental property',
      },
    ],
    'Pearl of Power': [{ from: 'Once you have used the pearl', to: 'Once you use the pearl' }],
    'Robe of the Archmagi': [{ from: 'against spell and other', to: 'against spells and other' }],
    ...groupFixes(
      GIANTS.map((giant) => `Belt of ${giant[0].toUpperCase()}${giant.slice(1)} Giant Strength`),
      [
        {
          from: "The item has no effect on you if your Strength without the belt is equal to or greater than the belt's score.",
          to: "If your Strength is already equal to or greater than the belt's score, the item has no effect on you.",
        },
      ],
    ),
    ...groupFixes(HORNS, [
      { from: 'from the plane of Ysgard', to: 'from the Valhalla' },
      {
        from: 'These spirits use the {@creature berserker} statistics.',
        to: 'They use the statistics of a {@creature berserker}.',
      },
      { from: 'They return to Ysgard', to: 'They return to Valhalla' },
    ]),
  },
  'srd-5.2': {
    'Carrion Crawler Mucus': [{ from: 'Carrion Crawler Mucus', to: 'Crawler Mucus' }],
    "Lolth's Sting": [{ from: "Lolth's Sting", to: "Spider's Sting" }],
    ...scrollFixes('srd-5.2', scrollFixes52),
    // #280, part 2 (SRD 5.2.1 pp. 235, 238 and 251)
    ...Object.fromEntries(
      GIANTS.map((giant) => [
        `Potion of ${giant[0].toUpperCase()}${giant.slice(1)} Giant Strength`,
        [
          {
            from: `a sliver of fingernail from a ${giant} giant.`,
            to: "a sliver of light resembling a giant's fingernail.",
          },
        ],
      ]),
    ),
    // #280, part 3 (SRD 5.2.1 pp. 209-253)
    ...bonusFixes52,
    'Dwarven Thrower': [propertyFix('T', 'Thrown')],
    'Hammer of Thunderbolts': [propertyFix('T', 'Thrown')],
    'Mithral Armor': [
      {
        from: 'A mithral chain shirt or breastplate can be worn under normal clothes.',
        to: 'Armor made of this substance can be worn under normal clothes.',
      },
    ],
    'Quarterstaff of the Acrobat': [propertyFix('T', 'Thrown')],
    'Sun Blade': [propertyFix('F', 'Finesse')],
    // The SRD points to its own chapter, not to the DMG (p. 96); found in part 4
    ...groupFixes(
      ['Bedroll', 'Blanket'],
      [{ from: "(see the {@book Dungeon Master's Guide|XDMG})", to: '(see “Gameplay Toolbox”)' }],
    ),
    // #280, part 4 (SRD 5.2.1 pp. 210-232)
    ...abilityFixes({
      'Gauntlets of Ogre Power': ['Your Strength score is 19', 'Your Strength is 19'],
      'Headband of Intellect': ['Your Intelligence score is 19', 'Your Intelligence is 19'],
    }),
    'Amulet of Health': [
      { from: 'Your Constitution score is 19', to: 'Your Constitution is 19' },
      { from: 'your Constitution is already 19', to: 'your Constitution is 19' },
    ],
    'Apparatus of Kwalish': [{ from: 'Apparatus of Kwalish', to: 'Apparatus of the Crab' }],
    // The SRD table has the Basilisk, the Veteran Warrior and the note on the stat blocks (p. 217)
    'Deck of Illusions': [
      { from: '1d100 | Illusion\n', to: '1d100 | Illusion*\n' },
      { from: '{@creature Beholder|XMM}', to: '{@creature Basilisk|XMM}' },
      {
        from: '{@creature Warrior Veteran|XMM}',
        to: '{@creature Warrior Veteran|XMM|Veteran Warrior}',
      },
      {
        from: /97-00 \| The card drawer$/,
        to: '97-00 | The card drawer\n*Stat blocks for these creatures (except the card drawer) appear in “Monsters.”',
      },
    ],
    'Bag of Holding': [HAVERSACK_52],
    'Portable Hole': [HAVERSACK_52],
    'Cube of Force': [
      { from: "{@spell Leomund's Tiny Hut|XPHB}", to: '{@spell Tiny Hut|XPHB}' },
      { from: "{@spell Mordenkainen's Private Sanctum|XPHB}", to: '{@spell Private Sanctum|XPHB}' },
      { from: "{@spell Otiluke's Resilient Sphere|XPHB}", to: '{@spell Resilient Sphere|XPHB}' },
    ],
    'Dust of Dryness': [{ from: ' or a {@creature Water Weird|XMM}', to: '' }],
    'Folding Boat': [{ from: "the {@book Player's Handbook|XPHB}.", to: '“Equipment.”' }],
    'Gloves of Swimming and Climbing': [
      {
        from: "climbing and swimming don't cost you extra movement",
        to: 'you have a Climb Speed and a Swim Speed equal to your Speed',
      },
    ],
    // The SRD doesn't have the table: its creatures are in the Monster Manual (p. 228)
    'Iron Flask': [
      {
        from: /chosen by the DM or determined randomly by rolling on the following table[\s\S]*$/,
        to: 'chosen by the DM.',
      },
    ],
    'Manual of Bodily Health': [{ from: 'health and diet tips', to: 'health and nutrition tips' }],
    // The Dragonlance story and the random properties of the XDMG aren't in the SRD (p. 218)
    'Orb of Dragonkind': [
      { from: /^[\s\S]*?(?=An orb is an etched crystal globe)/, to: '' },
      { from: '{@book Tiamat|XDMG|8|Tiamat}', to: 'Tiamat' },
      { from: /Random Properties\. An Orb of Dragonkind[^\n]*\n(?:• [^\n]*\n)*/, to: '' },
      { from: 'An Orb of Dragonkind has AC 20', to: 'A Dragon Orb has AC 20' },
    ],
    // The DMG sidebar and the Bastion aren't in the SRD (pp. 231-232)
    'Deck of Many Things': [
      { from: 'Deck of Many Things table', to: 'Mysterious Deck table' },
      { from: '\nDeck of Many Things\n', to: '\nMysterious Deck\n' },
      { from: /A Question of Enmity\.[^\n]*\n[^\n]*betrayer\.\n/, to: '' },
      {
        from: /If you have a Bastion \(see the \{@book [^}]*\}\), it is destroyed by some calamity beyond your control\. /,
        to: '',
      },
      // p. 232: the Avatar of Death is in creatures.json (plan criaturas-em-arquivo, task 3)
      {
        from: 'An {@creature Avatar of Death|XDMG} appears',
        to: 'An {@creature Avatar of Death|XDMG} (see the accompanying stat block) appears',
      },
    ],
    ...groupFixes(
      ['Gray', 'Rust', 'Tan'].map((color) => `Bag of Tricks, ${color}`),
      [{ from: 'the {@book Monster Manual|XMM}', to: SEE_MONSTERS }],
    ),
    ...groupFixes(
      [
        'Bronze Griffon',
        'Ebony Fly',
        'Golden Lions',
        'Ivory Goats',
        'Marble Elephant',
        'Obsidian Steed',
        'Onyx Dog',
        'Serpentine Owl',
        'Silver Raven',
      ].map((figurine) => `Figurine of Wondrous Power, ${figurine}`),
      [{ from: 'as specified below.', to: "as specified in the figurine's description." }],
    ),
    // p. 222: "One horn becomes a +1 Lance, and the other becomes a +2 Longsword."; the
    // magic weapons are the +1 and +2 Weapon entries
    'Figurine of Wondrous Power, Ivory Goats': [
      { from: 'as specified below.', to: "as specified in the figurine's description." },
      { from: '{@item +1 Lance|XDMG}', to: '{@item +1 Weapon|XDMG|+1 Lance}' },
      { from: '{@item +2 Longsword|XDMG}', to: '{@item +2 Weapon|XDMG|+2 Longsword}' },
    ],
    // p. 222: the Giant Fly is in creatures.json (plan criaturas-em-arquivo, task 3)
    'Figurine of Wondrous Power, Ebony Fly': [
      { from: 'as specified below.', to: "as specified in the figurine's description." },
      {
        from: 'can become a {@creature Giant Fly|XDMG} for',
        to: 'can become a {@creature Giant Fly|XDMG} (see the accompanying stat block) for',
      },
    ],
    ...groupFixes(
      HORNS.filter((horn) => !horn.endsWith('Silver')),
      [
        {
          from: 'the summoned {@creature Berserker|XMM|Berserkers} attack',
          to: 'the summoned spirits attack',
        },
      ],
    ),
    ...Object.fromEntries(
      GOLEM_MANUALS.map((name) => [
        name,
        [
          { from: 'two 5th-level spell slots', to: 'two level 5 spell slots' },
          {
            from: 'It is under your control, and it understands and obeys your spoken commands.',
            to: `See ${SEE_MONSTERS} for the golem's stat block. The golem is under your control, and it understands and obeys your commands.`,
          },
          // 5etools writes "a iron golem"
          ...(name === 'Manual of Iron Golems'
            ? [{ from: 'make a {@creature iron golem', to: 'make an {@creature iron golem' }]
            : []),
        ],
      ]),
    ),
  },
};

/**
 * Items whose attunement the SRD doesn't restrict, though the book does: the SRD 5.2.1 Staff of
 * Withering is "Requires Attunement" (p. 249), the XDMG's "by a cleric, druid, or warlock". If
 * 5etools stops restricting one, the import stops.
 */
const SRD_UNRESTRICTED_ATTUNEMENT: Readonly<Record<ItemBook, ReadonlySet<string>>> = {
  'srd-5.1': new Set(),
  'srd-5.2': new Set(['Staff of Withering']),
};

const CATEGORY_BY_TYPE: Record<string, ItemCategory> = {
  M: 'weapon',
  R: 'weapon',
  LA: 'armor',
  MA: 'armor',
  HA: 'armor',
  S: 'shield',
  A: 'ammunition',
  AF: 'ammunition',
  AT: 'tool',
  GS: 'tool',
  T: 'tool',
  INS: 'instrument',
  SCF: 'focus',
  MNT: 'mount',
  TAH: 'mount',
  VEH: 'vehicle',
  SHP: 'vehicle',
  AIR: 'vehicle',
  FD: 'food',
  TG: 'trade-good',
  $: 'trade-good',
  G: 'gear',
  // The SRD lists the Potion of Healing and the Spell Scroll with the adventuring gear
  P: 'gear',
  SC: 'gear',
  // No category of their own yet: a new one needs a label and an icon in the Backpack (plan decision 4)
  RG: 'other',
  RD: 'other',
  WD: 'other',
};

/** 5etools damage type codes; a magic weapon can deal other than its base's (the Sun Blade: radiant). */
const DAMAGE_TYPES: Record<string, string> = {
  A: 'acid',
  B: 'bludgeoning',
  C: 'cold',
  F: 'fire',
  I: 'poison',
  L: 'lightning',
  N: 'necrotic',
  O: 'force',
  P: 'piercing',
  R: 'radiant',
  S: 'slashing',
  T: 'thunder',
  Y: 'psychic',
};

const RARITIES: Record<string, NonNullable<ItemData['rarity']>> = {
  common: 'common',
  uncommon: 'uncommon',
  rare: 'rare',
  'very rare': 'very-rare',
  legendary: 'legendary',
  artifact: 'artifact',
};

/**
 * Mechanics the item's text already describes and the sheet doesn't use yet: bonuses, resistances,
 * spells the item casts, speed, a fixed ability score… Each becomes data when the sheet needs it
 * (plan decision 5). `reqAttuneTags` is the attunement restriction, kept as text in `attunementBy`;
 * `detail1` is the gem or color in a ring's or armor's name; `optionalfeatures` and `classFeatures`
 * point to the Artificer's replicate magic item, which isn't in the SRD; `typeAlt` is the Rod of
 * Lordly Might's mace form, in its text. `curse`, `vulnerable`, `grantsProficiency` and `ammoType`
 * (part 3) are in the text too.
 */
const NOT_MODELED = [
  'ability',
  // Part 4, wondrous items: bonuses, immunities, the capacity of a bag, the focus it is for
  'bonusAbilityCheck',
  'bonusProficiencyBonus',
  'bonusSpellSaveDc',
  'bonusWeaponDamage',
  'conditionImmune',
  'containerCapacity',
  'focus',
  'ammoType',
  'curse',
  'grantsProficiency',
  'vulnerable',
  'attachedSpells',
  'baseItem',
  'bonusAc',
  'bonusSavingThrow',
  'bonusSpellAttack',
  'classFeatures',
  'detail1',
  'grantsLanguage',
  'hasRefs',
  'immune',
  'light',
  'modifySpeed',
  'optionalfeatures',
  'reqAttuneTags',
  'resist',
  'typeAlt',
  'weaponCategory',
];

/** Magic item fields the conversion reads, and the ones it knows it can leave out. */
const MAGIC_READ = new Set([
  'name',
  'source',
  'srd',
  'srd52',
  'rarity',
  'reqAttune',
  'type',
  'value',
  'weight',
  'entries',
  'charges',
  'recharge',
  'rechargeAmount',
  'staff',
  // Read by toItemData, as for a mundane item (the staffs are quarterstaffs)
  'ac',
  'strength',
  'stealth',
  'dmg1',
  'dmg2',
  'dmgType',
  'property',
  'range',
  'mastery',
  // Read by toItemData
  'bonusWeapon',
  // Set by toVariantItem
  'appliesTo',
]);
const MAGIC_IGNORED = new Set([
  'page',
  'basicRules',
  'basicRules2024',
  'referenceSources',
  'otherSources',
  'reprintedAs',
  'lootTables',
  'miscTags',
  'hasFluffImages',
  'tier',
  'spellScrollLevel',
  // Part 4: the wondrous flag (the category says it), links to other 5etools pages, the book's
  // other name (Iron Bands of Bilarro)
  'wondrous',
  'seeAlsoDeck',
  'seeAlsoVehicle',
  'alias',
  ...NOT_MODELED,
]);

/** Drops the source after the `|` of a code, e.g. `V|XPHB` -> `V`. */
const withoutSource = (code: string) => code.split('|')[0];

const isMundane = (item: FiveToolsItem) => (item.rarity ?? 'none') === 'none';

/** The item's name in the SRD, which can differ from the book's. */
function srdName(item: FiveToolsItem) {
  const book = bookOf(item);
  if (!book) return item.name;
  const flag = item[BOOKS[book].flag];
  if (typeof flag !== 'string' || !flag) return SRD_NAMES[book][item.name] ?? item.name;
  // The SRD 5.1 heading of a poison ends with its type, "Crawler Mucus (Contact)": not the name
  const [type] = item.poisonTypes ?? [];
  const suffix = type ? ` (${type[0].toUpperCase()}${type.slice(1)})` : undefined;
  return suffix && flag.endsWith(suffix) ? flag.slice(0, -suffix.length) : flag;
}

export const toItemId = (item: FiveToolsItem) => contentIdFromName(srdName(item));

/**
 * The SRD items imported for the book: every one, mundane or magic, from the player's or the
 * master's book (#280, part 4: the filter by magic item type is gone). The generic variants ("+1
 * Weapon", Barding) come from magicvariants.json (toVariantItem).
 */
export const isSrdItem = (item: FiveToolsItem, book: ItemBook) =>
  isFrom(item, book) && Boolean(item[BOOKS[book].flag]);

/** Listed names (magic items, SRD names, text fixes) the import didn't see: renamed or dropped. */
export function unseenListedItems(book: ItemBook, seen: FiveToolsItem[]) {
  const names = new Set(seen.map((item) => item.name));
  const listed = [
    ...EXPECTED_MAGIC[book],
    ...Object.keys(SRD_NAMES[book]),
    ...Object.keys(SRD_FIXES[book]),
    ...SRD_UNRESTRICTED_ATTUNEMENT[book],
    ...Object.keys(SRD_BASES[book]),
  ];
  return [...new Set(listed)].filter((name) => !names.has(name));
}

function toCategory(item: FiveToolsItem): ItemCategory {
  // The 2014 staffs have only the staff flag; the wondrous items have no type (plan decision 23)
  if (!item.type) return item.staff ? 'weapon' : item.wondrous ? 'other' : 'gear';
  const type = withoutSource(item.type);
  if (type === 'G' && item.packContents) return 'kit';
  return CATEGORY_BY_TYPE[type] ?? 'other';
}

/** `{@dice 1d6 + 1}` -> `1d6 + 1`; a number stays a number. */
function toRechargeAmount(item: FiveToolsItem) {
  const amount = item.rechargeAmount;
  if (amount === undefined || typeof amount === 'number') return amount;
  const dice = /^\{@dice (\d+d\d+(?: \+ \d+)?)\}$/.exec(amount);
  if (!dice) throw new Error(`${item.name}: recharge amount the importer doesn't know: ${amount}`);
  return dice[1];
}

/** Charges and how they come back. */
function toCharges(item: FiveToolsItem): Pick<ItemData, 'charges' | 'recharge'> {
  if (item.charges === undefined) return {};
  // Rolled once when found: the text says so, and the sheet counts from the roll (plan decision 15)
  if (typeof item.charges === 'string') {
    if (!/^\{@dice \d+d\d+(?: [+-] \d+)?\}$/.test(item.charges)) {
      throw new Error(`${item.name}: charges the importer doesn't know: ${item.charges}`);
    }
    return {};
  }
  if (item.recharge === undefined) return { charges: item.charges };
  if (item.recharge !== 'dawn') {
    throw new Error(`${item.name}: recharge the importer doesn't know: ${item.recharge}`);
  }
  const amount = toRechargeAmount(item);
  return {
    charges: item.charges,
    recharge: amount === undefined ? { at: 'dawn' } : { at: 'dawn', amount },
  };
}

/**
 * Rarity, attunement and charges. Stops on anything else a magic item has, so nothing is dropped
 * unseen.
 */
function toMagic(
  item: FiveToolsItem,
): Pick<ItemData, 'rarity' | 'attunement' | 'charges' | 'recharge'> {
  const unknown = Object.keys(item).filter(
    (key) => !MAGIC_READ.has(key) && !MAGIC_IGNORED.has(key),
  );
  if (unknown.length) {
    throw new Error(`${item.name}: fields the importer doesn't know: ${unknown}`);
  }
  const rarity = RARITIES[item.rarity ?? ''];
  if (!rarity) throw new Error(`${item.name}: rarity the importer doesn't know: ${item.rarity}`);
  // Who can attune, when the SRD says, is text: toItemText
  return {
    rarity,
    ...(item.reqAttune ? { attunement: true as const } : {}),
    ...toCharges(item),
  };
}

/** A shared text 5etools keeps once for a group of items (`itemEntry` in items-base.json). */
export interface FiveToolsItemEntry {
  name: string;
  source: string;
  entriesTemplate: Entry[];
}

const ITEM_ENTRY_REF = /^\{#itemEntry ([^|}]+)(?:\|([^}]+))?\}$/;

/** Fills a template's `{{item.resist}}`, `{{getFullImmRes item.resist}}` and `{{item.detail1}}`. */
function fillTemplate(item: FiveToolsItem, template: string) {
  return template.replace(/\{\{([^}]+)\}\}/g, (_, expr: string) => {
    const field = expr.trim().replace(/^getFullImmRes /, '');
    const value =
      field === 'item.resist' ? item.resist : field === 'item.detail1' ? item.detail1 : undefined;
    if (value === undefined || (Array.isArray(value) && value.length !== 1)) {
      throw new Error(`${item.name}: template field the importer doesn't know: ${expr}`);
    }
    return Array.isArray(value) ? value[0] : value;
  });
}

/**
 * Replaces an entry that points to a shared text, `{#itemEntry Potion of Resistance|XDMG}`, with
 * that text filled for the item (the Potion and Ring of Resistance, #280). Without a source the
 * reference is to the 2014 book.
 */
export function withItemEntries(item: FiveToolsItem, shared: FiveToolsItemEntry[]): FiveToolsItem {
  if (!item.entries?.some((e) => typeof e === 'string' && ITEM_ENTRY_REF.test(e))) return item;
  const entries = item.entries.flatMap((entry) => {
    const ref = typeof entry === 'string' ? ITEM_ENTRY_REF.exec(entry) : null;
    if (!ref) return [entry];
    const [, name, source = 'DMG'] = ref;
    const found = shared.find((e) => e.name === name && e.source === source);
    if (!found)
      throw new Error(`${item.name}: shared text 5etools no longer has: ${name}|${source}`);
    return found.entriesTemplate.map((t) => (typeof t === 'string' ? fillTemplate(item, t) : t));
  });
  return { ...item, entries };
}

export function toItemData(item: FiveToolsItem): ItemData {
  const data: ItemData = {
    id: toItemId(item),
    category: item.appliesTo?.kind ?? toCategory(item),
  };
  if (item.value !== undefined) data.value = item.value;
  if (item.weight !== undefined) data.weight = item.weight;
  if (item.strength) data.strength = Number(item.strength);
  if (item.stealth) data.stealthDisadvantage = true;
  if (item.ac !== undefined) data.ac = item.ac;
  if (item.dmg1 && item.dmgType) {
    data.damage = { dice: item.dmg1, type: DAMAGE_TYPES[item.dmgType] ?? item.dmgType };
  }
  if (item.dmg2) data.versatile = item.dmg2;
  if (item.property?.length)
    data.properties = item.property.map((p) => withoutSource(typeof p === 'string' ? p : p.uid));
  if (item.range) data.range = item.range;
  if (item.mastery?.length) {
    if (item.mastery.length > 1) throw new Error(`${item.name}: more than one mastery`);
    data.mastery = contentIdFromName(withoutSource(item.mastery[0]));
  }
  if (!isMundane(item)) Object.assign(data, toMagic(item));
  // `+2`: the schema checks the number when the import writes the file. An oil that sharpens another
  // weapon has the field too, but the bonus isn't its own
  if (item.bonusWeapon && (data.category === 'weapon' || data.category === 'ammunition')) {
    data.weaponBonus = Number(item.bonusWeapon);
  }
  if (item.appliesTo) data.appliesTo = item.appliesTo;
  if (item.poisonTypes?.length) {
    if (item.poisonTypes.length > 1) throw new Error(`${item.name}: more than one poison type`);
    // The schema checks the value when the import writes the file
    data.poisonType = item.poisonTypes[0] as ItemData['poisonType'];
  }
  return data;
}

/** The rendered text with the SRD's wording where the book's differs. */
function srdText(item: FiveToolsItem, description: string) {
  const book = bookOf(item);
  const fixes = (book && SRD_FIXES[book][item.name]) ?? [];
  const text = fixes.reduce((fixed, { from, to }) => {
    const found = typeof from === 'string' ? fixed.includes(from) : from.test(fixed);
    if (!found) {
      throw new Error(
        `${item.name}: the text to replace with the SRD's is no longer in the 5etools text`,
      );
    }
    return typeof from === 'string' ? fixed.replaceAll(from, to) : fixed.replace(from, to);
  }, description);
  // Neither SRD says "DM": both say "GM" (part 4, plan decision 26)
  const gm = toGm(text);
  // The SRD renamed the item: the book's name can't stay in the text either
  if (srdName(item) !== item.name && gm.toLowerCase().includes(item.name.toLowerCase())) {
    throw new Error(
      `${item.name}: the text still has the 5etools name; the SRD calls it "${srdName(item)}"`,
    );
  }
  return gm;
}

export function toItemText(item: FiveToolsItem): ItemText {
  const text: ItemText = { name: srdName(item) };
  if (item.entries?.length) text.description = srdText(item, renderEntries(item.entries));
  const book = bookOf(item);
  if (book && SRD_UNRESTRICTED_ATTUNEMENT[book].has(item.name)) {
    if (typeof item.reqAttune !== 'string') {
      throw new Error(`${item.name}: 5etools no longer restricts the attunement`);
    }
  } else if (typeof item.reqAttune === 'string') text.attunementBy = item.reqAttune;
  return text;
}

// --- Generic magic variants (magicvariants.json, #280 part 3) -----------------------------------

/** What a variant asks of its base item: every field must match (`{ sword: true, dmgType: 'S' }`). */
// 5etools also writes a list (`name: ['Crystal', 'Orb']`, outside the SRD): `matches` stops on it
type VariantMatch = Record<string, string | boolean | string[]>;

/** A generic magic variant: the 5etools template applied to every base item it accepts. */
export interface FiveToolsMagicVariant {
  name: string;
  /** `GV|DMG` or `GV|XDMG`. */
  type: string;
  /** Any of these matches. */
  requires: VariantMatch[];
  /** A base item that matches any of these fields is left out. */
  excludes?: VariantMatch;
  ammo?: boolean;
  /** The generic text, already filled, with a 5etools note in front when the name ends in "(*)". */
  entries?: Entry[];
  /** The magic item's fields; `namePrefix`/`nameSuffix` make the name of each base's item. */
  inherits: Omit<FiveToolsItem, 'name'> & {
    namePrefix?: string;
    nameSuffix?: string;
    hasRefs?: boolean;
  };
}

const VARIANT_READ = new Set(['name', 'type', 'requires', 'excludes', 'entries', 'inherits']);
// `ammo` says the variant is for ammunition, which appliesTo already says
const VARIANT_IGNORED = new Set(['edition', 'referenceSources', 'hasFluffImages', 'ammo']);

/** The base item fields `requires` and `excludes` may name. */
const MATCH_FIELDS = new Set([
  'type',
  'name',
  'source',
  'weapon',
  'armor',
  'sword',
  'axe',
  'arrow',
  'bolt',
  'net',
  'weaponCategory',
  'dmgType',
  // Not in the SRD: they match nothing, so they exclude nothing
  'cellEnergy',
  'bulletFirearm',
]);

const VARIANT_KINDS: Partial<Record<ItemCategory, NonNullable<ItemData['appliesTo']>['kind']>> = {
  weapon: 'weapon',
  armor: 'armor',
  shield: 'shield',
  ammunition: 'ammunition',
};

/** The "(*)" 5etools adds to a generic name that is also an item's: not the SRD's. */
const GENERIC_MARK = / \(\*\)$/;
const GENERIC_NOTE = /^\{@note \* This generic variant/;

/**
 * Where the SRD's base line isn't 5etools' `requires`/`excludes`, by the variant's name: the SRD
 * 5.1 "+1 Weapon" and Vicious Weapon are "Weapon (any)", the Net included (pp. 248 and 250), and
 * its Arrow of Slaying is "Weapon (arrow)", without the bolts (p. 209). If 5etools stops having the
 * difference (no `excludes` left for `anyBase`, or `requires` no longer `upstream`), the import
 * stops.
 */
const SRD_BASES: Readonly<
  Record<
    ItemBook,
    Readonly<
      Record<string, { requires?: VariantMatch[]; upstream?: VariantMatch[]; anyBase?: true }>
    >
  >
> = {
  'srd-5.1': {
    ...Object.fromEntries(['+1', '+2', '+3'].map((n) => [`${n} Weapon`, { anyBase: true }])),
    'Vicious Weapon': { anyBase: true },
    'Arrow of Slaying': {
      requires: [{ arrow: true }],
      upstream: [{ arrow: true }, { bolt: true }],
    },
  },
  'srd-5.2': {},
};

/** The variant with the SRD's base line, where it isn't 5etools'. */
function withSrdBases(variant: FiveToolsMagicVariant, name: string): FiveToolsMagicVariant {
  const book = bookOf(variant.inherits as FiveToolsItem);
  const fix = book && SRD_BASES[book][name];
  if (!fix) return variant;
  if (fix.anyBase && !variant.excludes) {
    throw new Error(`${variant.name}: 5etools no longer leaves a base out`);
  }
  if (fix.upstream && JSON.stringify(variant.requires) !== JSON.stringify(fix.upstream)) {
    throw new Error(`${variant.name}: 5etools no longer has the requires the SRD fix replaces`);
  }
  return {
    ...variant,
    requires: fix.requires ?? variant.requires,
    excludes: fix.anyBase ? undefined : variant.excludes,
  };
}

/**
 * Variants that cancel a field of their base (`strength: null`, `stealth: false`): the 2014
 * Mithral Armor drops the base's Strength requirement and stealth disadvantage. The data has no
 * field for that yet; the text says it, and the sheet reads it when it uses `appliesTo` (plan
 * decision 19). Any other variant that cancels a field stops the import.
 */
const CANCELS_BASE = new Set(['Mithral Armor']);

export const isSrdVariant = (variant: FiveToolsMagicVariant, book: ItemBook) =>
  // A few 2024 adventure variants have no `inherits`: none is in the SRD
  variant.inherits !== undefined &&
  // Barding (SRD 5.1 equipment) is a mundane variant, and comes in too (plan decision 25)
  isFrom(variant.inherits as FiveToolsItem, book) &&
  Boolean(variant.inherits[BOOKS[book].flag]);

function matches(variant: string, base: FiveToolsItem, match: VariantMatch) {
  return Object.entries(match).every(([field, value]) => {
    if (!MATCH_FIELDS.has(field)) {
      throw new Error(`${variant}: requires/excludes field the importer doesn't know: ${field}`);
    }
    if (typeof value === 'object') {
      throw new Error(`${variant}: requires/excludes with a list in ${field}, not matched yet`);
    }
    return (base as unknown as Record<string, unknown>)[field] === value;
  });
}

/**
 * What the variant accepts as base, among the book's mundane SRD items: the kind alone when it
 * takes every item of the kind, with `except` for the ones `excludes` leaves out; otherwise `only`
 * the ones it takes (plan decision 11).
 */
function toAppliesTo(
  variant: FiveToolsMagicVariant,
  bases: FiveToolsItem[],
): NonNullable<ItemData['appliesTo']> {
  // Only a weapon, armor, shield or ammunition is a base: the 2024 arcane focus Staff has a weapon
  // category, but it's a focus
  const required = bases.filter(
    (base) =>
      VARIANT_KINDS[toCategory(base)] !== undefined &&
      variant.requires.some((m) => matches(variant.name, base, m)),
  );
  if (!required.length) throw new Error(`${variant.name}: no base item matches its requires`);
  const categories = new Set(required.map(toCategory));
  const kind = categories.size === 1 ? VARIANT_KINDS[[...categories][0]] : undefined;
  if (!kind) throw new Error(`${variant.name}: base items of kinds ${[...categories]}`);
  const excluded = (base: FiveToolsItem) =>
    variant.excludes !== undefined &&
    Object.entries(variant.excludes).some(([field, value]) =>
      matches(variant.name, base, { [field]: value }),
    );
  const ofKind = bases.filter((base) => toCategory(base) === kind);
  const ids = (items: FiveToolsItem[]) => items.map(toItemId).sort();
  if (required.length === ofKind.length) {
    const except = ids(required.filter(excluded));
    return except.length ? { kind, except } : { kind };
  }
  return { kind, only: ids(required.filter((base) => !excluded(base))) };
}

/** Fills `{=bonusWeapon}`, `{=bonusAc}` and `{=bonusSavingThrow}` with the variant's own value. */
function fillVariantText(variant: FiveToolsMagicVariant, entry: Entry): Entry {
  const fill = (text: string) =>
    text.replace(/\{=([^}]+)\}/g, (_, field: string) => {
      const value =
        field === 'bonusWeapon' || field === 'bonusAc' || field === 'bonusSavingThrow'
          ? variant.inherits[field]
          : undefined;
      if (value === undefined) {
        throw new Error(`${variant.name}: template field the importer doesn't know: {=${field}}`);
      }
      return value;
    });
  return JSON.parse(JSON.stringify(entry), (_, value) =>
    typeof value === 'string' ? fill(value) : value,
  ) as Entry;
}

/**
 * The variant as one item, with no base (plan decision 10): the SRD's generic name, the magic
 * fields, and the generic text (5etools' own, without its note, or the template filled with the
 * variant's bonus). The kind and the bases it accepts go in `appliesTo`.
 */
export function toVariantItem(
  variant: FiveToolsMagicVariant,
  bases: FiveToolsItem[],
): FiveToolsItem {
  const unknown = Object.keys(variant).filter(
    (key) => !VARIANT_READ.has(key) && !VARIANT_IGNORED.has(key),
  );
  if (unknown.length) {
    throw new Error(`${variant.name}: fields the importer doesn't know: ${unknown}`);
  }
  const { namePrefix: _prefix, nameSuffix: _suffix, ...inherited } = variant.inherits;
  const entries = variant.entries
    ? variant.entries.filter((e) => !(typeof e === 'string' && GENERIC_NOTE.test(e)))
    : inherited.entries?.map((e) => fillVariantText(variant, e));
  const name = variant.name.replace(GENERIC_MARK, '');
  const cancels = Object.entries(inherited)
    .filter(([, value]) => value === null || value === false)
    .map(([key]) => key);
  if (cancels.length && !CANCELS_BASE.has(name)) {
    throw new Error(`${variant.name}: cancels its base's ${cancels}, which the data can't say`);
  }
  return {
    ...inherited,
    name,
    entries,
    appliesTo: toAppliesTo(withSrdBases(variant, name), bases),
  };
}

// --- Weapon mastery properties (SRD 5.2 only) ---------------------------------------------------

export interface FiveToolsItemMastery {
  name: string;
  source: string;
  srd52?: boolean;
  entries: Entry[];
}

const MASTERY_READ = new Set(['name', 'source', 'srd52', 'entries']);
const MASTERY_IGNORED = new Set(['page', 'basicRules2024']);

export const isSrdWeaponMastery = (mastery: FiveToolsItemMastery) =>
  mastery.source === 'XPHB' && mastery.srd52 === true;

export function toWeaponMastery(mastery: FiveToolsItemMastery): {
  data: WeaponMasteryData;
  text: WeaponMasteryText;
} {
  const unknown = Object.keys(mastery).filter(
    (key) => !MASTERY_READ.has(key) && !MASTERY_IGNORED.has(key),
  );
  if (unknown.length) {
    throw new Error(`${mastery.name}: fields the importer doesn't know: ${unknown}`);
  }
  return {
    data: { id: contentIdFromName(mastery.name) },
    text: { name: mastery.name, description: renderEntries(mastery.entries) },
  };
}
