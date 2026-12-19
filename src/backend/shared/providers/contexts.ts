import { createCharacterContext } from '@backend/contexts/characters';
import { createClassesContext } from '@backend/contexts/classes';
import { createCombatContext, sheetArmorClasses } from '@backend/contexts/combat';
import { createConditionsContext } from '@backend/contexts/conditions';
import { createFeedbackContext } from '@backend/contexts/feedback';
import { createHomebrewContext } from '@backend/contexts/homebrew';
import { createItemsContext } from '@backend/contexts/items';
import { createLoreContext } from '@backend/contexts/lore';
import { createPartyContext } from '@backend/contexts/parties';
import { createRollsContext } from '@backend/contexts/rolls';
import { getSpellCatalog } from '@backend/contexts/spells';
import { createSpellsContext } from '@backend/contexts/spells';
import { createAuthContext, createUserProfileContext } from '@backend/contexts/users';

import type { ContainerRegistry } from './container';

export class Contexts {
  private _character: ReturnType<typeof createCharacterContext> | null = null;
  private _auth: ReturnType<typeof createAuthContext> | null = null;
  private _userProfile: ReturnType<typeof createUserProfileContext> | null = null;
  private _lore: ReturnType<typeof createLoreContext> | null = null;
  private _classes: ReturnType<typeof createClassesContext> | null = null;
  private _conditions: ReturnType<typeof createConditionsContext> | null = null;
  private _items: ReturnType<typeof createItemsContext> | null = null;
  private _spells: ReturnType<typeof createSpellsContext> | null = null;
  private _feedback: ReturnType<typeof createFeedbackContext> | null = null;
  private _party: ReturnType<typeof createPartyContext> | null = null;
  private _combat: ReturnType<typeof createCombatContext> | null = null;
  private _rolls: ReturnType<typeof createRollsContext> | null = null;
  private _homebrew: ReturnType<typeof createHomebrewContext> | null = null;

  constructor(
    private container: {
      get: <K extends keyof ContainerRegistry>(name: K) => ContainerRegistry[K];
    },
  ) {}

  get character() {
    if (!this._character) {
      this._character = createCharacterContext(this.container.get('userClient'), {
        partyGmAccess: this.party,
        // The SRD classes a sheet's defaults come from: a new sheet's, and the picks a save checks
        classes: this.classes.catalog,
        // The backpack reads the person's homebrew items next to the SRD's
        items: this.homebrew.itemLookup,
        // ...and the spellbook the person's homebrew spells next to the SRD's
        spells: this.homebrew.spellLookup,
      });
    }
    return this._character;
  }

  get auth() {
    if (!this._auth) {
      this._auth = createAuthContext({
        userClient: this.container.get('userClient'),
        adminClient: this.container.get('adminClient'),
        emailService: this.container.get('emailService'),
        recoverySecret: process.env.SUPABASE_SECRET_KEY,
      });
    }
    return this._auth;
  }

  get userProfile() {
    if (!this._userProfile) {
      this._userProfile = createUserProfileContext({
        userClient: this.container.get('userClient'),
      });
    }
    return this._userProfile;
  }

  get lore() {
    if (!this._lore) {
      this._lore = createLoreContext({
        dbClient: this.container.get('userClient'),
        characterOwnership: this.character,
        partyGmAccess: this.party,
      });
    }
    return this._lore;
  }

  get classes() {
    this._classes ??= createClassesContext();
    return this._classes;
  }

  get conditions() {
    this._conditions ??= createConditionsContext();
    return this._conditions;
  }

  get items() {
    this._items ??= createItemsContext();
    return this._items;
  }

  get spells() {
    if (!this._spells) {
      this._spells = createSpellsContext();
    }
    return this._spells;
  }

  get party() {
    if (!this._party) {
      this._party = createPartyContext(this.container.get('userClient'));
    }
    return this._party;
  }

  get combat() {
    if (!this._combat) {
      const userClient = this.container.get('userClient');
      this._combat = createCombatContext(
        userClient,
        this.conditions.catalog,
        // The sheets' AC, calculated from what they have equipped now
        sheetArmorClasses(userClient, {
          classes: this.classes.catalog,
          items: this.homebrew.itemLookup,
        }),
      );
    }
    return this._combat;
  }

  get rolls() {
    // The sheet and the party are read as the user (RLS); the service role only reads the combat's
    // conditions after the roll is authorized, and publishes the public event to the party channel
    this._rolls ??= createRollsContext({
      userClient: this.container.get('userClient'),
      adminClient: this.container.get('adminClient'),
      classes: this.classes.catalog,
      items: this.items.catalog,
      homebrewItems: this.homebrew.items,
      spells: this.homebrew.spellLookup,
    });
    return this._rolls;
  }

  get homebrew() {
    // As the user: RLS keeps each entry to its author
    this._homebrew ??= createHomebrewContext(
      this.container.get('userClient'),
      this.items.catalog,
      getSpellCatalog(),
    );
    return this._homebrew;
  }

  get feedback() {
    if (!this._feedback) {
      // Feedback can be sent anonymously and the table has no RLS policies, so it uses the service role.
      this._feedback = createFeedbackContext(this.container.get('adminClient'));
    }
    return this._feedback;
  }
}
