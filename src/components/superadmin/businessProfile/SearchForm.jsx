'use client';

import { useState } from 'react';

const FIELDS = [
  ['ref', 'Google Maps link or business ID (then name and location are not needed)', 'https://maps.app.goo.gl/… or ChIJ…', 2000],
  ['name', 'Contractor or business name', 'e.g. Kovács Péter', 120],
  ['location', 'Location', 'Town or region', 120],
  ['services', 'Services (comma separated, in the client’s language)', 'e.g. plumber, drywall', 500],
];

const TOGGLES = [
  ['withRanking', 'Map ranking: your services, or else the profile’s categories (up to 3 searches)'],
  ['full', 'Full check: photo count, owner replies, posts (3 searches)'],
  ['activity', 'Activity over time: includes the full check, plus 1 search per new photo (up to 12)'],
];

export default function SearchForm({ busy, onSearch }) {
  const [values, setValues] = useState({ ref: '', name: '', location: '', services: '', withRanking: true, full: false, activity: false });
  const set = (key, value) => setValues(v => ({ ...v, [key]: value }));

  return (
    <form className="sa-card sa-form sa-bp-form" onSubmit={(e) => { e.preventDefault(); onSearch(values); }}>
      {FIELDS.map(([key, label, hint, max]) => (
        <label key={key}>
          {label}
          <input className="sa-input" value={values[key]} maxLength={max} placeholder={hint} required={(key === 'name' || key === 'location') && !values.ref.trim()}
            autoComplete="off" enterKeyHint="search" onChange={(e) => set(key, e.target.value)} />
        </label>
      ))}
      {TOGGLES.map(([key, label]) => (
        <label key={key} className="sa-bp-check">
          <input type="checkbox" checked={values[key]} onChange={(e) => set(key, e.target.checked)} />
          {label}
        </label>
      ))}
      <button type="submit" className="sa-btn sa-btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Check profile'}</button>
    </form>
  );
}
