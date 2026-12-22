'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';
import { flushSync } from 'react-dom';

import { type ChoiceOption, ChoiceSelect } from '@frontend/components/character/ChoiceSelect';
import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { Popover, PopoverContent, PopoverTrigger } from '@frontend/components/ui/popover';
import { SectionCard } from '@frontend/components/ui/section-card';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';
import { neighbours, useFocusAfterRemove } from '@frontend/hooks/useFocusAfterRemove';
import { useItems } from '@frontend/hooks/useItems';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { characterTheme } from '@frontend/lib/color-utils';
import { cn } from '@frontend/lib/utils';

import { classDefaults } from '@shared/systems/dnd5e/class-defaults';
import { mainClassOf } from '@shared/systems/dnd5e/class-levels';
import { matchSubclass } from '@shared/systems/dnd5e/class-resources';
import { LANGUAGE_IDS, isLanguageId } from '@shared/systems/dnd5e/languages';
import {
  ARMOR_IDS,
  type EffectiveProficiency,
  PROFICIENCY_KINDS,
  type ProficiencyKind,
  WEAPON_CATEGORY_IDS,
  WEAPON_TAG_IDS,
  addOwnProficiency,
  addProficiency,
  effectiveProficiencies,
  removeProficiency,
  restoreProficiency,
} from '@shared/systems/dnd5e/proficiencies';

import { DraftDialogFooter } from './DraftDialogFooter';

const KIND_ICONS: Record<ProficiencyKind, string> = {
  armor: 'breastplate',
  weapons: 'crossed-swords',
  tools: 'toolbox',
  languages: 'talk',
};

/** Same limit as the other free-text fields of the sheet (and the server's). */
const OWN_MAX = 100;

/** Turned off (and back on), never removed: a pick for a class choice too, which stays picked. */
const GRANTED = new Set(['class', 'subclass', 'feature', 'classChoice']);

/**
 * Armor, weapons, tools and languages. The card is for reading: only what counts, as tags that open
 * where each comes from (on a read-only sheet too). Everything is changed in the dialog behind Edit.
 * What the class, its SRD subclass and its features give, and the tools picked for the class's
 * choices at creation, show on their own and can be turned off (and back on); the player adds from
 * the lists or writes their own after "Other…". Only the player's changes are saved
 * (`effectiveProficiencies`), in the sheet's draft.
 */
