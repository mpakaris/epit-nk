import { Section } from '@/components/superadmin/ui';
import { perPeriod, activityAdvice } from '@/lib/businessProfile/activity';

function Chart({ kind, dates, complete }) {
  const periods = perPeriod(dates);
  const most = Math.max(1, ...periods.map(p => p.count));
  return (
    <div className="sa-chart">
      <b>{dates.length} dated {kind}{complete ? '' : ' (not all of them)'}</b>
      {periods.length > 0 && (
        <div className="sa-bp-periods">
          {periods.map(p => (
            <div key={p.label}>
              <span className="sa-bp-count">{p.count || ''}</span>
              <span className="sa-bp-bar" style={{ height: `${(p.count / most) * 64}%` }} />
              <span className="sa-bp-period">{p.label}</span>
            </div>
          ))}
        </div>
      )}
      <p className="sa-muted">{activityAdvice(kind, dates)}</p>
    </div>
  );
}

/** Two sides: what the business posts, and what its clients post. The profile's own age is not public. */
export default function Activity({ activity }) {
  const { reviews, reviewsComplete, photos, photosComplete, replied, reviewPhotos } = activity;
  const dates = (own) => photos.filter(p => p.own === own).map(p => p.date);
  return (
    <>
      <Section title="The business: is it posting enough?">
        <Chart key="photos" kind="business photos" dates={dates(true)} complete={photosComplete} />
        {replied !== undefined && <p key="replies" className="sa-chart">Answered {replied} of {reviews.length} reviews looked at.</p>}
      </Section>
      <Section title="Clients: are they posting?">
        <Chart key="reviews" kind="reviews" dates={reviews} complete={reviewsComplete} />
        <Chart key="photos" kind="client photos" dates={dates(false)} complete={photosComplete} />
        {reviewPhotos !== undefined && <p key="attached" className="sa-chart">Photos attached to reviews: {reviewPhotos}.</p>}
      </Section>
    </>
  );
}
