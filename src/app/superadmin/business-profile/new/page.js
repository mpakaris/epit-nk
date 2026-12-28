'use client';

import { Page, date } from '@/components/superadmin/ui';
import SearchForm from '@/components/superadmin/businessProfile/SearchForm';
import Candidates from '@/components/superadmin/businessProfile/Candidates';
import ScoreCard from '@/components/superadmin/businessProfile/ScoreCard';
import CheckList from '@/components/superadmin/businessProfile/CheckList';
import Rankings from '@/components/superadmin/businessProfile/Rankings';
import Competition from '@/components/superadmin/businessProfile/Competition';
import Activity from '@/components/superadmin/businessProfile/Activity';
import History from '@/components/superadmin/businessProfile/History';
import useProfileCheck from '@/components/superadmin/businessProfile/useProfileCheck';

export default function BusinessProfile() {
  const { result, location, savedAt, error, busy, search, pick, open, clear } = useProfileCheck();
  return (
    <Page title="New check" sub="Public Google Maps data. Read only.">
      <SearchForm busy={busy} onSearch={search} />
      {error && <p className="sa-alert" role="alert">{error}</p>}
      <div aria-live="polite" className="sa-page sa-bp-result">
        {savedAt && <p className="sa-alert sa-alert-info">Saved result from {date(savedAt)}. Press Check profile for fresh data.</p>}
        {result && !result.found && (
          <>
            <Candidates candidates={result.candidates} byRef={result.byRef} onPick={pick} />
            <Competition market={result.market} location={location} />
            {result.savedId && <History key={result.savedId} id={result.savedId} onOpen={open} onDeleted={clear} />}
          </>
        )}
        {result?.found && (
          <>
            {result.searchedAs && <p className="sa-alert sa-alert-info">Found by searching “{result.searchedAs}”.</p>}
            <ScoreCard listing={result.listing} score={result.score} />
            <Rankings rankings={result.rankings} />
            {result.activity && <Activity activity={result.activity} />}
            <CheckList key={result.listing.placeId} checks={result.checks} />
            {result.savedId && <History key={result.savedId} id={result.savedId} onOpen={open} onDeleted={clear} />}
          </>
        )}
        {result && <p className="sa-muted">SerpApi searches used: {result.searches}{result.savedId === null && '. This result could not be saved.'}</p>}
      </div>
    </Page>
  );
}
