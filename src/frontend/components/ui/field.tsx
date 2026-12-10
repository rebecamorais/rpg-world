import * as React from 'react';

import { GhostInput } from '@frontend/components/ui/ghost-input';
import { Label } from '@frontend/components/ui/label';
import { cn } from '@frontend/lib/utils';

/** Small uppercase label used on the character sheet (stats, sections, inline fields). */
function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  return <Label className={cn('text-label text-muted-foreground', className)} {...props} />;
}

/**
 * The sheet's field look: a filled box with a border that takes the character's color on hover.
 * InlineField uses it, and so do the Lore's text boxes, so every field there looks the same.
 */
const FIELD_SURFACE =
  'bg-muted border-input hover:border-character-muted focus-visible:bg-background border border-solid';

interface InlineFieldProps extends React.ComponentProps<typeof GhostInput> {
  id: string;
  label: string;
}

/** Label on top of a GhostInput: a text field that reads as plain text until edited. */
function InlineField({ id, label, className, containerClassName, ...props }: InlineFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1', containerClassName)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <GhostInput
        id={id}
        className={cn(FIELD_SURFACE, 'h-10 px-3 font-medium', className)}
        // The pencil inside the box, not on its border
        containerClassName="[&>svg]:right-1.5"
        {...props}
      />
    </div>
  );
}

export { FIELD_SURFACE, FieldLabel, InlineField };
