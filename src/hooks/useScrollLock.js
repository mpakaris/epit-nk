'use client';

import { useLayoutEffect } from 'react';
import { lockScroll } from '@/lib/scrollLock';

/** Locks body scroll while `locked` is true; restores scroll position on unlock. */
export function useScrollLock(locked) {
  useLayoutEffect(() => (locked ? lockScroll() : undefined), [locked]);
}
