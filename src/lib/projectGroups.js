// Groups one workspace's pre-checks, surveys, quotes and projects into project cards.
// Documents with a job_id (migration 216) are grouped by it. Without one, the older links decide.
// Sample documents keep their own card.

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

function badgeFor({ prechecks, surveys, quotes, projects }) {
  if (prechecks.length && !surveys.length && !quotes.length && !projects.length)
    return prechecks[0].status === 'submitted' ? 'answered' : 'precheck';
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

const jobOf = (d) => (d.is_seed ? null : d.job_id || null);

export function buildProjectGroups({ surveys = [], quotes = [], projects = [], clients = [], preChecks = [], jobs = [] }) {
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
  // The older links only speak where a job does not
  const link = (a, b) => {
    const [ja, jb] = [jobOf(docByKey.get(a)), jobOf(docByKey.get(b))];
    if (!ja || !jb) union(a, b);
  };
  const nodes = [
    ...liveQuotes.map(doc => ({ key: `q:${doc.id}`, type: 'quotes', doc })),
    ...liveProjects.map(doc => ({ key: `p:${doc.id}`, type: 'projects', doc })),
  ];
  nodes.forEach(n => parent.set(n.key, n.key));
  const docByKey = new Map(nodes.map(n => [n.key, n.doc]));
  const byJob = new Map();
  nodes.forEach(({ key, doc }) => {
    const job = jobOf(doc);
    if (!job) return;
    if (byJob.has(job)) union(key, byJob.get(job));
    else byJob.set(job, key);
  });

  const seedOf = (d) => !!d.is_seed;
  const projectById = new Map(liveProjects.map(p => [p.id, p]));
  liveQuotes.forEach(q => {
    const project = projectById.get(q.project_id);
    if (project && seedOf(project) === seedOf(q)) link(`q:${q.id}`, `p:${project.id}`);
  });
  // Same survey AND same client. A shared survey alone is not enough.
  const bySurveyClient = new Map();
  nodes.forEach(({ key, doc }) => {
    if (!doc.survey_id || !doc.client_id) return;
    const k = `${doc.survey_id}|${doc.client_id}|${seedOf(doc)}`;
    if (bySurveyClient.has(k)) link(key, bySurveyClient.get(k));
    else bySurveyClient.set(k, key);
  });

  // Offers and projects created from the same pre-check
  const byPreCheck = new Map();
  nodes.forEach(({ key, doc }) => {
    if (!doc.pre_check_id) return;
    if (byPreCheck.has(doc.pre_check_id)) link(key, byPreCheck.get(doc.pre_check_id));
    else byPreCheck.set(doc.pre_check_id, key);
  });

  const groups = new Map();
  const groupFor = (k) => {
    if (!groups.has(k)) groups.set(k, { prechecks: [], surveys: [], quotes: [], projects: [] });
    return groups.get(k);
  };
  // All unlinked sample (seed) documents share one card
  const rootOf = (node) => (seedOf(node.doc) ? 'seed' : find(node.key));
  nodes.forEach(n => groupFor(rootOf(n))[n.type].push(n.doc));

  liveSurveys.forEach(survey => {
    const referencing = nodes.filter(n => n.doc.survey_id === survey.id);
    if (referencing.some(n => n.type === 'quotes' && isPhotoOnly(survey, n.doc))) return;
    const job = jobOf(survey);
    if (job) {
      groupFor(byJob.has(job) ? find(byJob.get(job)) : `j:${job}`).surveys.push(survey);
      return;
    }
    // Not referenced yet: it sits with whatever else came from its pre-check
    const sibling = !referencing.length && survey.pre_check_id && nodes.find(n => n.doc.pre_check_id === survey.pre_check_id);
    const roots = seedOf(survey) ? ['seed'] : [...new Set((sibling ? [sibling] : referencing).map(rootOf))];
    (roots.length ? roots : [`s:${survey.id}`]).forEach(k => groupFor(k).surveys.push(survey));
  });

  // The answer is the latest activity on a pre-check
  live(preChecks).forEach(pc => {
    const job = jobOf(pc);
    if (job) {
      groupFor(byJob.has(job) ? find(byJob.get(job)) : `j:${job}`).prechecks.push({ ...pc, updated_at: pc.submitted_at || pc.created_at });
      return;
    }
    const linked = [...groups.values()].filter(g => [...g.surveys, ...g.quotes, ...g.projects].some(d => d.pre_check_id === pc.id));
    const doc = { ...pc, updated_at: pc.submitted_at || pc.created_at };
    (linked.length ? linked : [groupFor(`c:${pc.id}`)]).forEach(g => g.prechecks.push(doc));
  });

  const jobById = new Map(jobs.map(j => [j.id, j]));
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
      ...group.prechecks,
    ];
    const all = [...group.projects, ...group.quotes, ...group.surveys, ...group.prechecks];
    const anchor = group.projects.length ? `p:${oldest(group.projects).id}`
      : group.quotes.length ? `q:${oldest(group.quotes).id}`
      : group.surveys.length ? `s:${group.surveys[0].id}`
      : `c:${group.prechecks[0].id}`;
    const jobId = all.map(jobOf).find(Boolean) || null;
    const job = jobById.get(jobId);
    // Sample documents share one card whatever their jobs: a client can still be put on each of those
    const clientJobIds = jobId ? [jobId] : [...new Set(all.filter(d => d.is_seed).map(d => d.job_id).filter(Boolean))];
    const clientJobs = clientJobIds.map(id => jobById.get(id)).filter(Boolean);
    const clientJob = clientJobs.find(j => j.client_id);
    // The project's own client; documents of older, unassigned projects still answer for it
    const client = clientJob?.client || clientById.get(clientJob?.client_id) || lead.map(d => clientById.get(d.client_id)).find(Boolean) || null;
    // Closed by the user, whatever the documents say
    const badge = job?.closed_at ? 'closed' : badgeFor(group);

    return {
      ...group,
      key: anchor,
      jobId,
      title: job?.title || lead[0].title || lead[0].name || '—',
      clientName: client?.name || group.prechecks[0]?.contact_name || '',
      client,
      clientLocked: clientJobs.some(j => j.client_locked_at),
      clientJobIds,
      location: lead.map(d => d.location).find(Boolean) || '',
      badge,
      closed: badge === 'closed',
      closedByUser: !!job?.closed_at,
      locked: all.some(d => d.is_read_only || d.locked_reason),
      updatedAt: Math.max(...all.map(time)),
    };
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}
