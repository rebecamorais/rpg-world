import { makeCharactersApi } from '@backend/contexts/characters/interfaces/characters.api';
import { makeAuthApi } from '@backend/contexts/users/interfaces/auth.api';
import { makeProfileApi } from '@backend/contexts/users/interfaces/profile.api';

import { makeClassesApi } from './contexts/classes/interfaces/classes.api';
import { makeCombatApi } from './contexts/combat/interfaces/combat.api';
import { makeConditionsApi } from './contexts/conditions/interfaces/conditions.api';
import { makeFeedbackApi } from './contexts/feedback/interfaces/feedback.api';
import { makeHomebrewApi } from './contexts/homebrew/interfaces/homebrew.api';
import { makeItemsApi } from './contexts/items/interfaces/items.api';
import { makeLoreApi } from './contexts/lore/interfaces/lore.api';
import { makePartiesApi } from './contexts/parties/interfaces/parties.api';
import { makeRollsApi } from './contexts/rolls/interfaces/rolls.api';
import { makeSpellsApi } from './contexts/spells/interfaces/spells.api';
import { getContainer } from './shared/providers/get-container';

export const getApi = async () => {
  const container = await getContainer();
  return {
    charactersApi: makeCharactersApi(container.contexts.character),
    loreApi: makeLoreApi(container.contexts.lore),
    authApi: makeAuthApi(container.contexts.auth),
    profileApi: makeProfileApi(container.contexts.userProfile),
    partiesApi: makePartiesApi(container.contexts.party),
    combatApi: makeCombatApi(container.contexts.combat),
    rollsApi: makeRollsApi(container.contexts.rolls),

    classesApi: makeClassesApi(container.contexts.classes),
    conditionsApi: makeConditionsApi(container.contexts.conditions),
    itemsApi: makeItemsApi(container.contexts.items),
    spellsApi: makeSpellsApi(container.contexts.spells),
    feedbackApi: makeFeedbackApi(container.contexts.feedback),
    homebrewApi: makeHomebrewApi(container.contexts.homebrew),
  };
};
