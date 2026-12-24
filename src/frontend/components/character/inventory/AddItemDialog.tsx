'use client';

import { useId, useMemo, useRef, useState } from 'react';

import Link from 'next/link';

import { useTranslations } from 'next-intl';

import { LoadError } from '@frontend/components/shared/LoadError';
import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { EmptyState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { Input } from '@frontend/components/ui/input';
import { SelectField } from '@frontend/components/ui/select-field';
import { Skeleton } from '@frontend/components/ui/skeleton';
import { useHomebrewItems } from '@frontend/hooks/useHomebrewItems';
import { useItems } from '@frontend/hooks/useItems';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { normalizeSearch } from '@shared/content/normalize-search';
import { EDITIONS, type Edition } from '@shared/systems/dnd5e/content/editions';
import { ITEM_CATEGORIES, type ItemCategory } from '@shared/systems/dnd5e/content/item.schema';

import { useItemFormat } from './useItemFormat';

const NO_HOMEBREW: ItemDto[] = [];

/** More rows than this is more than anyone scrolls: the search narrows it down. */
const MAX_ROWS = 100;
const FILTER_CLASS = 'border-border bg-muted text-foreground h-10 w-full gap-2 sm:w-auto';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The edition the filter starts on. */
  initialEdition: Edition;
  /** Called with the catalog item; the dialog closes itself. */
  onPick: (item: ItemDto) => void;
  /** The sheet's accent colors (a character's dialog); the app's own without it. */
  style?: React.CSSProperties;
  /** Also the person's own homebrew items (a character's backpack, never the party chest). */
  withHomebrew?: boolean;
}

