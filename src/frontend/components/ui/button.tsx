import * as React from 'react';

import { Slot } from '@radix-ui/react-slot';
import { type VariantProps, cva } from 'class-variance-authority';

import { Spinner } from '@frontend/components/ui/spinner';
import { cn } from '@frontend/lib/utils';

const buttonVariants = cva(
  'focus-ring touch-target inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-wait [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-on hover:bg-primary/90 shadow',
        // White on it is 4.8:1; on hover the light page shows through, and at /90 it fell to 4.35:1
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/95 shadow-sm',
        /** Red text, no fill: removing one row of a list. A whole-thing delete uses `destructive`. */
        'destructive-ghost': 'text-danger-flare hover:bg-danger-surface hover:text-danger-flare',
        /**
         * Red text on a red tint: the irreversible step of a flow (deleting the account), quieter
         * than `destructive`.
         */
        danger:
          'border-danger-muted bg-danger-surface text-danger-flare hover:bg-danger-muted hover:text-foreground border shadow-sm',
        outline:
          'border-border bg-background hover:bg-muted hover:text-foreground border shadow-sm',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-muted border shadow-sm',
        character: 'bg-character hover:bg-character/90 text-character-on shadow',
        ghost: 'hover:bg-muted hover:text-foreground',
        link: 'text-primary-flare underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-sm',
        lg: 'h-10 rounded-md px-8',
        /** The pages' big calls to action (the home's hero, the end of Features). */
        xl: 'h-12 rounded-md px-8 text-base font-semibold',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner, blocks clicks and announces the busy state. Ignored with `asChild`. */
  loading?: boolean;
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, className }));

  if (asChild) {
    return (
      <Slot className={classes} {...props}>
        {children}
      </Slot>
    );
  }

  return (
    <button
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner aria-hidden="true" />}
      {children}
    </button>
  );
}

export { Button, buttonVariants };
