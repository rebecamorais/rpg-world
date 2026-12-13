/** The Homebrew page's tabs: the kinds of homebrew that work today. Plain module: the page reads it. */
export const HOMEBREW_CATEGORIES = ['items', 'spells'] as const;
export type HomebrewCategory = (typeof HOMEBREW_CATEGORIES)[number];
