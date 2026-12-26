import { apiFetch } from '@/lib/apiFetch';

export function makeWorkspaceActions({ setCurrentUser, setContextSwitching, refreshSupabaseData }) {
  const setActiveContext = async (collectiveId) => {
    let previous = null;
    // Optimistic: flip the workspace colour immediately (before the API round-trip).
    setCurrentUser(prev => {
      previous = prev?.active_collective_id ?? null;
      return prev ? { ...prev, active_collective_id: collectiveId } : prev;
    });
    // Signal a context switch so the main view can show a spinner WITHOUT
    // triggering LoadingGate's full-screen overlay (which watches dataReady).
    setContextSwitching(true);

    try {
      const res = await apiFetch('/api/auth/context', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collective_id: collectiveId }),
      });
      // The server stayed where it was: so must the screen, or new documents land elsewhere.
      if (!res.ok) throw new Error('context switch failed');
      await refreshSupabaseData();
    } catch {
      setCurrentUser(prev => prev ? { ...prev, active_collective_id: previous } : prev);
    } finally {
      setContextSwitching(false);
    }
  };

  return { setActiveContext };
}
