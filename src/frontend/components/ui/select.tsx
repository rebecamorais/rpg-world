'use client';

import * as React from 'react';

import * as SelectPrimitive from '@radix-ui/react-select';

import { AppIcon } from '@frontend/components/ui/icon';
import { cn } from '@frontend/lib/utils';

const Select = SelectPrimitive.Root;

const SelectGroup = SelectPrimitive.Group;

const SelectValue = SelectPrimitive.Value;

const LIST_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * Keys that move through the list, pressed between opening it and the list taking focus. Radix
 * measures and places the list first (some 40 ms, more on a busy phone), and until then the keys
 * still reach the field, which ignores them. They are kept and handed over, in order, once an
 * option has focus. The list's own element holds the wait, so closing it early drops them.
 */
function useKeysBeforeList() {
  const early = React.useRef<{ list: HTMLElement | null; keys: string[] }>({
    list: null,
    keys: [],
  });

  return (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const field = event.currentTarget;
    if (!LIST_KEYS.has(event.key) || field.getAttribute('aria-expanded') !== 'true') return;
    const list = document.getElementById(field.getAttribute('aria-controls') ?? '');
    if (!list) return;
    event.preventDefault();
    if (early.current.list === list) {
      early.current.keys.push(event.key);
      return;
    }
    const keys = [event.key];
    early.current = { list, keys };
    const handOver = () => {
      const key = keys.shift();
      if (!key || !list.contains(document.activeElement)) return;
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      // Radix moves the focus in a timeout of its own: the next key starts from where it lands
      setTimeout(handOver);
    };
    list.addEventListener('focusin', () => setTimeout(handOver), { once: true });
  };
}

function SelectTrigger({
  className,
  children,
  onKeyDown,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  const keepEarlyKeys = useKeysBeforeList();
  return (
    <SelectPrimitive.Trigger
      className={cn(
        'border-border data-[placeholder]:text-muted-foreground focus-ring bg-card/50 hover:bg-card/80 flex h-10 w-full items-center justify-between rounded-md border px-3 py-2 text-sm whitespace-nowrap shadow-sm backdrop-blur-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1',
        className,
      )}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        keepEarlyKeys(event);
      }}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <AppIcon name="ChevronDown" size={16} className="text-muted-foreground" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      {...props}
    >
      <AppIcon name="ChevronUp" size={16} />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn('flex cursor-default items-center justify-center py-1', className)}
      {...props}
    >
      <AppIcon name="ChevronDown" size={16} />
    </SelectPrimitive.ScrollDownButton>
  );
}

interface KeepFocusedOptionInPlaceProps {
  viewport: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}

/**
 * Options that arrive or leave while the list is open (a catalog that answers late, a table that
 * changes) don't push the focused option out of view: the list scrolls by as much as the option
 * moved, so it stays under the same spot. Focus itself never moves. A class, because only
 * `getSnapshotBeforeUpdate` sees where the option was just before the change.
 */
class KeepFocusedOptionInPlace extends React.Component<KeepFocusedOptionInPlaceProps> {
  /** The focused option and how far it is from the top of the list, or null with none. */
  private focusedOption() {
    const viewport = this.props.viewport.current;
    const option = document.activeElement;
    if (!viewport || option === viewport || !viewport.contains(option)) return null;
    const top = option!.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    return { option, top };
  }

  getSnapshotBeforeUpdate() {
    return this.focusedOption();
  }

  componentDidUpdate(
    _props: unknown,
    _state: unknown,
    before: ReturnType<KeepFocusedOptionInPlace['focusedOption']>,
  ) {
    const after = this.focusedOption();
    if (!before || before.option !== after?.option || before.top === after?.top) return;
    this.props.viewport.current!.scrollTop += after!.top - before.top;
  }

  render() {
    return this.props.children;
  }
}

/**
 * The list is never taller than 20rem nor than the room left on screen (Radix measures it, minus
 * `collisionPadding`), and flips above the field when there is more room there. Long lists scroll
 * inside; Radix gives the listbox semantics, the arrow keys, Home, End, typeahead and Escape, and
 * locks the page scroll while it is open.
 */
function SelectContent({
  className,
  children,
  position = 'popper',
  collisionPadding = 8,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  const viewport = React.useRef<HTMLDivElement>(null);
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        className={cn(
          'bg-popover/95 text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 border-border relative z-[100] max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[8rem] origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl border shadow-2xl backdrop-blur-xl',
          position === 'popper' &&
            'data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1',
          className,
        )}
        position={position}
        collisionPadding={collisionPadding}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          ref={viewport}
          className={cn(
            'p-1',
            position === 'popper' &&
              'h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]',
          )}
        >
          <KeepFocusedOptionInPlace viewport={viewport}>{children}</KeepFocusedOptionInPlace>
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      className={cn('px-2 py-1.5 text-sm font-semibold', className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'focus:bg-primary-surface focus:text-primary-flare data-[state=checked]:bg-primary-surface relative flex w-full cursor-pointer items-center rounded-lg py-2 pr-8 pl-8 text-sm font-medium transition-colors outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <AppIcon name="Check" size={16} className="text-primary-flare" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator className={cn('bg-muted -mx-1 my-1 h-px', className)} {...props} />
  );
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
};
