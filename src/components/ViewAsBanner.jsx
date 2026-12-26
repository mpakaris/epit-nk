'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { readView, exitView } from '@/lib/viewAsClient';

// Mounted in the root layout, outside AppProvider: it must show on every page,
// also when loading the user's data fails. English only (superadmin tool).
// The cookie as a stable string, so React can compare it between renders
const snapshot = () => JSON.stringify(readView());
const never = () => () => {};

export default function ViewAsBanner() {
  // Read once per page load: the server renders nothing, the browser reads the cookie
  const view = JSON.parse(useSyncExternalStore(never, snapshot, () => 'null'));
  const exp = view?.exp;

  useEffect(() => {
    // Another tab started or ended a view: this one holds the wrong account's screens.
    const check = () => {
      if (document.visibilityState === 'visible' && readView()?.exp !== exp) window.location.reload();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const timer = exp === undefined ? null : setTimeout(exitView, Math.max(0, exp - Date.now()));
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      clearTimeout(timer);
    };
  }, [exp]);

  if (!view) return null;
  return (
    <div className="view-as" role="status">
      <span className="view-as-name">Viewing {view.name} · view only</span>
      <button type="button" className="view-as-exit" onClick={exitView}>Exit</button>
    </div>
  );
}
