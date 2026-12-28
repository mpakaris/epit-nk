// The request body, trimmed and limited.

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function readInput(body) {
  const name = text(body?.name, 120);
  const location = text(body?.location, 120);
  const services = text(body?.services, 500).split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
  const placeId = text(body?.placeId, 200) || null;
  const ref = text(body?.ref, 2000) || null;
  if (!ref && (!name || !location)) return { error: 'Enter the name and the location, or a Google Maps link or ID.' };
  return { input: { ref, name, location, services, placeId, withRanking: body?.withRanking === true, full: body?.full === true, activity: body?.activity === true } };
}
