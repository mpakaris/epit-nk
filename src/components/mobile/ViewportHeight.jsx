'use client';
import { useEffect } from 'react';

// Sets --100vh = window.innerHeight on :root so all mobile screens get a
// consistent viewport height in both browser and PWA/standalone mode.
// window.innerHeight is the actual usable height in every context; pure CSS
// dvh/svh can differ between browser and PWA on some iOS versions.
export default function ViewportHeight() {
  useEffect(() => {
    const set = () => {
      document.documentElement.style.setProperty('--100vh', `${window.innerHeight}px`);
    };
    set();
    window.addEventListener('resize', set);
    return () => window.removeEventListener('resize', set);
  }, []);
  return null;
}
