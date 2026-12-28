'use client';

import { useState, useEffect } from 'react';
import { apiFetch } from '@/lib/apiFetch';

/** What the client wrote in the portal about a quote, and marking it as dealt with. */
export function useClientComments(quoteId) {
  const [comments, setComments]   = useState(null); // null = loading
  const [resolving, setResolving] = useState(null);

  useEffect(() => {
    if (!quoteId) return;
    apiFetch(`/api/quotes/${quoteId}/client-comments`)
      .then(r => r.json())
      .then(d => setComments(d.comments || []))
      .catch(() => setComments([]));
  }, [quoteId]);

  const toggleResolve = async (commentId) => {
    setResolving(commentId);
    try {
      const res  = await apiFetch(`/api/quotes/${quoteId}/client-comments/${commentId}`, { method: 'PATCH' });
      const data = await res.json();
      if (res.ok) setComments(prev => prev.map(c => c.id === commentId ? data.comment : c));
    } finally {
      setResolving(null);
    }
  };

  return { comments, resolving, toggleResolve };
}
