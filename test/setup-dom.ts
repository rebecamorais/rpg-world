import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// What Radix Select and Sonner call, always replaced, even where jsdom has its own. jsdom (31.1+)
// throws on `setPointerCapture` for a pointer it isn't simulating, such as `fireEvent.pointerDown`
Element.prototype.setPointerCapture = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

// Every media query answers "doesn't match" (a phone-sized, touch-free screen), unless a test stubs
// matchMedia itself. Always replaced: jsdom's own (31.1+) answers for a 1024px desktop
window.matchMedia = (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList;
