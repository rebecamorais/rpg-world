import * as React from 'react';

import { Hint } from '@frontend/components/ui/hint';
import { AppIcon } from '@frontend/components/ui/icon';
import { cn } from '@frontend/lib/utils';

interface StatBlockProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  /** Game icon name (game-icons.net), or a system icon with `iconVariant="system"`. */
  icon: string;
  iconVariant?: 'system' | 'game';
  /** The number's name, always on screen. */
  label: string;
  /** A shorter name for the screen; screen readers and the explanation keep the whole one. */
  shortLabel?: string;
  /** What the number means: it opens from the icon (hover, or tap on a touch screen). */
  hint?: string;
  /** Shown after the value, e.g. "m" for speed. */
  unit?: string;
  /** A line under the value, e.g. where the number comes from. */
  footer?: React.ReactNode;
  /** The value, usually an editable control (GhostInput, Select). */
  children: React.ReactNode;
}

/**
 * A single combat number on the sheet: armor class, initiative, speed, hit dice. The name is always
 * on screen, over the icon and the value (docs/principios-de-ux.md); `hint` opens from the icon, on
 * hover or on tap.
 */
function StatBlock({
  icon,
  iconVariant = 'game',
  label,
  shortLabel,
  hint,
  unit,
  footer,
  children,
  className,
  ...props
}: StatBlockProps) {
  return (
    <div
      className={cn(
        'border-input bg-muted hover:border-character-muted min-w-0 rounded-xl border transition-colors',
        className,
      )}
      {...props}
    >
      {/* Measured on the block itself: in a narrow one (three across a small phone) the icon goes
          over the value, so the value keeps the whole width */}
      <div className="@container flex flex-col items-center gap-1 px-1 py-2">
        <span className="text-muted-foreground max-w-full text-center text-xs">
          {shortLabel ? (
            <>
              <span aria-hidden="true">{shortLabel}</span>
              <span className="sr-only">{label}</span>
            </>
          ) : (
            label
          )}
        </span>
        <div className="flex max-w-full min-w-0 flex-col items-center gap-1 @min-[5.5rem]:flex-row @min-[5.5rem]:gap-2">
          <Hint label={label} hint={hint} className="shrink-0">
            <AppIcon
              name={icon}
              variant={iconVariant}
              size="lg"
              className="text-character-flare"
              aria-hidden="true"
            />
          </Hint>
          <div className="text-foreground flex min-w-0 items-baseline gap-0.5 font-mono text-xl font-bold tabular-nums">
            {children}
            {unit && <span className="text-caption text-muted-foreground font-sans">{unit}</span>}
          </div>
        </div>
        {footer}
      </div>
    </div>
  );
}

export { StatBlock };
