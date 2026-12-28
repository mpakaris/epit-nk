import { Section, Row, Stats, date } from '@/components/superadmin/ui';

const PHASES = [['before', 'Before us'], ['with', 'With us'], ['after', 'After us']];

const lines = (list) => (list.length ? list.map(c => <span key={c} className="sa-bp-advice">{c}</span>) : 'No visible change');

export default function Journey({ journey }) {
  const { before, improved, since } = journey;
  return (
    <>
      <Stats items={PHASES.map(([key, label]) => {
        const at = journey[key];
        return [at?.score != null ? `${at.score} / 10` : '–', at ? `${label}, ${date(at.createdAt)}` : `${label}: no check`];
      })} />
      <Section title="What changed">
        {!before && <p key="none" className="sa-muted sa-empty">No check from before the start date, so there is nothing to compare with.</p>}
        {improved && <Row key="with" title="Since they joined" sub={lines(improved)} />}
        {since && <Row key="after" title="Since they left" sub={lines(since)} />}
      </Section>
    </>
  );
}
