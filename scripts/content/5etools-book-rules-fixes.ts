import type { SrdFixes } from './5etools-common';
import type { RulesBook } from './5etools-rules';

/*
 * Where the 5etools book text (PHB, DMG, MM 2014 and XPHB, with the errata) isn't the SRD's, by
 * section (`section:<SRD title>`): sentences only the books print, references to the paid books
 * and their chapters, the errata, and typos. Each `from` was found by comparing every sentence with
 * the SRD 5.1 and 5.2.1 PDFs (plan 2026-12-08-srd-completude); `to` is the PDF's wording, `''`
 * removes the text. If 5etools stops having one, the import stops.
 */
export const SECTION_FIXES: Readonly<Record<RulesBook, SrdFixes>> = {
  'srd-5.1': {
    'section:Ability Checks': [
      { from: 'has fallen to the floor.', to: 'has fallen on the floor.' },
      {
        from: 'in the later sections of this chapter for examples',
        to: 'in the later sections of this section for examples',
      },
      {
        from: 'the Dungeon Master might ask for a Strength',
        to: 'the GM might ask for a Strength',
      },
      { from: 'when your dwarf fighter uses', to: 'when your half-orc barbarian uses' },
      { from: 'as do the exploration rules in chapter 8.', to: 'as do the exploration rules.' },
      { from: '{@action Help} action (see chapter 9).', to: '{@action Help} action.' },
    ],
    'section:Activating an Item': [
      {
        from: 'requires a user to do something in particular, such as holding the item and uttering a command word, reading the item if it is a scroll, or drinking it if it is a potion. The description of each item category or individual item details how an item is activated. Certain items use one or more of the following rules related to their activation.',
        to: 'requires a user to do something special, such as holding the item and uttering a command word. The description of each item category or individual item details how an item is activated. Certain items use the following rules for their activation.',
      },
      { from: '{@action Use an Object} action, so', to: 'Use an Item action, so' },
      {
        from: "A command word is a word or phrase that must be spoken audibly for the item to operate. A magic item that requires the user to speak a command word can't be activated in the area of any effect that prevents sound, such as the area created by the silence spell.",
        to: "A command word is a word or phrase that must be spoken for an item to work. A magic item that requires a command word can't be activated in an area where sound is prevented, as in the area of the silence spell.",
      },
      { from: 'A potion or elixir must', to: 'A potion or an elixir must' },
      { from: 'loses its magic and no longer functions.', to: 'loses its magic.' },
      {
        from: "cast a spell from the item, often by expending charges from it. The spell is cast at the lowest possible spell and caster level, doesn't expend any of the user's spell slots, and requires no components unless",
        to: "cast a spell from the item. The spell is cast at the lowest possible spell level, doesn't expend any of the user's spell slots, and requires no components, unless",
      },
      {
        from: 'the spell requires concentration. Certain items make exceptions',
        to: "the spell requires concentration. Many items, such as potions, bypass the casting of a spell and confer the spell's effects, with their usual duration. Certain items make exceptions",
      },
      {
        from: "\nMany items, such as potions, bypass the casting of the spell and confer the spell's effects. Such an item still uses the spell's duration unless the item's description says otherwise.",
        to: '',
      },
      {
        from: 'Some magic items have charges that you expend to activate its properties. The number of charges an item has remaining is revealed when an identify spell is cast on the item, or when a creature attunes to the item. Additionally, when an item regains charges, the creature attuned to that item learns how many charges it regained.',
        to: 'Some magic items have charges that must be expended to activate their properties. The number of charges an item has remaining is revealed when an identify spell is cast on it, as well as when a creature attunes to it. Additionally, when an item regains charges, the creature attuned to it learns how many charges it regained.',
      },
    ],
    'section:Advantage and Disadvantage': [
      {
        from: 'lets you reroll or replace the d20, you can reroll or replace only one',
        to: 'lets you reroll the d20, you can reroll only one',
      },
      {
        from: "Inspiration (see chapter 4) can also give a character advantage on checks related to the character's personality, ideals, or bonds.",
        to: 'Inspiration can also give a character advantage.',
      },
    ],
    'section:Alignment': [
      { from: 'and other people can choose', to: 'and other humanoid races can choose' },
      {
        from: 'According to myth, the gods who created these folk gave them free will to choose their moral paths.',
        to: "According to myth, the good-aligned gods who created these races gave them free will to choose their moral paths, knowing that good without free will is slavery. The evil deities who created other races, though, made those races to serve them. Those races have strong inborn tendencies that match the nature of their gods. Most orcs share the violent, savage nature of the orc gods, and are thus inclined toward evil. Even if an orc chooses a good alignment, it struggles against its innate tendencies for its entire life. (Even half-orcs feel the lingering pull of the orc god's influence.)",
      },
      {
        from: 'celestials and fiends. Both types of creatures are associated with metaphysical planes of existence—specifically the Outer Planes—that embody certain alignments. For example, most devils hail from the Nine Hells, a plane of lawful evil. A devil does not choose to be lawful evil or tend toward lawful evil, but rather it is lawful evil in its essence. If it somehow ceases to be lawful evil, it changes into something new—a transformation worthy of legend.\nGenerally, evil alignments are for villains and monsters.\nA devil',
        to: 'celestials and fiends. A devil',
      },
      { from: 'in the worlds of Dungeons & Dragons has', to: 'in the game world has' },
      {
        from: 'Gold dragons and paladins are typically lawful good.',
        to: 'Gold dragons, paladins, and most dwarves are lawful good.',
      },
      {
        from: 'Many celestials are neutral good.',
        to: 'Many celestials, some cloud giants, and most gnomes are neutral good.',
      },
      {
        from: 'Copper dragons and unicorns are typically chaotic good.',
        to: 'Copper dragons, many elves, and unicorns are chaotic good.',
      },
      {
        from: 'Modrons and many wizards and monks are lawful neutral.',
        to: 'Many monks and some wizards are lawful neutral.',
      },
      {
        from: 'Druids are traditionally neutral, as are typical townsfolk.',
        to: 'Lizardfolk, most druids, and many humans are neutral.',
      },
      {
        from: 'Many rogues and bards are chaotic neutral.',
        to: 'Many barbarians and rogues, and some bards, are chaotic neutral.',
      },
      {
        from: 'Devils and blue dragons are typically lawful evil.',
        to: 'Devils, blue dragons, and hobgoblins are lawful evil.',
      },
      {
        from: 'Yugoloths are typically neutral evil.',
        to: 'Many drow, some cloud giants, and goblins are neutral evil.',
      },
      {
        from: 'Demons and red dragons are typically chaotic evil.',
        to: 'Demons, red dragons, and orcs are chaotic evil.',
      },
    ],
    'section:Armor': [
      { from: 'D&D worlds are a vast tapestry', to: 'Fantasy gaming worlds are a vast tapestry' },
      { from: 'worn in the worlds of D&D.', to: 'worn in fantasy gaming worlds.' },
    ],
    'section:Attunement': [
      {
        from: 'a prerequisite for it. If the prerequisite is to be a spellcaster',
        to: "a prerequisite for it. If the prerequisite is a class, a creature must be a member of that class to attune to the item. (If the class is a spellcasting class, a monster qualifies if it has spell slots and uses that class's spell list.) If the prerequisite is to be a spellcaster",
      },
      {
        from: " (If the class is a spellcasting class, a monster qualifies if that creature has spell slots and uses that class's spell list.)",
        to: '',
      },
    ],
    'section:Backgrounds': [
      {
        from: 'The {@5etools sample backgrounds|backgrounds.html} in this chapter provide both',
        to: 'The sample background presented here provides both',
      },
      {
        from: 'two skills. Skills are described in chapter 7.',
        to: 'two skills (described in “Using Ability Scores”).',
      },
      {
        from: 'one or more tools. Tools and tool proficiencies are detailed in chapter 5.',
        to: 'one or more tools (detailed in “Equipment”).',
      },
      { from: 'See "Languages" earlier in this chapter.', to: 'See “Languages.”' },
      { from: 'the optional rule from chapter 5 to spend', to: 'the optional rule to spend' },
      {
        from: 'spend coin on gear as described in chapter 5.',
        to: 'spend coin on gear as described in the equipment section.',
      },
    ],
    'section:Between Adventures': [
      {
        from: 'maintaining that lifestyle, as described in chapter 5.',
        to: 'maintaining that lifestyle.',
      },
      {
        from: 'at half the normal cost (see chapter 5 for more information on lifestyle expenses).',
        to: 'at half the normal cost.',
      },
      {
        from: 'without having to pay 1 gp per day (see chapter 5 for more information on lifestyle expenses).',
        to: 'without having to pay 1 gp per day.',
      },
      {
        from: 'your normal lifestyle expenses (as discussed in chapter 5).',
        to: 'your normal lifestyle expenses.',
      },
    ],
    'section:Beyond 1st Level': [
      { from: 'add the total (minimum of 1) to', to: 'add the total to' },
      {
        from: 'For example, when Bruenor reaches 8th level as a fighter, he increases',
        to: 'For example, if your 7th-level fighter has a Constitution score of 17, when he reaches 8th level, he increases',
      },
    ],
    'section:Casting a Spell': [
      {
        from: 'The Schools of Magic. • Abjuration. spells',
        to: 'The Schools of Magic. Academies of magic group spells into eight categories called schools of magic. Scholars, particularly wizards, apply these categories to all spells, believing that all magic functions in essentially the same way, whether it derives from rigorous study or is bestowed by a deity. The schools of magic help describe spells; they have no rules of their own, although some rules refer to the schools.\n• Abjuration spells',
      },
      { from: '• Conjuration. spells', to: '• Conjuration spells' },
      { from: '• Divination. spells', to: '• Divination spells' },
      { from: '• Enchantment. spells', to: '• Enchantment spells' },
      { from: '• Evocation. spells', to: '• Evocation spells' },
      { from: '• Illusion. spells', to: '• Illusion spells' },
      { from: '• Necromancy. spells', to: '• Necromancy spells' },
      { from: '• Transmutation. spells', to: '• Transmutation spells' },
      {
        from: 'Each spell description in {@area chapter 11|1e7|x} begins',
        to: 'Each spell description begins',
      },
      { from: '(see "Areas of Effect" later in the this chapter)', to: '(see “Areas of Effect”)' },
      { from: '(found in chapter 5)', to: '(found in “Equipment”)' },
      { from: ', as explained in chapter 9.', to: '.' },
      {
        from: ' while their durations overlap, or the most recent effect applies if the castings are equally potent and their durations overlap.',
        to: ' while their durations overlap.',
      },
    ],
    'section:Damage and Healing': [
      {
        from: 'can grant a bonus to damage.',
        to: 'can grant a bonus to damage. With a penalty, it is possible to deal 0 damage, but never negative damage.',
      },
      { from: 'Most DMs have a monster die', to: 'Most GMs have a monster die' },
      { from: 'who explore the worlds of D&D.', to: 'who explore fantasy gaming worlds.' },
      {
        from: 'dealt by certain undead and some spells, withers',
        to: 'dealt by certain undead and a spell such as chill touch, withers',
      },
      { from: 'hit points (as explained in chapter 8), and', to: 'hit points, and' },
      { from: '(see the appendix)', to: '(see appendix PH-A)' },
    ],
    'section:Equipment': [
      { from: 'can buy a quiver, 50 feet', to: 'can buy a bedroll, 50 feet' },
      {
        from: 'A silver piece buys a set of dice,',
        to: "A silver piece buys a laborer's work for half a day,",
      },
    ],
    'section:Expenses': [
      { from: 'Coach cab, Within a city | 1 cp', to: 'Within a city | 1 cp' },
      {
        from: 'The expenses and lifestyles described in this chapter assume',
        to: 'The expenses and lifestyles described here assume',
      },
      {
        from: 'practicing a profession, as described in chapter 8, you can',
        to: 'practicing a profession, you can',
      },
      { from: "{@spell Leomund's secret chest} spell", to: '{@spell secret chest} spell' },
      {
        from: '{@filter 1st|spells|level=1} or {@filter 2nd|spells|level=2} level',
        to: '1st or 2nd level',
      },
    ],
    'section:Feats': [
      { from: " See chapter 6 of the Player's Handbook for more information.", to: '' },
      { from: '\nSee the {@5etools Feats section|feats.html} for more information.', to: '' },
    ],
    'section:Inspiration': [
      { from: 'Typically, DMs award it', to: 'Typically, GMs award it' },
      { from: 'rule the Dungeon Master can use', to: 'rule the game master can use' },
    ],
    'section:Languages': [
      {
        from: 'on your character sheet.\nWith your',
        to: 'on your character sheet.\nChoose your languages from the Standard Languages table, or choose one that is common in your campaign. With your',
      },
    ],
    'section:Legendary Creatures': [
      {
        from: 'Legendary creatures can take special actions outside their turns, and a few can exert power over their environment, causing extraordinary magical effects to occur in their vicinity.',
        to: 'It can take special actions outside its turn, and it might exert magical influence for miles around.',
      },
      {
        from: 'A legendary creature regains spent legendary actions',
        to: 'A creature regains its spent legendary actions',
      },
      {
        from: 'Not all legendary creatures have lairs. This section only applies to legendary creatures that spend a great deal of time in their lairs and are most likely to be encountered there.',
        to: 'Such a section applies only to a legendary creature that spends a great deal of time in its lair.',
      },
    ],
    'section:Madness': [
      {
        from: "instead of the spell effects in the Player's Handbook.",
        to: 'instead of the spell effects of those spells.',
      },
      {
        from: ' If your game includes the {@variantrule New Ability Scores: Honor and Sanity||Sanity score} (see chapter 9, "Dungeon Master\'s Workshop"), a creature makes a Sanity saving throw instead.',
        to: '',
      },
      { from: 'd100 | Effects (lasts', to: 'd100 | Effect (lasts' },
    ],
    'section:Making an Attack': [
      {
        from: 'spellcasting ability of the spellcaster, as explained in chapter 10.',
        to: 'spellcasting ability of the spellcaster.',
      },
      {
        from: 'This is called a critical hit, which is explained later in this chapter.',
        to: 'This is called a critical hit.',
      },
    ],
    'section:Modifying Creatures': [
      {
        from: "\nFor advice on how to customize creatures and calculate their challenge ratings, see the {@i Dungeon Master's Guide.}",
        to: '',
      },
    ],
    'section:Monsters': [
      { from: 'Unless noted otherwise. an innate', to: 'Unless noted otherwise, an innate' },
      { from: 'If you do so. you might cause', to: 'If you do so, you might cause' },
      {
        from: "See the {@book Player's Handbook|PHB|9|Creature Size} for more information",
        to: 'See “Creature Size” for more information',
      },
      {
        from: 'include azers, invisible stalkers, and water weirds.',
        to: 'include azers and invisible stalkers.',
      },
      { from: 'main peoples of the D&D world,', to: 'main peoples of a fantasy gaming world,' },
      {
        from: "\nA variety of humanoids appear throughout this book, but the races detailed in the {@i Player's Handbook}-with the exception of drow-are dealt with in appendix B. That appendix gives you a number of stat blocks that you can use to make various members of those races.",
        to: '',
      },
      {
        from: "See the {@i Player's Handbook} for descriptions of the different alignments.",
        to: 'See “Alignment” for descriptions of the different alignments.',
      },
      {
        from: "For more on hit points, see the {@i Player's Handbook.}",
        to: 'For more on hit points, see “Damage and Healing.”',
      },
      {
        from: "For more information on speed, see the {@i Player's Handbook.}",
        to: 'For more information on speed, see “Movement.”',
      },
      {
        from: "the rules on flying in the {@i Player's Handbook})",
        to: 'the rules on flying in “Movement and Position”)',
      },
      {
        from: "how they're used in play, see the {@i Player's Handbook.}",
        to: "how they're used in play, see “Using Ability Scores.”",
      },
      {
        from: "See the {@i Player's Handbook} for rules on using armor",
        to: 'See “Equipment” for rules on using armor',
      },
      {
        from: "The {@i Dungeon Master's Guide} explains how to create encounters using XP budgets, as well as how to adjust an encounter's difficulty.",
        to: '',
      },
      {
        from: 'A monster with the Spellcasting class feature has',
        to: 'A monster with the Spellcasting special trait has',
      },
      {
        from: "(as explained in the {@i Player's Handbook})",
        to: '(as explained in “Spellcasting”)',
      },
      {
        from: "{@action Hide} action, as described in the {@i Player's Handbook.}",
        to: '{@action Hide} action, as described in “Actions in Combat.”',
      },
      {
        from: "For more information on different kinds of attacks, see the {@i Player's Handbook.}",
        to: 'For more information on different kinds of attacks, see “Making an Attack.”',
      },
      { from: 'has the Multiattack ability.', to: 'has the Multiattack action.' },
      {
        from: "however you like, using the equipment chapter of the {@i Player's Handbook} for inspiration, and you decide",
        to: 'however you like, and you decide',
      },
    ],
    'section:Mounts and Vehicles': [
      {
        from: 'are available in the worlds of D&D, but',
        to: 'are available in fantasy gaming worlds, but',
      },
      { from: 'the Armor table in this chapter can be', to: 'the Armor table can be' },
    ],
    'section:Movement': [
      { from: 'mountain slope all sorts of movement', to: 'mountain slope—all sorts of movement' },
      { from: '| -5 penalty to passive', to: '| −5 penalty to passive' },
      { from: '| 24 miles | -\n', to: '| 24 miles | —\n' },
      {
        from: " The Dungeon Master's Guide contains more information on special methods of travel.",
        to: '',
      },
      {
        from: 'play a key role in D&D adventures.',
        to: 'play a key role in fantasy gaming adventures.',
      },
      {
        from: ' (see the "Activity While Traveling" section later in this chapter for more information)',
        to: '',
      },
      { from: '(see the appendix)', to: '(see appendix PH-A)' },
      { from: 'the speed of the vessel (see chapter 5), and', to: 'the speed of the vessel, and' },
      {
        from: "Each foot of movement costs 1 extra foot (2 extra feet in {@quickref difficult terrain||3}) when you're climbing, swimming, or crawling. You ignore this extra cost if you have a climbing speed and use it to climb, or a swimming speed and use it to swim.",
        to: 'While climbing or swimming, each foot of movement costs 1 extra foot (2 extra feet in {@quickref difficult terrain||3}), unless a creature has a climbing or swimming speed.',
      },
      {
        from: '3 + your Strength modifier (minimum of 0 feet) if',
        to: '3 + your Strength modifier if',
      },
    ],
    'section:Movement and Position': [
      {
        from: '\nThe "Special Types of Movement" section in chapter 8 gives the particulars for jumping, climbing, and swimming.',
        to: '',
      },
      {
        from: 'a condition described in the appendix.',
        to: 'a condition described in appendix PH-A.',
      },
      { from: ', as explained later in the chapter.', to: '.' },
      { from: 'If four Large creatures crowd', to: 'If five Large creatures crowd' },
    ],
    'section:Multiclassing': [
      {
        from: 'in your new class. having a natural aptitude',
        to: 'in your new class, having a natural aptitude',
      },
      {
        from: '\nIf a cantrip of yours increases in power at higher levels, the increase is based on your character level, not your level in a particular class.',
        to: '',
      },
      { from: 'If your intelligence is 16', to: 'If your Intelligence is 16' },
      {
        from: 'Character Advancement table in chapter I, not',
        to: 'Character Advancement table, not',
      },
      {
        from: 'Character Advancement table in chapter 1, not',
        to: 'Character Advancement table, not',
      },
      {
        from: "When you gain a level in a class other than your first, you gain only some of that class's starting proficiencies",
        to: "When you gain your first level in a class other than your initial class, you gain only some of new class's starting proficiencies",
      },
      {
        from: 'and wizard classes, half your levels (rounded down) in the paladin and ranger classes, and a third of your fighter or rogue levels (rounded down) if you have the Eldritch Knight or the Arcane Trickster feature.',
        to: 'and wizard classes, and half your levels (rounded down) in the paladin and ranger classes.',
      },
    ],
    'section:Poisons': [
      { from: 'You might decide that a partial dose', to: 'You may decide that a partial dose' },
    ],
    'section:Proficiency Bonus': [
      { from: 'determined by level, as detailed in chapter 1.', to: 'determined by level.' },
    ],
    'section:Resting': [
      {
        from: 'Adventurers, as well as other creatures, can take short rests in the midst of a day and a long rest to end it.',
        to: 'Adventurers can take short rests in the midst of an adventuring day and a long rest to end the day.',
      },
      { from: 'equal to the total (minimum of 0).', to: 'equal to the total.' },
      {
        from: 'during which a character sleeps for at least 6 hours and performs no more than 2 hours of light activity, such as reading, talking, eating, or standing watch.',
        to: 'during which a character sleeps or performs light activity: reading, talking, eating, or standing watch for no more than 2 hours.',
      },
      {
        from: 'total number of them. You regain at least 1 Hit Die when you finish a long rest.',
        to: 'total number of them (minimum of one die).',
      },
    ],
    'section:Selling Treasure': [{ from: 'Trade Goods and Other.', to: 'Trade Goods.' }],
    'section:Sentient Magic Items': [
      { from: 'Sentient Magic Item Communication\nd100', to: 'd100' },
      { from: 'Sentient Magic Item Senses\nd4', to: 'd4' },
      { from: 'Sentient Magic Item Alignment\nd100', to: 'd100' },
      { from: 'Sentient Special Purpose\nd10', to: 'd10' },
    ],
    'section:The Environment': [
      { from: " The Dungeon Master's Guide has rules covering more unusual situations.", to: '' },
      {
        from: '{@condition blinded} condition when trying',
        to: '{@condition blinded} condition (see appendix PH-A) when trying',
      },
      { from: '(see the appendix)', to: '(see appendix PH-A)' },
      { from: 'such a moving a lever', to: 'such as moving a lever' },
      { from: 'describes what, if anything happens.', to: 'describes what, if anything, happens.' },
    ],
    'section:The Order of Combat': [
      {
        from: 'the "Actions in Combat" section later in this chapter.',
        to: 'the “Actions in Combat” section.',
      },
      {
        from: 'The "Movement and Position" section later in this chapter gives',
        to: 'The “Movement and Position” section gives',
      },
      {
        from: 'The opportunity attack, described later in this chapter, is',
        to: 'The opportunity attack is',
      },
    ],
    'section:Time': [
      { from: 'a 6-second span of time described in chapter 9.', to: 'a 6-second span of time.' },
    ],
    'section:Traps': [{ from: 'In the D&D game, unwary', to: 'In a fantasy game, unwary' }],
    'section:Using Each Ability': [
      {
        from: 'the Strength column of the Armor table in chapter 5.',
        to: 'the Strength column of the Armor table.',
      },
      { from: 'to your Armor Class, as described in chapter 5.', to: 'to your Armor Class.' },
      {
        from: "order of creatures' turns in combat, as described in chapter 9.",
        to: "order of creatures' turns in combat.",
      },
      {
        from: 'if a 1st-level character (with a proficiency bonus of +2) has a Wisdom of 15 (a +2 modifier) and a proficiency in',
        to: 'if a 1st-level character (with a proficiency bonus of +2) has a Wisdom of 15 (a +2 modifier) and proficiency in',
      },
      {
        from: 'heavily obscured}, as explained in chapter 8.',
        to: 'heavily obscured}, as explained in “The Environment.”',
      },
    ],
    'section:Weapons': [
      {
        from: 'used in the worlds of D&D, their price',
        to: 'used in the fantasy gaming worlds, their price',
      },
      {
        from: '(see "Improvised Weapons" late in the section)',
        to: '(see “Improvised Weapons” later in the section)',
      },
      {
        from: "Creatures that are Small or Tiny have disadvantage on attack rolls with heavy weapons. A heavy weapon's size and bulk make it too large for a Small or Tiny creature to use effectively.",
        to: "Small creatures have disadvantage on attack rolls with heavy weapons. A heavy weapon's size and bulk make it too large for a Small creature to use effectively.",
      },
      { from: ' See the rules for two-weapon fighting in chapter 9.', to: '' },
      { from: 'has a range shown in parentheses', to: 'has a range in parentheses' },
      {
        from: 'when you attack with it. This property also determines your reach for opportunity attacks with a reach weapon.',
        to: 'when you attack with it, as well as when determining your reach for opportunity attacks with it.',
      },
      {
        from: 'This weapon requires two hands to use. This property is relevant only when you attack with the weapon, not when you simply hold it.',
        to: 'This weapon requires two hands when you attack with it.',
      },
      { from: 'attack with whatever is close at hand.', to: 'attack with whatever is at hand.' },
      { from: 'In many cases, an improvised weapon', to: 'Often, an improvised weapon' },
    ],
    'section:Wearing and Wielding Items': [
      { from: 'A weapon must be held in hand.', to: 'A weapon must be held.' },
      {
        from: 'For example, armor made by the drow might fit elves only. Dwarves might make items usable only by dwarf-sized and dwarf-shaped characters.',
        to: 'For example, drow-made armor might fit elves only. Dwarves might make items usable only by dwarf-sized and dwarf-shaped folk.',
      },
      { from: 'has no way to wear magic boots.', to: "can't wear boots." },
      {
        from: 'for example, or be able to layer two cloaks.',
        to: 'for example, or to layer two cloaks.',
      },
      {
        from: 'a boot of elven kind on the other foot gains no benefit from either item.',
        to: 'a boot of elvenkind on the other foot gains no benefit from either.',
      },
    ],
    'section:What Is a Spell?': [
      { from: '(see {@area appendix A|1f6|x})', to: '(see appendix PH-A)' },
      { from: 'and the incredible time stop at 9th.', to: 'and the earth-shaking wish at 9th.' },
      {
        from: 'Members of a few classes have a limited list',
        to: 'Members of a few classes, including bards and sorcerers, have a limited list',
      },
      {
        from: "each spellcasting class's description includes a table",
        to: "each spellcasting class's description (except that of the warlock) includes a table",
      },
      {
        from: 'expended spell slots (see chapter 8 for the rules on resting).',
        to: 'expended spell slots.',
      },
    ],
  },
  'srd-5.2': {
    'section:Multiclassing': [
      {
        from: 'as shown in the {@book Character Advancement table|XPHB|2|Character Advancement}. For example',
        to: 'as shown in the Character Advancement table. For example',
      },
      {
        from: 'as shown in the {@book Character Advancement table|XPHB|2|Character Advancement} in this chapter.',
        to: 'as shown in the Character Advancement table in “Character Creation.”',
      },
      {
        from: "in each class's description in {@area chapter 3|119|x}.",
        to: "in each class's description in “Classes.”",
      },
      {
        from: '\n• One third of your Fighter or Rogue levels (round down) if you have the Eldritch Knight or Arcane Trickster subclass.',
        to: '',
      },
    ],
  },
};
