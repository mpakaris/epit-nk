'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';

/** Rooms, items, photos and sketches of the survey shown in the side panel, loaded on selection. */
export function useSurveySideData(selectedId) {
  const [sideEntries, setSideEntries] = useState([]);
  const [sideItems, setSideItems]     = useState([]);
  const [loadedForId, setLoadedForId] = useState(null);
  const [sideDrawings, setSideDrawings]   = useState([]);
  const [sidePhotos, setSidePhotos]       = useState([]);

  const isLoadingEntries = !!selectedId && selectedId !== loadedForId;

  // Lazy-load entries + items for the side panel
  useEffect(() => {
    if (!selectedId) return;
    setSideEntries([]);
    setSideItems([]);
    setSidePhotos([]);
    setSideDrawings([]);
    setLoadedForId(null);
    let cancelled = false;
    Promise.all([
      apiFetch(`/api/surveys/${selectedId}`),
      apiFetch(`/api/surveys/${selectedId}/items`),
    ])
      .then(async ([surveyRes, itemsRes]) => {
        const d = await surveyRes.json();
        const itemsData = itemsRes.ok ? await itemsRes.json() : { items: [] };
        if (!cancelled) {
          setSideEntries(d.entries || []);
          setSideItems(itemsData.items || []);
          setSidePhotos(d.photos || []);
          setSideDrawings((d.drawings || []).filter(dr => !dr.entry_id));
          setLoadedForId(selectedId);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSideEntries([]);
          setSideItems([]);
          setLoadedForId(selectedId);
        }
      });
    return () => { cancelled = true; };
  }, [selectedId]);

  return { sideEntries, sideItems, sidePhotos, sideDrawings, setSidePhotos, setSideDrawings, isLoadingEntries };
}
