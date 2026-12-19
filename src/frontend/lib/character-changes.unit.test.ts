import { describe, expect, it } from 'vitest';

import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { characterChanges } from './character-changes';

const base = {
  id: 'c1',
  hpCurrent: 10,
  attributes: { STR: 10, DEX: 12 },
  skills: { stealth: { isProficient: false } },
} as unknown as DnD5eCharacter;

describe('characterChanges', () => {
  it('manda só os campos editados', () => {
    expect(characterChanges(base, { hpCurrent: 7 })).toEqual({ hpCurrent: 7 });
  });

  it('em attributes e skills manda só as chaves que mudaram', () => {
    const edits = {
      attributes: { STR: 16, DEX: 12 },
      skills: { stealth: { isProficient: false }, arcana: { isProficient: true } },
    } as unknown as Partial<DnD5eCharacter>;

    expect(characterChanges(base, edits)).toEqual({
      attributes: { STR: 16 },
      skills: { arcana: { isProficient: true } },
    });
  });

  it('um campo editado de volta ao valor do servidor não vai', () => {
    const edits = {
      hpCurrent: 10,
      attributes: { STR: 10, DEX: 12 },
    } as unknown as Partial<DnD5eCharacter>;

    expect(characterChanges(base, edits)).toEqual({});
  });

  it('em resources manda só a caixinha que mudou', () => {
    const withBoxes = {
      ...base,
      resources: { 'class:monk:ki': { used: 3 }, 'class:monk:x': { used: 1 } },
    } as unknown as DnD5eCharacter;
    const edits = {
      resources: { 'class:monk:ki': { used: 1 }, 'class:monk:x': { used: 1 } },
    } as unknown as Partial<DnD5eCharacter>;

    expect(characterChanges(withBoxes, edits)).toEqual({
      resources: { 'class:monk:ki': { used: 1 } },
    });
  });

  it('em classChoices manda só a escolha que mudou: as de outra classe não vão', () => {
    const withPicks = {
      ...base,
      classChoices: { '2014/bard/skills': ['ARCANA'], '2014/rogue/skills': ['STEALTH'] },
    } as unknown as DnD5eCharacter;
    const edits = {
      classChoices: { '2014/bard/skills': ['ARCANA', 'HISTORY'], '2014/rogue/skills': ['STEALTH'] },
    } as unknown as Partial<DnD5eCharacter>;

    expect(characterChanges(withPicks, edits)).toEqual({
      classChoices: { '2014/bard/skills': ['ARCANA', 'HISTORY'] },
    });
  });

  it('a CA digitada vai sempre com a marca: sozinha, o servidor a leria como manual', () => {
    const automatic = { ...base, ac: 10, acAutomatic: true } as DnD5eCharacter;

    // Typed 16, then back to automatic: the mark is the one the server already has
    expect(characterChanges(automatic, { ac: 16, acAutomatic: true })).toEqual({
      ac: 16,
      acAutomatic: true,
    });
    expect(characterChanges(automatic, { ac: 10, acAutomatic: false })).toEqual({
      acAutomatic: false,
    });
    expect(characterChanges(automatic, { ac: 10, acAutomatic: true })).toEqual({});
  });
});
