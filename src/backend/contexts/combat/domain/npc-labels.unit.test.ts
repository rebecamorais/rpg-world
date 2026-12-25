import { describe, expect, it } from 'vitest';

import { npcLabels } from './npc-labels';

describe('npcLabels', () => {
  it('um sozinho, sem nenhum da ficha no combate, fica com o nome da ficha', () => {
    expect(npcLabels('Goblin', [], 1)).toEqual(['Goblin']);
  });

  it('vários de uma vez são numerados a partir do 1', () => {
    expect(npcLabels('Goblin', [], 3)).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3']);
  });

  it('os próximos continuam depois dos que já estão no combate', () => {
    expect(npcLabels('Goblin', ['Goblin 1', 'Goblin 2', 'Goblin 3'], 2)).toEqual([
      'Goblin 4',
      'Goblin 5',
    ]);
  });

  it('depois de um sozinho, o próximo é o 2', () => {
    expect(npcLabels('Goblin', ['Goblin'], 1)).toEqual(['Goblin 2']);
  });

  it('um removido do começo não faz o próximo repetir o número de quem ficou', () => {
    expect(npcLabels('Goblin', ['Goblin 2', 'Goblin 3'], 1)).toEqual(['Goblin 4']);
  });

  it('um removido do fim deixa o número dele livre para o próximo', () => {
    expect(npcLabels('Goblin', ['Goblin 1', 'Goblin 2'], 1)).toEqual(['Goblin 3']);
  });

  it('um renomeado pelo mestre conta como presente, sem dar número', () => {
    expect(npcLabels('Goblin', ['Chefe', 'Goblin 2'], 1)).toEqual(['Goblin 3']);
    expect(npcLabels('Goblin', ['Chefe', null], 1)).toEqual(['Goblin 3']);
  });

  it('só o número depois do nome inteiro da ficha conta', () => {
    expect(npcLabels('Goblin', ['Goblin Chefe 9', 'Hobgoblin 7', 'Goblin 12b'], 1)).toEqual([
      'Goblin 4',
    ]);
  });

  it('número de cinco dígitos ou mais, de um rótulo renomeado à mão, não puxa a contagem', () => {
    expect(npcLabels('Goblin', ['Goblin 9999'], 1)).toEqual(['Goblin 10000']);
    expect(npcLabels('Goblin', ['Goblin 10000', 'Goblin 999999999999999999999999'], 1)).toEqual([
      'Goblin 3',
    ]);
  });

  it('nome com caractere de expressão regular não quebra a leitura do número', () => {
    expect(npcLabels('Orc (elite)', ['Orc (elite) 5'], 1)).toEqual(['Orc (elite) 6']);
  });
});
