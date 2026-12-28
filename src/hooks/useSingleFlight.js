'use client';

import { useCallback, useRef } from 'react';

/**
 * `const once = useSingleFlight()` at the top of a screen, then `once('name', handler)`.
 * The handler ignores further taps while it is still running, so nothing is created twice.
 */
export default function useSingleFlight() {
  const running = useRef(new Set());
  return useCallback((name, handler) => async (...args) => {
    if (running.current.has(name)) return undefined;
    running.current.add(name);
    try {
      return await handler(...args);
    } finally {
      running.current.delete(name);
    }
  }, []);
}
