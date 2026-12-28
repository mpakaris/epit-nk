import { requireSuperadmin } from '@/lib/superadminGuard';
import { logAudit } from '@/lib/audit';
import { isId, readCheck, removeCheck } from '@/lib/businessProfile/saved';

const notFound = () => Response.json({ error: 'This saved check does not exist.' }, { status: 404 });

export async function GET(request, { params }) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  if (!isId(id)) return notFound();
  try {
    const check = await readCheck(admin, id);
    return check ? Response.json(check) : notFound();
  } catch {
    return Response.json({ error: 'Could not load the saved check.' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const { response, admin, user, name: userName } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  if (!isId(id)) return notFound();

  const audit = (details) => logAudit({
    userId: user.id, userName, action: 'Business profile check deleted', targetType: 'business_profile', targetId: id, details,
  });
  try {
    if (!(await removeCheck(admin, id))) return notFound();
    await audit({});
    return Response.json({ ok: true });
  } catch {
    await audit({ failed: true });
    return Response.json({ error: 'Could not delete the check.' }, { status: 500 });
  }
}
