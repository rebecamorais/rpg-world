/*
 * The validator: every check of a profile over one segment. A segment with any error is barred;
 * warnings go to the reviewer. Nothing here knows the project: the profile brings its markup, units
 * and glossary.
 */
import type { Issue, Segment, ValidationProfile } from '../core/contracts';
import { checkGlossary } from './glossary';
import { checkIcu } from './icu';
import { checkNumbers, checkVerbatim } from './numbers';
import { checkEcho, checkLength, checkTruncation } from './sanity';

export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
}

export function validate(segment: Segment, profile: ValidationProfile): ValidationResult {
  const { source, target } = segment;
  const markup = profile.markup;
  const plain = (text: string) => (markup ? markup.plain(text) : text);
  const issues: Issue[] = [...checkTruncation(segment)];

  if (profile.icu) issues.push(...checkIcu(source, target, profile.targetLocale));

  if (markup) {
    const a = markup.keys(source);
    const b = markup.keys(target);
    if (a.join() !== b.join())
      issues.push({ check: 'tags', severity: 'error', message: `source [${a}] target [${b}]` });
    const before = new Set(markup.broken(source));
    const broken = markup.broken(target).filter((p) => !before.has(p));
    if (broken.length)
      issues.push({ check: 'markup', severity: 'error', message: broken.join('; ') });
  }

  const verbatim = profile.verbatim ?? [];
  issues.push(...checkVerbatim(plain(source), plain(target), verbatim));
  issues.push(
    ...checkNumbers(source, target, {
      ignore: [...(markup ? [markup.spans] : []), ...verbatim.map((v) => v.pattern)],
      units: profile.units,
      numberWords: profile.numberWords,
    }),
  );

  issues.push(...checkLength(plain(source), plain(target), profile.length));
  issues.push(...checkEcho(source, target, profile.echo, 'instruction-echo'));
  issues.push(...checkEcho(source, target, profile.refusal, 'refusal'));
  issues.push(...checkGlossary(plain(source), plain(target), profile.glossary ?? [], profile.kind));

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
