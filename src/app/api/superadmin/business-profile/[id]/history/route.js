import { requireSuperadmin } from '@/lib/superadminGuard';
import { isId, businessChecks, withBaseline } from '@/lib/businessProfile/saved';
import { timeline } from '@/lib/businessProfile/history';
import { allClients } from '@/lib/businessProfile/clients';
import { journey } from '@/lib/businessProfile/journey';

export async function GET(request, { params }) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: 'This saved check does not exist.' }, { status: 404 });
  try {
    const { cid, checks } = await businessChecks(admin, id);
    const client = cid ? (await allClients(admin)).get(cid) || null : null;
    const all = client ? await withBaseline(admin, cid, checks, client.since) : checks;
    return Response.json({ history: timeline(checks), client, journey: journey(all, client), hasProfile: Boolean(cid) });
  } catch {
    return Response.json({ error: 'Could not load the history.' }, { status: 500 });
  }
}
