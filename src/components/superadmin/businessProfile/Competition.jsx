import { Section, Row } from '@/components/superadmin/ui';

/** For a contractor with no profile: who is already there, and what it takes to stand out. */
export default function Competition({ market, location }) {
  return market.map(m => (
    <Section key={m.service} title={`${m.service}, ${location}`}>
      <Row title={`${m.count >= 20 ? '20 or more' : m.count} listed on Google Maps`} right={`${m.level} competition`}
        sub={m.count ? `To stand out: a complete profile, photos of your work, and aim for ${m.reviewGoal}+ reviews.` : 'Nobody is listed yet. A complete profile would be the first.'} />
      {m.top.map(t => (
        <Row key={t.name} title={t.name} sub={`${t.rating ? `${t.rating} of 5 · ` : ''}${t.reviews} reviews`} />
      ))}
    </Section>
  ));
}
