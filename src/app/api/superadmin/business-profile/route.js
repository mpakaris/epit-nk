import { requireSuperadmin } from '@/lib/superadminGuard';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';
import { runCheck } from '@/lib/businessProfile/runCheck';
import { readInput } from '@/lib/businessProfile/input';
import { serpLookup, LookupError } from '@/lib/businessProfile/serpapi';
import { saveCheck, listChecks, knownPhotoDates } from '@/lib/businessProfile/saved';
import { allClients } from '@/lib/businessProfile/clients';
import { groupChecks } from '@/lib/businessProfile/groups';

export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  try {
    return Response.json({ businesses: groupChecks(await listChecks(admin), await allClients(admin)) });
  } catch {
    return Response.json({ error: 'Could not load the saved checks.' }, { status: 500 });
  }
}

export async function POST(request) {
  const { response, admin, user, name: userName } = await requireSuperadmin();
  if (response) return response;

  const { input, error } = readInput(await request.json().catch(() => null));
  if (error) return Response.json({ error }, { status: 400 });

  const { allowed } = await globalRateLimit(`business-profile:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Too many checks. Try again in an hour.' }, { status: 429 });

  const audit = (details) => logAudit({
    userId: user.id, userName, action: 'Business profile checked',
    targetType: 'business_profile', targetName: input.ref ? input.ref.slice(0, 120) : `${input.name}, ${input.location}`, details,
  });

  try {
    const result = await runCheck(input, serpLookup, cid => knownPhotoDates(admin, cid));
    await audit({ found: result.found, searches: result.searches });
    const savedId = await saveCheck(admin, user.id, input, result);
    return Response.json({ ...result, savedId });
  } catch (err) {
    const known = err instanceof LookupError;
    await audit({ failed: true, error: known ? err.message : 'Unexpected error' });
    return Response.json({ error: known ? err.message : 'The check failed.' }, { status: known ? err.status : 500 });
  }
}