export default function ProficienciesSection() {
  const [editing, setEditing] = useState(false);
  const tCommon = useTranslations('common');
  const character = useLoadedCharacter();
  const { edition, attributes, proficiencies: saved, classChoices, system } = character;
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id, system);
  const { update } = useCharacterActions();
  const t = useTranslations('proficiencies');
  // With the levels apart, the initial class gives them; the others' come by hand for now
  const { classId, level, subclass } = mainClassOf(character);
  const {
    content,
    loading: classLoading,
    failed: classFailed,
  } = useClassResources(edition, classId);
  // Proficiencies follow the class on 2014 and 2024 (`CLASS_AUTOMATION`)
  const defaults = classDefaults(edition, content, attributes);
  const { list: items, awaiting: itemsLoading } = useItems();

  const shown = effectiveProficiencies(saved, {
    defaults,
    content,
    level,
    subclassId: content && matchSubclass(content, subclass),
    classChoices,
  });

  // Weapons and tools are items of the sheet's book, by id: the class data uses those ids. A sheet
  // with no edition lists the SRD 5.1's, as before
  const bookItems = items.filter((item) => item.edition === (edition ?? '2014'));
  const itemName = (itemId: string) =>
    (bookItems.find((item) => item.id === itemId) ?? items.find((item) => item.id === itemId))
      ?.name ?? itemId;

  const labelOf = (kind: ProficiencyKind, value: string) => {
    if (kind === 'armor' && (ARMOR_IDS as readonly string[]).includes(value)) {
      return t(`armor.${value}` as Parameters<typeof t>[0]);
    }
    if (kind === 'weapons' && (WEAPON_TAG_IDS as readonly string[]).includes(value)) {
      return t(`weapons.${value}` as Parameters<typeof t>[0]);
    }
    if (kind === 'languages') {
      return isLanguageId(value) ? t(`languages.${value}` as Parameters<typeof t>[0]) : value;
    }
    return itemName(value);
  };

  const optionsOf = (kind: ProficiencyKind): string[] => {
    switch (kind) {
      case 'armor':
        return [...ARMOR_IDS];
      case 'weapons':
        return [
          ...WEAPON_CATEGORY_IDS,
          // A magic weapon isn't a proficiency: its base weapon is (#280)
          ...bookItems
            .filter((item) => item.category === 'weapon' && !item.magic)
            .map((item) => item.id),
        ];
      case 'tools':
        return (
          bookItems
            // A magic instrument isn't a proficiency either (#280, part 4)
            .filter(
              (item) => (item.category === 'tool' || item.category === 'instrument') && !item.magic,
            )
            .map((item) => item.id)
        );
      case 'languages':
        return [...LANGUAGE_IDS];
    }
  };

  const featureName = (feature: string) =>
    [...(content?.features ?? []), ...(content?.subclassFeatures ?? [])].find(
      (f) => f.id === feature,
    )?.name ?? feature;

  const originLabel = ({ origin }: EffectiveProficiency) => {
    switch (origin.type) {
      case 'subclass':
        return t('origin.subclass', { feature: featureName(origin.feature) });
      case 'feature':
        return t('origin.feature', { feature: featureName(origin.feature) });
      default:
        return t(`origin.${origin.type}`);
    }
  };

  const groups = PROFICIENCY_KINDS.map((kind) => {
    const entries = shown[kind];
    const active = new Set(entries.filter((e) => e.active && e.id).map((e) => e.id));
    return {
      kind,
      entries,
      labelOf: (entry: EffectiveProficiency) => entry.text ?? labelOf(kind, entry.id ?? ''),
      originLabel,
      options: optionsOf(kind)
        .filter((value) => !active.has(value))
        .map((value) => ({ value, label: labelOf(kind, value) })),
      // What the class gives leaves the list, so a half-read class also makes it wrong
      loading: classLoading || (itemsLoading && (kind === 'weapons' || kind === 'tools')),
      onAdd: (value: string, listed: boolean) =>
        update((c) => ({
          proficiencies: listed
            ? addProficiency(c.proficiencies, kind, value)
            : addOwnProficiency(c.proficiencies, kind, value),
        })),
      onRemove: (entry: EffectiveProficiency) =>
        update((c) => ({ proficiencies: removeProficiency(c.proficiencies, entry) })),
      onRestore: (entry: EffectiveProficiency) =>
        update((c) => ({
          proficiencies: restoreProficiency(c.proficiencies, kind, entry.id ?? ''),
        })),
    };
  });
  const all = groups.flatMap((group) => group.entries);
  const reading = groups.filter((group) => group.entries.some((entry) => entry.active));
  // What the class gives isn't known yet, or couldn't be read: the rest isn't all there is
  const classNote = classFailed ? t('classFailed') : classLoading ? tCommon('loading') : null;
  const emptyText = () => {
    if (all.length > 0) return t(readOnly ? 'allOffReadOnly' : 'allOff');
    return t(readOnly ? 'emptyReadOnly' : 'empty');
  };

  return (
    <SectionCard id="sheet-proficiencies">
      <SectionCard.Header>
        <SectionCard.Title icon="tied-scroll" iconVariant="game" hint={t('hint')}>
          {t('title')}
        </SectionCard.Title>
        {!readOnly && (
          <SectionCard.Actions>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="pointer-coarse:min-h-11"
              aria-label={t('editTitle')}
              onClick={() => setEditing(true)}
            >
              <AppIcon name="Pencil" size={14} aria-hidden="true" />
              {t('edit')}
            </Button>
          </SectionCard.Actions>
        )}
      </SectionCard.Header>
      <SectionCard.Body className="flex flex-col gap-4">
        {classNote && <p className="text-muted-foreground text-sm">{classNote}</p>}
        {reading.length > 0 ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            {reading.map((group) => (
              <ProficiencyTags key={group.kind} {...group} />
            ))}
          </div>
        ) : (
          !classNote && <p className="text-muted-foreground text-sm">{emptyText()}</p>
        )}
      </SectionCard.Body>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent
          className="character-context flex max-h-[calc(100dvh-1rem)] flex-col sm:max-w-[560px]"
          style={characterTheme(character.accentColor).style}
        >
          <DialogHeader>
            <DialogTitle>{t('editTitle')}</DialogTitle>
            <DialogDescription>{t('editDescription')}</DialogDescription>
          </DialogHeader>
          {/* The padding keeps the focus ring of what touches the edge from being cut */}
          <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pb-1">
            {classNote && <p className="text-muted-foreground text-sm">{classNote}</p>}
            {groups.map((group) => (
              <ProficiencyEditor key={group.kind} {...group} complete={!classNote} />
            ))}
          </div>
          <DraftDialogFooter>
            <DialogClose asChild>
              <Button variant="character">{tCommon('done')}</Button>
            </DialogClose>
          </DraftDialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

