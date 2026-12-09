/**
 * Says the last result to screen readers ("Stealth: 17"), outside the result panel, so closing
 * the panel never cuts the announcement (plan of #366, decision 12).
 */
export function RollAnnouncer({ text }: { text: string }) {
  return (
    <div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="roll-announcer">
      {text}
    </div>
  );
}
