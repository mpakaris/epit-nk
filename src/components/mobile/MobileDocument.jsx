'use client';
import { useEffect } from 'react';

// Marks <html> while the mobile shell is mounted. The styles under html.m-doc (globals.css)
// make the page the scroller and paint the canvas behind it, also on wide tablets that are
// detected as mobile.
export default function MobileDocument() {
  useEffect(() => {
    document.documentElement.classList.add('m-doc');
    return () => document.documentElement.classList.remove('m-doc');
  }, []);
  return null;
}