interface GroupProps {
  kind: ProficiencyKind;
  entries: EffectiveProficiency[];
  labelOf: (entry: EffectiveProficiency) => string;
  originLabel: (entry: EffectiveProficiency) => string;
  options: ChoiceOption[];
  loading: boolean;
  /** `listed`: `value` is an id from the list; otherwise the player's own text. */
  onAdd: (value: string, listed: boolean) => void;
  onRemove: (entry: EffectiveProficiency) => void;
  onRestore: (entry: EffectiveProficiency) => void;
}

function KindHeading({ kind, id }: { kind: ProficiencyKind; id: string }) {
  const t = useTranslations('proficiencies');
  return (
    <h3 id={id} className="text-muted-foreground flex items-center gap-2 text-xs font-semibold">
      <AppIcon
        name={KIND_ICONS[kind]}
        variant="game"
        size={16}
        className="text-character-flare shrink-0"
        aria-hidden="true"
      />
      {t(`kinds.${kind}`)}
    </h3>
  );
}

/** Reading: only what counts, each opening where it comes from. */
function ProficiencyTags({ kind, entries, labelOf, originLabel }: GroupProps) {
  const headingId = `proficiencies-${kind}`;
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-2">
      <KindHeading kind={kind} id={headingId} />
      <ul className="flex flex-wrap gap-1.5 pointer-coarse:gap-2">
        {entries
          .filter((entry) => entry.active)
          .map((entry) => (
            <li key={keyOf(entry)} className="max-w-full">
              <ProficiencyTag kind={kind} label={labelOf(entry)} origin={originLabel(entry)} />
            </li>
          ))}
      </ul>
    </section>
  );
}

function ProficiencyTag({
  kind,
  label,
  origin,
}: {
  kind: ProficiencyKind;
  label: string;
  origin: string;
}) {
  const t = useTranslations('proficiencies');
  return (
    <Popover>
      <PopoverTrigger className="focus-ring border-border bg-secondary text-secondary-foreground hover:bg-muted flex min-h-7 max-w-full cursor-pointer items-center rounded-md border px-2.5 py-1 text-left text-sm font-medium wrap-anywhere pointer-coarse:min-h-9">
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-64" aria-label={label}>
        <p className="font-semibold wrap-anywhere">{label}</p>
        <p className="text-muted-foreground mt-1">
          {t(`kinds.${kind}`)} · {t(kind === 'languages' ? 'onLanguage' : 'on')}
        </p>
        <p className="text-muted-foreground">{origin}</p>
      </PopoverContent>
    </Popover>
  );
}

const keyOf = (entry: EffectiveProficiency) => entry.id ?? `own:${entry.text}`;

/**
 * Editing: one kind, empty or not, with what is turned off too. Not `complete` while what the class
 * gives is missing: an empty kind then doesn't say there is nothing.
 */