/** Search the SRD's common items and add one to the backpack. */
export function AddItemDialog({
  open,
  onOpenChange,
  initialEdition,
  onPick,
  style,
  withHomebrew = false,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <AddItemContent
          initialEdition={initialEdition}
          style={style}
          withHomebrew={withHomebrew}
          onPick={(item) => {
            onPick(item);
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

function AddItemContent({
  initialEdition,
  onPick,
  style,
  withHomebrew,
}: Pick<Props, 'initialEdition' | 'onPick' | 'style' | 'withHomebrew'>) {
  const tAdd = useTranslations('characters.inventory.add');
  const tCategories = useTranslations('characters.inventory.categories');
  const tCategory = useTranslations('characters.inventory.category');
  const tEditions = useTranslations('spellsDrawer.editions');
  const tHomebrew = useTranslations('homebrew');
  const catalog = useItems();
  const { list, isLoading } = catalog;
  const load = useLoadFailure({
    failed: catalog.failed,
    loaded: list.length > 0,
    isFetching: catalog.isFetching,
    refetch: catalog.refetch,
    // The list takes over: back to the search, where the person was headed
    onRecover: () => searchRef.current?.focus(),
  });
  // The person's own items, private to them
  const own = useHomebrewItems({ enabled: !!withHomebrew });
  // Disabled, a query still hands back what another screen cached: never offer it here then
  const homebrew = withHomebrew ? own.list : NO_HOMEBREW;
  // Said, or their items would seem gone; the SRD's list stays usable below
  const ownLoad = useLoadFailure({
    failed: !!withHomebrew && own.failed,
    loaded: own.loaded,
    isFetching: own.isFetching,
    refetch: own.refetch,
    onRecover: () => searchRef.current?.focus(),
  });
  const fmt = useItemFormat();

  const [search, setSearch] = useState('');
  const [edition, setEdition] = useState<Edition | null>(initialEdition);
  const [category, setCategory] = useState<ItemCategory | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const homebrewId = useId();

  const matches = useMemo(() => {
    const needle = normalizeSearch(search.trim());
    return list.filter((item) => {
      if (edition && item.edition !== edition) return false;
      if (category && item.category !== category) return false;
      // The id is the English name ("rope-hempen"), so an English search finds a translated item
      return (
        !needle ||
        normalizeSearch(item.name).includes(needle) ||
        normalizeSearch(item.id.replaceAll('-', ' ')).includes(needle)
      );
    });
  }, [list, search, edition, category]);
  // Homebrew goes on a sheet of either edition: the edition filter doesn't hide it
  const ownMatches = useMemo(() => {
    const needle = normalizeSearch(search.trim());
    return homebrew.filter(
      (item) =>
        (!category || item.category === category) &&
        (!needle || normalizeSearch(item.name).includes(needle)),
    );
  }, [homebrew, search, category]);

  const tooMany = matches.length > MAX_ROWS;
  const filtered = search.trim() !== '' || edition !== null || category !== null;
  const clear = () => {
    setSearch('');
    setEdition(null);
    setCategory(null);
  };

  const homebrewHeading = (
    <h3
      id={`${homebrewId}-title`}
      className="text-label text-muted-foreground flex items-center gap-1.5 px-3 py-1"
    >
      <AppIcon name="Wand2" size={14} aria-hidden="true" />
      {tHomebrew('addSection')}
    </h3>
  );

  return (
    <DialogContent
      className="character-context bg-background flex h-[90dvh] max-w-2xl flex-col gap-0 p-0"
      style={style}
      // Start in the search only with a mouse: on a phone that opens the keyboard, which covers
      // the list people came to browse. There the dialog itself takes the focus instead.
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        const fine = window.matchMedia?.('(pointer: fine)').matches;
        (fine ? searchRef.current : (e.currentTarget as HTMLElement | null))?.focus();
      }}
    >
      <DialogHeader className="border-border border-b p-4 sm:p-6">
        <DialogTitle>{tAdd('title')}</DialogTitle>
        <DialogDescription>{tAdd('description')}</DialogDescription>

        <div className="mt-3 flex flex-col gap-3">
          <div className="relative">
            <AppIcon
              name="Search"
              size={18}
              aria-hidden="true"
              className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2"
            />
            <Input
              aria-label={tAdd('searchLabel')}
              placeholder={tAdd('searchPlaceholder')}
              type="search"
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border-border bg-muted text-foreground pl-10"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <SelectField
              aria-label={tAdd('edition')}
              value={edition ?? 'all'}
              onValueChange={(v) => setEdition(v === 'all' ? null : (v as Edition))}
              className={`${FILTER_CLASS} sm:min-w-[150px]`}
              options={[
                { value: 'all', label: tAdd('allEditions') },
                ...EDITIONS.map((e) => ({ value: e, label: tEditions(e) })),
              ]}
            />
            <SelectField
              aria-label={tAdd('category')}
              value={category ?? 'all'}
              onValueChange={(v) => setCategory(v === 'all' ? null : (v as ItemCategory))}
              className={`${FILTER_CLASS} sm:min-w-[200px]`}
              options={[
                { value: 'all', label: tAdd('allCategories') },
                ...ITEM_CATEGORIES.map((c) => ({ value: c, label: tCategories(c) })),
              ]}
            />
          </div>
        </div>
      </DialogHeader>

      <p role="status" className="sr-only">
        {load.failed
          ? null
          : isLoading
            ? tAdd('loading')
            : tAdd('count', { count: matches.length + ownMatches.length })}
      </p>

      <div className="custom-scrollbar flex-1 overflow-y-auto p-2 sm:p-4" aria-busy={isLoading}>
        {load.failed && <LoadError title={tAdd('loadError')} load={load} className="mb-2" />}
        {ownLoad.failed && (
          <section aria-labelledby={`${homebrewId}-title`} className="mb-2">
            {homebrewHeading}
            <LoadError
              title={tHomebrew('loadError')}
              retryName={tHomebrew('retry')}
              load={ownLoad}
            />
          </section>
        )}
        {load.failed && ownMatches.length === 0 ? null : isLoading && !load.failed ? (
          <ul aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2">
                <span className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-1/4" />
                </span>
                <Skeleton className="h-8 w-14" />
              </li>
            ))}
          </ul>
        ) : matches.length === 0 && ownMatches.length === 0 ? (
          <EmptyState
            icon="Search"
            title={tAdd('noResults')}
            className="h-64 border-none bg-transparent"
            action={
              filtered && (
                <Button variant="link" onClick={clear} className="text-character-flare">
                  {tAdd('clear')}
                </Button>
              )
            }
          />
        ) : (
          <>
            {ownMatches.length > 0 && (
              <section aria-labelledby={`${homebrewId}-title`} className="mb-2">
                {homebrewHeading}
                <ul>
                  {ownMatches.map((item) => (
                    <PickRow
                      key={item.key}
                      item={item}
                      label={tAdd('pick', { name: item.name })}
                      category={`${tCategory(item.category)} · ${tHomebrew('badge')}`}
                      edition={tEditions(item.edition)}
                      price={null}
                      weight={item.weight !== null ? fmt.weight(item.weight) : null}
                      onPick={() => onPick(item)}
                    />
                  ))}
                </ul>
              </section>
            )}
            <ul>
              {matches.slice(0, MAX_ROWS).map((item) => (
                <PickRow
                  key={item.key}
                  item={item}
                  label={tAdd('pick', { name: item.name })}
                  category={tCategory(item.category)}
                  edition={edition ? null : tEditions(item.edition)}
                  price={item.value !== null ? fmt.price(item.value) : null}
                  weight={item.weight !== null ? fmt.weight(item.weight) : null}
                  onPick={() => onPick(item)}
                />
              ))}
            </ul>
          </>
        )}
        {tooMany && (
          <p className="text-muted-foreground text-caption px-3 py-2">
            {tAdd('tooMany', { max: MAX_ROWS })}
          </p>
        )}
        {withHomebrew && !isLoading && (
          <p className="px-3 py-2">
            <Link
              href="/homebrew"
              className="text-character-flare text-sm underline-offset-4 hover:underline"
            >
              {tHomebrew('create')}
            </Link>
          </p>
        )}
      </div>
    </DialogContent>
  );
}

function PickRow({
  item,
  label,
  category,
  edition,
  price,
  weight,
  onPick,
}: {
  item: ItemDto;
  label: string;
  category: string;
  edition: string | null;
  price: string | null;
  weight: string | null;
  onPick: () => void;
}) {
  const id = useId();
  return (
    <li>
      {/* The name says what the button does ("Add Rope"); the rest of the row (category, price,
          weight) is read as its description, so it isn't lost behind the label */}
      <button
        type="button"
        aria-label={label}
        aria-describedby={`${id}-kind ${id}-cost`}
        onClick={onPick}
        className="hover:bg-muted focus-visible:outline-ring flex w-full items-center gap-3 rounded-md px-3 py-2 text-left focus-visible:outline-2"
      >
        <span className="min-w-0 flex-1">
          <span className="text-foreground block truncate font-medium">{item.name}</span>
          <span id={`${id}-kind`} className="text-muted-foreground text-label block">
            {[category, edition].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span
          id={`${id}-cost`}
          className="text-muted-foreground flex flex-col items-end text-sm tabular-nums"
        >
          <span>{price}</span>
          {/* Units in their own case: "1 kg", not "1 KG" */}
          <span className="text-caption">{weight}</span>
        </span>
        <AppIcon
          name="Plus"
          size={16}
          aria-hidden="true"
          className="text-character-flare shrink-0"
        />
      </button>
    </li>
  );
}
