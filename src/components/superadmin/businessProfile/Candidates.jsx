'use client';

import { Section, Row } from '@/components/superadmin/ui';

/** No sure match: let a person pick among similar names, or say there is no profile. */
export default function Candidates({ candidates, byRef, onPick }) {
  if (byRef) return <p className="sa-alert sa-alert-info">Google Maps returned no business for this link or ID.</p>;
  if (!candidates.length) {
    return <p className="sa-alert sa-alert-info">No Google profile found under this name. If they trade under a company name, search for that.</p>;
  }
  return (
    <Section title="Similar names found. Is it one of these?">
      {candidates.map((c, i) => (
        <Row key={c.placeId || i} title={c.name} sub={[c.categories[0], c.address].filter(Boolean).join(' · ')}
          right={c.placeId ? 'Check ›' : undefined} onClick={c.placeId ? () => onPick(c.placeId) : undefined} />
      ))}
    </Section>
  );
}