function ProficiencyEditor({
  kind,
  entries,
  labelOf,
  originLabel,
  options,
  loading,
  onAdd,
  onRemove,
  onRestore,
  complete,
}: GroupProps & { complete: boolean }) {
  const t = useTranslations('proficiencies');
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const kindLabel = t(`kinds.${kind}`);
  const headingId = `proficiencies-edit-${kind}`;
  const addKey = `add:${kind}`;
  const { root, next } = useFocusAfterRemove<HTMLElement>();
  const addButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const matched = options.some((option) => option.value === value) ? value : null;

  // Opening the form takes the focus to its field, and all of it into view: the dialog scrolls, and
  // its footer would hide the form's own buttons ("Other…" adds a field, which moves them down)
  useEffect(() => {
    const element = form.current;
    if (!adding || !element) return;
    element.querySelector<HTMLElement>('[role="combobox"]')?.focus({ preventScroll: true });
    const reveal = () => element.scrollIntoView({ block: 'nearest' });
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const size = new ResizeObserver(reveal);
    size.observe(element);
    return () => size.disconnect();
  }, [adding]);

  const close = () => {
    // The form leaves with the focus in it: it goes back to the button that opened it
    flushSync(() => {
      setAdding(false);
      setValue('');
    });
    addButton.current?.focus();
  };
  const remove = (entry: EffectiveProficiency) => {
    next(keyOf(entry), neighbours(entries.map(keyOf), keyOf(entry), addKey));
    onRemove(entry);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim()) return;
    onAdd(matched ?? value, matched !== null);
    close();
  };

  return (
    <section ref={root} aria-labelledby={headingId} className="flex min-w-0 flex-col gap-1">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <KindHeading kind={kind} id={headingId} />
        {!adding && (
          <Button
            ref={addButton}
            data-focus-key={addKey}
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            aria-label={t('add', { kind: kindLabel })}
            onClick={() => setAdding(true)}
          >
            <AppIcon name="Plus" size={14} aria-hidden="true" />
            {t('confirmAdd')}
          </Button>
        )}
      </div>

      {adding && (
        <form onSubmit={submit} ref={form} className="mb-2 flex flex-col gap-2">
          <ChoiceSelect
            id={`proficiency-add-${kind}`}
            label={t('addLabel', { kind: kindLabel })}
            value={value}
            matched={matched}
            options={options}
            loading={loading}
            placeholder={t('placeholder')}
            otherLabel={t('other')}
            otherPlaceholder={t('otherPlaceholder')}
            maxLength={OWN_MAX}
            onChange={setValue}
          />
          <div className="flex justify-end gap-2">
            <Button
              // Stands in for "Add", gone while the form is open, when the last entry is removed
              data-focus-key={addKey}
              type="button"
              variant="ghost"
              size="sm"
              className="pointer-coarse:min-h-11"
              onClick={close}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              variant="character"
              size="sm"
              className="pointer-coarse:min-h-11"
              disabled={!value.trim()}
            >
              {t('confirmAdd')}
            </Button>
          </div>
        </form>
      )}

      {entries.length === 0 ? (
        !adding && complete && <p className="text-muted-foreground text-sm">{t('none')}</p>
      ) : (
        <ul className="divide-border border-border divide-y rounded-md border">
          {entries.map((entry) => {
            const label = labelOf(entry);
            return (
              <li key={keyOf(entry)} className="flex min-h-11 items-center gap-2 pl-3">
                <span className="flex min-w-0 flex-1 flex-col py-1">
                  <span
                    className={cn(
                      'text-sm font-medium wrap-anywhere',
                      !entry.active && 'text-muted-foreground line-through',
                    )}
                  >
                    {label}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {originLabel(entry)}
                    {!entry.active && ` · ${t(kind === 'languages' ? 'offLanguage' : 'off')}`}
                  </span>
                </span>
                <ProficiencyAction
                  entry={entry}
                  label={label}
                  granted={GRANTED.has(entry.origin.type)}
                  onRemove={remove}
                  onRestore={onRestore}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Off for what is given (it stays, crossed out), back on for one turned off, out for the player's. */
function ProficiencyAction({
  entry,
  label,
  granted,
  onRemove,
  onRestore,
}: {
  entry: EffectiveProficiency;
  label: string;
  granted: boolean;
  onRemove: (entry: EffectiveProficiency) => void;
  onRestore: (entry: EffectiveProficiency) => void;
}) {
  const t = useTranslations('proficiencies');
  const restore = granted && !entry.active;
  const name = restore
    ? t('turnOn', { label })
    : granted
      ? t('turnOff', { label })
      : t('remove', { label });

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-focus-key={keyOf(entry)}
      aria-label={name}
      onClick={() => (restore ? onRestore(entry) : onRemove(entry))}
      className="text-muted-foreground hover:text-foreground min-h-11 min-w-11 shrink-0"
    >
      {t(restore ? 'turnOnShort' : granted ? 'turnOffShort' : 'removeShort')}
    </Button>
  );
}
