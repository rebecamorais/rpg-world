import { describe, expect, it } from 'vitest';

import { mergeSavedKeys } from './saved-content-keys';

describe('mergeSavedKeys', () => {
  it('acrescenta as chaves novas, em ordem, sem repetir', () => {
    const merged = mergeSavedKeys(
      { spell: ['dnd5e:srd-5.1:spell:fireball'], item: [] },
      {
        spell: ['dnd5e:srd-5.1:spell:fireball', 'dnd5e:srd-5.1:spell:aid'],
        item: ['dnd5e:srd-5.2:item:rope'],
      },
    );

    expect(merged).toEqual({
      spell: ['dnd5e:srd-5.1:spell:aid', 'dnd5e:srd-5.1:spell:fireball'],
      item: ['dnd5e:srd-5.2:item:rope'],
    });
  });

  it('nunca tira uma chave que o conteúdo deixou de servir', () => {
    const merged = mergeSavedKeys(
      { spell: ['dnd5e:srd-5.1:spell:gone'], item: ['dnd5e:srd-5.1:item:gone'] },
      { spell: [], item: [] },
    );

    expect(merged.spell).toContain('dnd5e:srd-5.1:spell:gone');
    expect(merged.item).toContain('dnd5e:srd-5.1:item:gone');
  });
});
