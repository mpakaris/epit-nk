export default function ScoreCard({ listing, score }) {
  return (
    <div className="sa-card sa-bp-summary">
      <div>
        <b>{listing.name}</b>
        {score && (
          <>
            <p className="sa-bp-score">{score.value}<span> / 10</span></p>
            <p className="sa-muted">Based on {score.checked} of 10 points. The rest needs a look by hand.
              {score.capped && ' Capped because the profile is unclaimed.'}</p>
          </>
        )}
      </div>
      {listing.mapsUrl && <a className="sa-btn" href={listing.mapsUrl} target="_blank" rel="noreferrer">Open in Google Maps</a>}
    </div>
  );
}
