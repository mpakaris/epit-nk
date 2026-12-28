// Turns dates into a picture over time and plain advice. The thresholds are our own guidance, not Google's.

const DAY = 864e5;
const QUIET_DAYS = 90;

/** Counts per period from the first date until now: quarters for short histories, years for long ones. */
export function perPeriod(dates, now = Date.now()) {
  if (!dates.length) return [];
  const first = new Date([...dates].sort()[0]);
  const today = new Date(now);
  const byYear = today.getUTCFullYear() - first.getUTCFullYear() > 2;
  const index = (d) => (byYear ? d.getUTCFullYear() : d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3));
  const label = (i) => (byYear ? String(i) : `Q${(i % 4) + 1} ${String(Math.floor(i / 4)).slice(2)}`);
  const periods = [];
  for (let i = index(first); i <= index(today); i += 1) periods.push({ label: label(i), count: dates.filter(d => index(new Date(d)) === i).length });
  return periods;
}

const PUSH = { reviews: 'Ask every client for a review', 'business photos': 'Post photos of each finished job', 'client photos': 'Ask clients for a photo with their review' };

export function activityAdvice(kind, dates, now = Date.now()) {
  if (!dates.length) return `No dated ${kind} seen. ${PUSH[kind]}.`;
  const sorted = [...dates].sort();
  const quiet = Math.floor((now - Date.parse(sorted.at(-1))) / DAY);
  const lastYear = sorted.filter(d => now - Date.parse(d) <= 365 * DAY).length;
  if (quiet > QUIET_DAYS) return `Nothing new for ${Math.round(quiet / 30)} months. ${PUSH[kind]}: aim for at least one a month.`;
  if (lastYear < 12) return `${lastYear} in the last 12 months. ${PUSH[kind]}: aim for at least one a month.`;
  return `${lastYear} in the last 12 months. Keep this pace.`;
}
