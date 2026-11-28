/*
 * Glossary: when the source has a term, the target must have one of its accepted forms.
 * An approved required term missing bars the segment; a proposed or contextual one warns.
 */
import type { GlossaryEntry, Issue } from '../core/contracts';

const severityOf = (entry: GlossaryEntry): Issue['severity'] | null => {
  if (entry.enforcement === 'advisory') return null;
  return entry.enforcement === 'required' && entry.status === 'approved' ? 'error' : 'warning';
};

export function checkGlossary(
  source: string,
  target: string,
  entries: GlossaryEntry[],
  kind: string,
): Issue[] {
  return entries.flatMap((entry) => {
    const severity = severityOf(entry);
    if (!severity) return [];
    if (entry.scope.length && !entry.scope.includes(kind)) return [];
    entry.source.lastIndex = 0;
    entry.accepted.lastIndex = 0;
    if (!entry.source.test(source) || entry.accepted.test(target)) return [];
    return [
      {
        check: 'glossary',
        severity,
        message: `"${entry.id}" → "${entry.target}" (${entry.status}, ${entry.enforcement})`,
      },
    ];
  });
}
