import '@testing-library/jest-dom/vitest';

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const size = blob instanceof Blob ? blob.size : 0;
    return `blob:mock-phyzix/${size}-${Math.random().toString(36).slice(2, 8)}`;
  };
}

if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {};
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// jsdom 26 omits `.style` on MathML elements rendered by KaTeX inside <button>,
// causing dom-accessibility-api's getComputedStyle() check to throw.
if (
  typeof window !== 'undefined' &&
  typeof window.getComputedStyle === 'function'
) {
  const originalGetComputedStyle = window.getComputedStyle.bind(window);
  window.getComputedStyle = (elt: Element, pseudoElt?: string | null) => {
    if (elt && typeof (elt as HTMLElement).style === 'undefined') {
      return originalGetComputedStyle(
        document.createElement('span'),
        pseudoElt,
      );
    }
    return originalGetComputedStyle(elt, pseudoElt);
  };
}
