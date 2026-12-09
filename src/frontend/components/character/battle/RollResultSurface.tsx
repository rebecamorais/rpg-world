'use client';

import { useMemo } from 'react';

import { Popover, PopoverAnchor, PopoverContent } from '@frontend/components/ui/popover';
import { Sheet, SheetContent, SheetTitle } from '@frontend/components/ui/sheet';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';

/**
 * Where a result opens (plan of #366, decision 12): beside the button that rolled it on a larger
 * screen, from the bottom on a phone. Closing gives the focus back to that button.
 */
export function RollResultSurface({
  open,
  onOpenChange,
  anchor,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: HTMLElement | null;
  /** The panel, given the heading it should use. */
  children: (renderTitle: (title: string) => React.ReactNode) => React.ReactNode;
}) {
  const wide = useMediaQuery('(min-width: 768px)') === true;
  const virtualRef = useMemo(() => ({ current: anchor }), [anchor]);
  const giveFocusBack = (event: Event) => {
    event.preventDefault();
    anchor?.focus();
  };

  if (wide) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverAnchor virtualRef={virtualRef} />
        <PopoverContent
          side="bottom"
          align="end"
          className="w-80"
          aria-labelledby="roll-result-title"
          onCloseAutoFocus={giveFocusBack}
        >
          {children((text) => (
            <h2 id="roll-result-title" className="text-title">
              {text}
            </h2>
          ))}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[85dvh] overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        aria-describedby={undefined}
        onCloseAutoFocus={giveFocusBack}
      >
        {children((text) => (
          <SheetTitle className="text-title pr-10">{text}</SheetTitle>
        ))}
      </SheetContent>
    </Sheet>
  );
}
