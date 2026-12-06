/**
 * Pixel offset for scrolling content clear of the sticky header
 * and (when present) the section jump bar.
 */
export function getStickyChromeOffset(extra = 8) {
    if (typeof document === 'undefined') return 120;
    const header = document.querySelector('.header');
    const jumpBar = document.querySelector('.section-jump-bar');
    const headerH = header ? Math.ceil(header.getBoundingClientRect().height) : 56;
    const jumpH = jumpBar ? Math.ceil(jumpBar.getBoundingClientRect().height) : 0;
    return headerH + jumpH + extra;
}

/**
 * Smooth-scroll so `el` sits just below sticky chrome.
 */
export function scrollElementBelowChrome(el, { behavior = 'smooth', extra = 8 } = {}) {
    if (!el || typeof window === 'undefined') return;
    const offset = getStickyChromeOffset(extra);
    const top = el.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, top), behavior });
}
