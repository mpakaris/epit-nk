'use client';

// On mobile the page itself (window) is the only scroller.

import { useEffect, useState } from 'react';
import { isScrollLocked } from '@/lib/scrollLock';

/** True once the page is scrolled further than `threshold` px. Held while a sheet locks the page. */
export function useScrolledPast(threshold) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    // The lock moves the body, which reports scrollY 0
    const update = () => { if (!isScrollLocked()) setPast(window.scrollY > threshold); };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [threshold]);
  return past;
}

/** Jumps to the top when `key` changes, e.g. on the next step of a form. */
export function useScrollTopOnChange(key) {
  useEffect(() => { window.scrollTo(0, 0); }, [key]);
}
