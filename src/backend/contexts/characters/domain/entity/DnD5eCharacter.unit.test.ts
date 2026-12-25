import { describe, expect, it } from 'vitest';

import { Lore } from '@backend/contexts/lore/domain/Lore';

import { Attributes } from '../value-object/Attributes';
import { HealthPoints } from '../value-object/HealthPoints';
import { DnD5eCharacter } from './DnD5eCharacter';

describe('DnD5eCharacter (Domain Entity)', () => {
  const buildCharacter = (attrs: Record<string, number> = {}) => {
    return new DnD5eCharacter({
      id: 'id-123',
      name: 'Thor',
      ownerUsername: 'user1',
      attributes: new Attributes(attrs),
      hp: new HealthPoints(10, 10),
      level: 1,
      classStr: 'Fighter',
      race: 'Human',
      ac: 10,
      speed: 30,
      initiative: 0,
    });
  };

  it('deve exportar corretamente via toJSON (Data Transfer Object)', () => {
    const char = buildCharacter({ STR: 18 });

    const json = char.toJSON();

    expect(json.id).toBeDefined();
    expect(json.name).toBe('Thor');
    expect(json.system).toBe('dnd5e');

    // Atributos foram convertidos para object standard?
    expect((json.attributes as unknown as { STR: number }).STR).toBe(18);
  });

  it('sem deslocamento informado, nasce com 9 m (30 pés do SRD)', () => {
    const char = new DnD5eCharacter({
      id: 'id-1',
      name: 'Nova',
      ownerUsername: 'user1',
      attributes: new Attributes({}),
      hp: new HealthPoints(1, 1),
      level: 1,
      classStr: '',
      race: '',
    });

    expect(char.speed).toBe(9);
  });

  it('sem os campos opcionais, nasce com os valores padrão', () => {
    const char = new DnD5eCharacter({
      id: 'id-1',
      name: 'Nova',
      ownerUsername: 'user1',
      attributes: new Attributes({}),
      hp: new HealthPoints(1, 1),
      level: 1,
    });

    expect(char).toMatchObject({
      class: '',
      race: '',
      ac: 10,
      initiative: 0,
      hpTemp: 0,
      passivePerception: 10,
      kind: 'pc',
    });
    // toMatchObject would take any object for `{}`, a filled one included.
    expect(char.skills).toEqual({});
    expect(char.savingThrowProficiencies).toEqual({});
    expect(char.lore).toEqual(Lore.empty());
    expect(char.acAutomatic).toBeUndefined();
  });

  it('guarda o que foi informado, sem trocar pelo padrão', () => {
    const lore = new Lore('120');
    const char = new DnD5eCharacter({
      id: 'id-1',
      name: 'Nova',
      ownerUsername: 'user1',
      attributes: new Attributes({}),
      hp: new HealthPoints(1, 1),
      level: 1,
      classStr: 'Wizard',
      race: 'Elf',
      hpTemp: 5,
      passivePerception: 14,
      lore,
    });

    expect(char).toMatchObject({ class: 'Wizard', race: 'Elf', hpTemp: 5, passivePerception: 14 });
    expect(char.lore).toBe(lore);
    expect(char.toJSON()).toMatchObject({ hpTemp: 5, passivePerception: 14, age: '120' });
  });
});
