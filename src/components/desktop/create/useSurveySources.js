'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

/** Surveys that can be copied or turned into an offer, grouped by workspace. */
export function useSurveySources(collectives, personalName, includeInactive = false) {
  const { surveys = [], isDemoMode } = useApp();
  const [groups, setGroups] = useState(null);
  const ids = collectives.map(c => c.id).join(',');

  useEffect(() => {
    if (isDemoMode) return undefined;
    let cancelled = false;
    const load = async (collectiveId) => {
      const query = new URLSearchParams();
      if (collectiveId) query.set('collective_id', collectiveId);
      if (includeInactive) query.set('include_inactive', 'true');
      const res = await apiFetch(`/api/surveys/for-offer-template?${query}`);
      return res.ok ? (await res.json()).surveys || [] : [];
    };
    Promise.all([load(null), ...collectives.map(c => load(c.id))])
      .then(([personal, ...shared]) => {
        if (cancelled) return;
        setGroups([
          { id: 'personal', name: personalName, surveys: personal.filter(s => !s.collective_id) },
          ...collectives.map((c, i) => ({ id: c.id, name: c.name, surveys: shared[i].filter(s => s.collective_id === c.id) })),
        ].filter(g => g.surveys.length));
      })
      .catch(() => { if (!cancelled) setGroups([]); });
    return () => { cancelled = true; };
  }, [ids, isDemoMode, includeInactive]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isDemoMode) return surveys.length ? [{ id: 'personal', name: personalName, surveys }] : [];
  return groups;
}

export function SurveyOptions({ groups }) {
  return (groups || []).map(g => (
    <optgroup key={g.id} label={g.name}>
      {g.surveys.map(s => <option key={s.id} value={s.id}>{[s.title, s.location].filter(Boolean).join(' · ')}</option>)}
    </optgroup>
  ));
}
