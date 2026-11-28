/*
 * Checks that catch an answer that is not a translation: far off in length, instruction text
 * echoed back, a refusal, or a cut answer. They are heuristics except the finish reason.
 */
import type { Issue, LengthBounds, Segment } from '../core/contracts';

export function checkLength(source: string, target: string, bounds: LengthBounds): Issue[] {
  const a = source.trim().length;
  if (a < bounds.minSourceLength) return [];
  const ratio = target.trim().length / a;
  const message = `target is ${Math.round(ratio * 100)}% of the source length`;
  if (ratio < bounds.errorBelow || ratio > bounds.errorAbove)
    return [{ check: 'length', severity: 'error', message }];
  if (ratio < bounds.warnBelow || ratio > bounds.warnAbove)
    return [{ check: 'length', severity: 'warning', message }];
  return [];
}

/** A pattern that matches the target and not the source: text the model was not asked to write. */
export function checkEcho(
  source: string,
  target: string,
  patterns: RegExp[],
  check: string,
): Issue[] {
  const found = patterns.filter((p) => p.test(target) && !p.test(source));
  return found.length
    ? [{ check, severity: 'error', message: `matches ${found.map(String).join(', ')}` }]
    : [];
}

// A sentence that ends: punctuation, a closing bracket or quote, or markup.
const MIN_SENTENCE = 20;
const ENDED = /[.!?:;…)\]"'”»}>*]\s*$/u;

export function checkTruncation(segment: Segment): Issue[] {
  const target = segment.target.trim();
  if (!target) return [{ check: 'empty', severity: 'error', message: 'the target is empty' }];
  if (segment.finishReason !== undefined && segment.finishReason !== 'stop')
    return [
      {
        check: 'truncated',
        severity: 'error',
        message: `the model stopped with "${segment.finishReason}"`,
      },
    ];
  // Labels and abbreviations ("Pass. Perc.", "Level {level}") are not sentences.
  if (
    segment.source.trim().length >= MIN_SENTENCE &&
    ENDED.test(segment.source) &&
    !ENDED.test(target)
  )
    return [
      {
        check: 'truncated',
        severity: 'error',
        message: 'the source ends a sentence, the target does not',
      },
    ];
  return [];
}
