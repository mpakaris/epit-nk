import { Section, Row } from '@/components/superadmin/ui';

export default function Rankings({ rankings }) {
  if (!rankings.length) return null;
  return (
    <Section title="When someone nearby searches Google Maps for">
      {rankings.map(r => (
        <Row key={r.service} title={r.service} right={r.position ? `#${r.position} of ${r.searched}` : 'Not in top 20'}
          sub={r.leaders.length ? `Top: ${r.leaders.join(', ')}` : 'No results'} />
      ))}
    </Section>
  );
}
