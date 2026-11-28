/*
 * RPGWorld validation profiles for pt-BR: rules text (SRD content with 5etools tags) and app
 * interface (next-intl ICU messages).
 */
import type { LengthBounds, ValidationProfile } from '../../core/contracts';
import { loadGlossary } from './glossary';
import { fiveToolsGrammar } from './tags';
import { unitPolicyPtBR } from './units.pt-BR';

export type SegmentKind = 'rules' | 'ui';

// Plain dice notation outside tags: "d20", "2d6". Dice inside {@dice} are checked with the tags.
const DICE = /(?<![\p{L}\p{N}])\d*d\d+(?![\p{L}\p{N}])/giu;

// Stage A2: good translations were 96–121% of the source; the two answers that translated the retry
// message were 22% and 44%.
const LENGTH: LengthBounds = {
  minSourceLength: 40,
  errorBelow: 0.5,
  errorAbove: 2,
  warnBelow: 0.75,
  warnAbove: 1.6,
};

// Text of a prompt or of a retry message, and leftovers of masking.
const ECHO = [
  /<\/?t\d+\/?>/,
  /marcador(?:es)? (?:permitidos?|obrigatórios?|esperados?)/i,
  /resposta (?:é |está )?inv[aá]lida/i,
  /^\s*(?:aqui está|segue a tradução|tradução\s*:|translation\s*:|here is)/i,
  /\b(?:translate the following|do not translate|traduza o (?:texto|seguinte)|não traduza)\b/i,
  /\b(?:pt-BR|Brazilian Portuguese|português do Brasil)\b/i,
];

const REFUSAL = [
  /não (?:tenho (?:a )?capacidade|posso (?:traduzir|ajudar|fazer|atender))/i,
  /como (?:um )?modelo de (?:linguagem|IA)/i,
  /\bI(?:'m| am) (?:sorry|unable)\b|\bI can(?:'t|not) (?:help|translate|assist)\b/i,
  /^\s*desculpe,? (?:mas )?(?:eu )?não/i,
];

// Numbers written as words. Left out on purpose: "a"/"an" (articles), "segundo" (also a unit of time and
// "according to"), "quarto" (also a room).
const EN_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  twenty: 20,
  once: 1,
  twice: 2,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};
const PT_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  vinte: 20,
  primeiro: 1,
  primeira: 1,
  terceiro: 3,
  terceira: 3,
  quinto: 5,
  quinta: 5,
  sexto: 6,
  sexta: 6,
  sétimo: 7,
  sétima: 7,
  oitavo: 8,
  oitava: 8,
  nono: 9,
  nona: 9,
  décimo: 10,
  décima: 10,
};

let glossary: ReturnType<typeof loadGlossary> | undefined;

export function rpgworldProfile(kind: SegmentKind): ValidationProfile {
  glossary ??= loadGlossary();
  return {
    kind,
    targetLocale: 'pt-BR',
    icu: kind === 'ui',
    markup: kind === 'rules' ? fiveToolsGrammar : undefined,
    verbatim: [{ name: 'dice', pattern: DICE }],
    units: unitPolicyPtBR,
    numberWords: { source: EN_WORDS, target: PT_WORDS },
    glossary,
    length: LENGTH,
    echo: ECHO,
    refusal: REFUSAL,
  };
}
