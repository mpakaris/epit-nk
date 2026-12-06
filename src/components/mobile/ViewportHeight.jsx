'use client';
import { useEffect } from 'react';

// Sets --100vh = window.innerHeight on :root so all mobile screens get a
// consistent, stable viewport height in both browser and PWA/standalone mode.
//
// window.innerHeight is used as the value (not visualViewport.height) because
// we want the LAYOUT height, not the visual viewport which shrinks on keyboard.
//
// We listen to BOTH window.resize and window.visualViewport.resize because
// iOS Safari fires visualViewport.resize (not window.resize) when the address
// bar shows/hides.
export default function ViewportHeight() {
  useEffect(() => {
    const set = () => {
      document.documentElement.style.setProperty('--100vh', `${window.innerHeight}px`);
    };
    set();
    window.addEventListener('resize', set);
    window.visualViewport?.addEventListener('resize', set);
    return () => {
      window.removeEventListener('resize', set);
      window.visualViewport?.removeEventListener('resize', set);
    };
  }, []);
  return null;
}
