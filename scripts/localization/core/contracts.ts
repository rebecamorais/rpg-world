/*
 * Contracts between the generic pipeline (core, validation) and a project adapter.
 * Nothing here knows about D&D, 5etools or the RPGWorld files: an adapter fills these in.
 */

export type Severity = 'error' | 'warning';

/** One finding of the validator. `error` bars the segment; `warning` goes to the reviewer. */
export interface Issue {
  check: string;
  severity: Severity;
  message: string;
}

/** Inline markup of the project (tags that carry identifiers), compared between source and target. */
export interface MarkupGrammar {
  /** Keys that must be the same multiset in source and target (identifiers, not display text). */
  keys(text: string): string[];
  /** Markup left broken in the text (unclosed tags, stray braces), described for the reviewer. */
  broken(text: string): string[];
  /** The text as the reader sees it: markup replaced by its display text. */
  plain(text: string): string;
  /** Spans that carry their own numbers (tags): removed before numbers are compared. */
  spans: RegExp;
}

export interface UnitConversion {
  from: string;
  unit: string;
}

export interface UnitFlag {
  text: string;
  reason: string;
}

export interface UnitResult {
  /** The source text with every supported measurement converted (still in the source language). */
  text: string;
  conversions: UnitConversion[];
  /** Expressions the policy does not convert: a person decides. */
  manual: UnitFlag[];
  /** The converted values, in order. */
  values: number[];
  policy: string;
}

/** Unit convention of one target locale. */
export interface UnitPolicy {
  version: string;
  convert(source: string): UnitResult;
  /** A source unit kept after a number in the target ("30 pés"): the conversion was skipped. */
  unconverted: RegExp;
}

/** Numbers written as words: "one" → 1 in the source language, "um" → 1 in the target. */
export interface NumberWords {
  source: Record<string, number>;
  target: Record<string, number>;
}

export type GlossaryStatus = 'approved' | 'proposed';
export type GlossaryEnforcement = 'required' | 'contextual' | 'advisory';

export interface GlossaryEntry {
  id: string;
  target: string;
  status: GlossaryStatus;
  enforcement: GlossaryEnforcement;
  /** Segment kinds the entry applies to; empty means every kind. */
  scope: string[];
  /** The term in the source text. */
  source: RegExp;
  /** The forms accepted in the target text. */
  accepted: RegExp;
}

export interface LengthBounds {
  /** Below this many characters of plain source the ratio says nothing. */
  minSourceLength: number;
  /** target / source, plain text. Outside [errorBelow, errorAbove] bars; outside [warnBelow, warnAbove] warns. */
  errorBelow: number;
  errorAbove: number;
  warnBelow: number;
  warnAbove: number;
}

/** Everything the validator needs about one project, one kind of segment and one target locale. */
export interface ValidationProfile {
  /** Segment kind, matched against glossary scopes ("rules", "ui"). */
  kind: string;
  targetLocale: string;
  /** Parse source and target as ICU MessageFormat. */
  icu: boolean;
  markup?: MarkupGrammar;
  /** Tokens that must be copied exactly (dice notation): compared as multisets. */
  verbatim?: { name: string; pattern: RegExp }[];
  units?: UnitPolicy;
  /** Numbers written as words in each language ("fifth" → 5, "quinto" → 5). */
  numberWords?: NumberWords;
  glossary?: GlossaryEntry[];
  length: LengthBounds;
  /** Text of the prompt or of a retry message showing up in the answer. */
  echo: RegExp[];
  /** The model declining to translate. */
  refusal: RegExp[];
}

export interface Segment {
  source: string;
  target: string;
  /** Why the model stopped, when the text came from a model ("stop", "length"...). */
  finishReason?: string;
}
