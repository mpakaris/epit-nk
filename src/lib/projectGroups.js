// Groups one workspace's surveys, quotes and projects into "projects" using the links that exist today.
// Temporary grouping source: epic E6 Phase B replaces buildProjectGroups with a job_id lookup.

const QUOTE_RANK = { accepted: 0, sent: 1, draft: 2, rejected: 3 };

export const isProjectClosed = (p) => p.status === 'closed' || p.status === 'expired' || !!p.closed_at;

const time = (d) => Math.max(Date.parse(d.updated_at) || 0, Date.parse(d.created_at) || 0);
const newestFirst = (a, b) => time(b) - time(a);
const oldest = (list) => [...list].sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0))[0];

// A survey created only to hold a quote's photos: same title, newer than the quote, no client.
const isPhotoOnly = (survey, quote) =>
  !survey.client_id
  && (survey.title || '').trim() === (quote.title || '').trim()
  && Date.parse(survey.created_at) > Date.parse(quote.created_at);

function badgeFor({ surveys, quotes, projects }) {
  if (projects.length) {
    if (projects.every(isProjectClosed)) return 'closed';
    return projects.some(p => !isProjectClosed(p) && p.status !== 'paused') ? 'active' : 'paused';
  }
  if (quotes.some(q => q.status === 'accepted')) return 'accepted';
  if (quotes.some(q => q.status === 'sent')) return 'sent';
  if (quotes.some(q => (q.status || 'draft') === 'draft')) return 'draft';
  if (quotes.length) return 'rejected';
  return surveys.length ? 'survey' : 'closed';
}

export function buildProjectGroups({ surveys = [], quotes = [], projects = [], clients = [] }) {
  const live = (list) => list.filter(d => !d.deleted_at);
  const liveSurveys = live(surveys);
  const liveQuotes = live(quotes);
  const liveProjects = live(projects);

  // Union-find over quotes and projects
  const parent = new Map();
  const find = (k) => {
    while (parent.get(k) !== k) k = parent.get(k);
    return k;
  };
  const union = (a, b) => parent.set(find(a), find(b));
  const nodes = [
    ...liveQuotes.map(doc => ({ key: `q:${doc.id}`, type: 'quotes', doc })),
    ...liveProjects.map(doc => ({ key: `p:${doc.id}`, type: 'projects', doc })),
  ];
  nodes.forEach(n => parent.set(n.key, n.key));

  const seedOf = (d) => !!d.is_seed;
  const projectById = new Map(liveProjects.map(p => [p.id, p]));
  liveQuotes.forEach(q => {
    const project = projectById.get(q.project_id);
    if (project && seedOf(project) === seedOf(q)) union(`q:${q.id}`, `p:${project.id}`);
  });
  // Same survey AND same client. A shared survey alone is not enough.
  const bySurveyClient = new Map();
  nodes.forEach(({ key, doc }) => {
    if (!doc.survey_id || !doc.client_id) return;
    const k = `${doc.survey_id}|${doc.client_id}|${seedOf(doc)}`;
    if (bySurveyClient.has(k)) union(key, bySurveyClient.get(k));
    else bySurveyClient.set(k, key);
  });

  const groups = new Map();
  const groupFor = (k) => {
    if (!groups.has(k)) groups.set(k, { surveys: [], quotes: [], projects: [] });
    return groups.get(k);
  };
  // All unlinked sample (seed) documents share one card
  const rootOf = (node) => (seedOf(node.doc) ? 'seed' : find(node.key));
  nodes.forEach(n => groupFor(rootOf(n))[n.type].push(n.doc));

  liveSurveys.forEach(survey => {
    const referencing = nodes.filter(n => n.doc.survey_id === survey.id);
    if (referencing.some(n => n.type === 'quotes' && isPhotoOnly(survey, n.doc))) return;
    const roots = seedOf(survey) ? ['seed'] : [...new Set(referencing.map(rootOf))];
    (roots.length ? roots : [`s:${survey.id}`]).forEach(k => groupFor(k).surveys.push(survey));
  });

  const clientById = new Map(clients.map(c => [c.id, c]));

  return [...groups.values()].map(group => {
    group.surveys.sort(newestFirst);
    group.quotes.sort((a, b) => (QUOTE_RANK[a.status] ?? 2) - (QUOTE_RANK[b.status] ?? 2) || newestFirst(a, b));
    group.projects.sort((a, b) => isProjectClosed(a) - isProjectClosed(b) || newestFirst(a, b));

    const openProjects = group.projects.filter(p => !isProjectClosed(p));
    const lead = [
      ...openProjects,
      ...group.quotes.filter(q => q.status === 'accepted'),
      ...[...group.quotes].sort(newestFirst),
      ...group.projects,
      ...group.surveys,
    ];
    const all = [...group.projects, ...group.quotes, ...group.surveys];
    const client = lead.map(d => clientById.get(d.client_id)).find(Boolean);
    const anchor = group.projects.length ? `p:${oldest(group.projects).id}`
      : group.quotes.length ? `q:${oldest(group.quotes).id}`
      : `s:${group.surveys[0].id}`;
    const badge = badgeFor(group);

    return {
      ...group,
      key: anchor,
      title: lead[0].title || lead[0].name || '—',
      clientName: client?.name || '',
      location: lead.map(d => d.location).find(Boolean) || '',
      badge,
      closed: badge === 'closed',
      locked: all.some(d => d.is_read_only || d.locked_reason),
      updatedAt: Math.max(...all.map(time)),
    };
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}
