import { requireSuperadmin } from '@/lib/superadminGuard';
import { logAudit } from '@/lib/audit';
import { isId, readCheck } from '@/lib/businessProfile/saved';
import { readDates, saveClient } from '@/lib/businessProfile/clients';

/** Since when (and until when) the business of this saved check is a client. */
export async function PUT(request, { params }) {
  const { response, admin, user, name: userName } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  const { dates, error } = readDates(await request.json().catch(() => null));
  if (error) return Response.json({ error }, { status: 400 });

  const audit = (details) => logAudit({
    userId: user.id, userName, action: 'Business profile client dates set', targetType: 'business_profile', targetId: id, details,
  });
  try {
    // The business comes from the saved row, never from the request
    const cid = isId(id) ? (await readCheck(admin, id))?.result?.listing?.cid : null;
    if (!cid) return Response.json({ error: 'No saved profile to attach dates to.' }, { status: 404 });
    await saveClient(admin, user.id, cid, dates);
    await audit({ since: dates?.since ?? null, until: dates?.until ?? null });
    return Response.json({ ok: true });
  } catch {
    await audit({ failed: true });
    return Response.json({ error: 'Could not save the dates.' }, { status: 500 });
  }
}
