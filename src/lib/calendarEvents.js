// Calendar data shared by the phone and desktop calendars.

// ─── Pure helpers (same logic as desktop page) ───────────────────────────────
export function toDay(d) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

export function diffDays(a, b) {
  return Math.round((toDay(b) - toDay(a)) / 86400000);
}

export function buildEvents(projects, quotes, clients, projectRooms, appointments = [], navPrefix = '') {
  const events = [];
  for (const p of projects) {
    if (p.start_date || p.end_date) {
      const client = p.client_id ? clients.find(c => c.id === p.client_id) : null;
      events.push({
        id: p.id, title: p.name, clientName: client?.name || null, type: 'project',
        start: p.start_date ? toDay(p.start_date) : null,
        end:   p.end_date   ? toDay(p.end_date)   : null,
        href: `${navPrefix}/projektek/${p.id}`,
      });
    }
    for (const r of (projectRooms || []).filter(r => r.project_id === p.id && (r.start_date || r.end_date))) {
      events.push({
        id: `room-${r.id}`, title: `${p.name} · ${r.name}`, clientName: null, type: 'project',
        start: r.start_date ? toDay(r.start_date) : null,
        end:   r.end_date   ? toDay(r.end_date)   : null,
        href: `${navPrefix}/projektek/${p.id}`,
      });
    }
  }
  for (const q of quotes) {
    if ((q.start_date || q.end_date) && q.status !== 'rejected') {
      const client = q.client_id ? clients.find(c => c.id === q.client_id) : null;
      events.push({
        id: q.id, title: q.title, clientName: client?.name || null, type: 'quote', status: q.status,
        start: q.start_date ? toDay(q.start_date) : null,
        end:   q.end_date   ? toDay(q.end_date)   : null,
        href: `${navPrefix}/ajanlatok/${q.id}`,
      });
    }
  }
  for (const a of appointments) {
    if (!a.date) continue;
    const client = a.client_id ? clients.find(c => c.id === a.client_id) : null;
    const day  = toDay(a.date);
    const href = a.linked_survey_id  ? `${navPrefix}/felmeres/${a.linked_survey_id}`
               : a.linked_quote_id   ? `${navPrefix}/ajanlatok/${a.linked_quote_id}`
               : a.linked_project_id ? `${navPrefix}/projektek/${a.linked_project_id}`
               : null;
    events.push({ id: `appt-${a.id}`, title: a.title, clientName: client?.name || null, type: 'appointment', start: day, end: day, href, time: a.time, apptId: a.id });
  }
  return events;
}

export function assignLanes(weekEvents) {
  const lanes = [];
  for (const ev of weekEvents) {
    let placed = false;
    for (const lane of lanes) {
      const last = lane[lane.length - 1];
      if (ev.colStart > last.colEnd) { lane.push(ev); placed = true; break; }
    }
    if (!placed) lanes.push([ev]);
  }
  return lanes;
}

export function buildMonthData(y, m, events) {
  const firstDay = new Date(y, m, 1);
  const lastDay  = new Date(y, m + 1, 0);
  let startDow = firstDay.getDay();
  startDow = startDow === 0 ? 6 : startDow - 1;

  const days = [];
  for (let i = 0; i < startDow; i++) {
    const d = new Date(firstDay); d.setDate(d.getDate() - (startDow - i));
    days.push({ date: toDay(d), inMonth: false });
  }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push({ date: toDay(new Date(y, m, d)), inMonth: true });
  }
  while (days.length % 7 !== 0) {
    const d = new Date(days[days.length - 1].date); d.setDate(d.getDate() + 1);
    days.push({ date: toDay(d), inMonth: false });
  }

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  const weekSlices = weeks.map(week => {
    const wStart = week[0].date, wEnd = week[6].date;
    const sliced = [];
    for (const ev of events) {
      const eS = ev.start || ev.end, eE = ev.end || ev.start;
      if (!eS || !eE || eS > wEnd || eE < wStart) continue;
      sliced.push({
        ev,
        colStart: Math.max(0, diffDays(wStart, eS)),
        colEnd:   Math.min(6, diffDays(wStart, eE)),
        startsHere: eS >= wStart,
        endsHere:   eE <= wEnd,
      });
    }
    sliced.sort((a, b) => a.colStart - b.colStart || (b.colEnd - b.colStart) - (a.colEnd - a.colStart));
    return assignLanes(sliced);
  });

  // event count for pod strip badge
  const monthStart = new Date(y, m, 1);
  const monthEnd   = new Date(y, m + 1, 0);
  monthEnd.setHours(23, 59, 59, 999);
  const count = events.filter(ev => {
    const eS = ev.start || ev.end, eE = ev.end || ev.start;
    if (!eS) return false;
    return eS <= monthEnd && eE >= monthStart;
  }).length;

  return { weeks, weekSlices, count };
}

// Row heights of the month grids.
export const EVENT_H = 22;
export const DAY_NUM_H = 32;
