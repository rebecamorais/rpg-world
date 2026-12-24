'use client';

import * as React from 'react';

import { useEarlyTyping } from '@frontend/hooks/useEarlyTyping';
import { EARLY_TYPING_ATTRIBUTE } from '@frontend/lib/early-typing';
import { cn } from '@frontend/lib/utils';

function Textarea({ className, ref, ...props }: React.ComponentProps<'textarea'>) {
  const field = useEarlyTyping(ref);
  return (
    <textarea
      ref={field}
      {...{ [EARLY_TYPING_ATTRIBUTE]: true }}
      className={cn(
        'border-input bg-background placeholder:text-placeholder focus-ring aria-invalid:border-danger flex min-h-[80px] w-full rounded-md border px-3 py-2 text-base focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
