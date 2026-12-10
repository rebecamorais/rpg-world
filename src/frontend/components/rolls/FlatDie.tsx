import { cn } from '@frontend/lib/utils';

const OUTLINE: Record<number, string> = {
  4: 'M12 2.5 22.5 20.500h-21z',
  6: 'M4 4h16v16H4z',
  8: 'M12 1.500 21.500 12 12 22.500 2.500 12z',
  10: 'M12 1.500 22 10v4.500L12 22.500 2 14.500V10z',
  12: 'M12 1.500 18.500 3.700 22.300 9v6L18.500 20.300 12 22.500 5.500 20.300 1.700 15V9L5.500 3.700z',
  20: 'M12 1.500 21.500 6.800v10.400L12 22.500 2.500 17.200V6.800z',
  100: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21z',
};

/** A die drawn flat: its outline, and its number once there is one. */
export function FlatDie({
  faces,
  value,
  rolling = false,
  dropped = false,
  kept = false,
  tone,
  accent = false,
  size = 'md',
}: {
  faces: number;
  value?: number | string;
  rolling?: boolean;
  dropped?: boolean;
  /** The one that counts, of two: filled, beside the one that is dropped. */
  kept?: boolean;
  tone?: 'good' | 'bad';
  /** In the character's color: part of something to press. */
  accent?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={cn(
        'relative inline-grid shrink-0 place-items-center font-mono font-bold tabular-nums',
        size === 'sm' ? 'size-7 text-xs' : 'size-12 text-base',
        dropped ? 'text-muted-foreground opacity-60' : 'text-foreground',
        (accent || kept) && 'text-character-flare',
        tone === 'good' && 'text-success-flare',
        tone === 'bad' && 'text-danger-flare',
      )}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={cn(
          'absolute inset-0 size-full stroke-current',
          kept ? 'fill-current/20' : 'fill-none',
          rolling
            ? 'text-character-flare motion-safe:animate-spin'
            : kept
              ? 'stroke-2'
              : 'stroke-[1.4]',
        )}
      >
        <path d={OUTLINE[faces] ?? OUTLINE[6]} strokeLinejoin="round" />
      </svg>
      <span className={cn('relative', faces === 4 && 'pt-2', dropped && 'line-through')}>
        {value}
      </span>
    </span>
  );
}
