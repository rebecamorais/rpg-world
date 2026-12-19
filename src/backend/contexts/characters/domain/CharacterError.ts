import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';

export const CharacterErrorCodes = {
  CREATE_NAME_REQUIRED: 'character_error_create_name_required',
  UPDATE_NOT_FOUND: 'character_error_update_not_found',
  UPDATE_UNAUTHORIZED: 'character_error_update_unauthorized',
  UPDATE_SYSTEM_NOT_SUPPORTED: 'character_error_update_system_not_supported',
  DELETE_NOT_FOUND: 'character_error_delete_not_found',
  DELETE_UNAUTHORIZED: 'character_error_delete_unauthorized',
  GET_NOT_FOUND: 'character_error_get_not_found',
  GET_BY_OWNER_REQUIRED: 'character_error_get_by_owner_required',
  ACCESS_NOT_FOUND: 'character_error_not_found',
  ACCESS_FORBIDDEN: 'character_error_forbidden',
  AVATAR_FILE_TOO_LARGE: 'character_error_avatar_file_too_large',
  AVATAR_INVALID_TYPE: 'character_error_avatar_invalid_type',
  /** An avatar or background URL that isn't a file uploaded for this character. */
  IMAGE_INVALID: 'character_error_image_invalid',
  SPELL_ACTION_INVALID: 'character_error_spell_action_invalid',
  SPELL_NOT_FOUND: 'character_error_spell_not_found',
  ITEM_NOT_FOUND: 'character_error_item_not_found',
  CONTAINER_NOT_FOUND: 'character_error_container_not_found',
  /** Only weapons, armor and shields are equipped (rolls design, section 5). */
  ITEM_NOT_EQUIPPABLE: 'character_error_item_not_equippable',
  /** A base the generic magic armor doesn't accept ("Armor (medium or heavy, but not hide)"). */
  ITEM_BASE_NOT_ALLOWED: 'character_error_item_base_not_allowed',
  /** A saved action the engine refuses (details: which action, which field, the dice code). */
  ACTION_INVALID: 'character_error_action_invalid',
  ITEM_LIMIT: 'character_error_item_limit',
  /** The same limit on a party chest, which isn't a character's backpack. */
  CHEST_ITEM_LIMIT: 'character_error_chest_item_limit',
  RESOURCE_LIMIT: 'character_error_resource_limit',
  CONTAINER_LIMIT: 'character_error_container_limit',
  /** The sheet changed elsewhere since the revision the client sent. */
  CONFLICT: 'character_error_conflict',
  /** Another tab spent the coins first. */
  NOT_ENOUGH_COINS: 'character_error_not_enough_coins',
  /** Another tab took the last of the item first. */
  ITEM_QUANTITY_CONFLICT: 'character_error_item_quantity_conflict',
  /** A coin typed by hand: it no longer was what the screen showed (details: the coins now). */
  COINS_CHANGED: 'character_error_coins_changed',
  DOMAIN_ATTRIBUTE_BELOW_ONE: 'domain_error_attribute_below_one',
  DOMAIN_HP_MAX_BELOW_ONE: 'domain_error_hp_max_below_one',
  DOMAIN_HP_DAMAGE_NEGATIVE: 'domain_error_hp_damage_negative',
  DOMAIN_HP_HEALING_NEGATIVE: 'domain_error_hp_healing_negative',
} as const;

export type CharacterErrorCode = (typeof CharacterErrorCodes)[keyof typeof CharacterErrorCodes];

// Codes not listed here are validation errors.
const ERROR_KINDS: Partial<Record<CharacterErrorCode, AppErrorKind>> = {
  [CharacterErrorCodes.UPDATE_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.DELETE_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.GET_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.ACCESS_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.SPELL_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.ITEM_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.CONTAINER_NOT_FOUND]: 'not_found',
  [CharacterErrorCodes.UPDATE_UNAUTHORIZED]: 'forbidden',
  [CharacterErrorCodes.DELETE_UNAUTHORIZED]: 'forbidden',
  [CharacterErrorCodes.ACCESS_FORBIDDEN]: 'forbidden',
  [CharacterErrorCodes.CONFLICT]: 'conflict',
  [CharacterErrorCodes.NOT_ENOUGH_COINS]: 'conflict',
  [CharacterErrorCodes.ITEM_QUANTITY_CONFLICT]: 'conflict',
  [CharacterErrorCodes.COINS_CHANGED]: 'conflict',
};

export class CharacterError extends AppError {
  constructor(code: CharacterErrorCode, details?: Record<string, unknown>) {
    super(code, ERROR_KINDS[code], details);
    this.name = 'CharacterError';
  }
}
