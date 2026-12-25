import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';

export async function POST(request) {
  try {
    const serverClient = await createClient();
    const { data: { user: caller } } = await serverClient.auth.getUser();
    if (!caller) return NextResponse.json({ error: 'Bejelentkezés szükséges!' }, { status: 401 });

    const adminClient = createAdminClient();
    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, active_collective_id, display_name')
      .eq('id', caller.id)
      .single();

    if (!callerProfile || callerProfile.role !== 'superadmin')
      return NextResponse.json({ error: 'Nincs jogosultsága!' }, { status: 403 });

    const { displayName, email, password, collectiveId, entityId } = await request.json();

    if (!displayName || !email || !password)
      return NextResponse.json({ error: 'Név, email cím és jelszó megadása kötelező!' }, { status: 400 });

    const finalCollectiveId = collectiveId || entityId || null;

    const blocked = await checkCollectiveStatus(adminClient, finalCollectiveId);
    if (blocked) return blocked;

    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        display_name:       displayName,
        must_change_password: true,
      },
    });

    if (authError) return NextResponse.json({ error: authError.message }, { status: 400 });

    // The signup trigger creates a plain user; role and membership are set here.
    const newId = authData.user.id;
    let { error: writeError } = await adminClient.from('profiles').upsert({
      id:                   newId,
      email,
      display_name:         displayName,
      role:                 'user',
      active_collective_id: finalCollectiveId,
      must_change_password: true,
    });
    if (!writeError && finalCollectiveId) {
      ({ error: writeError } = await adminClient.from('collective_members').upsert(
        { collective_id: finalCollectiveId, user_id: newId, role: 'contributor', status: 'active' },
        { onConflict: 'collective_id,user_id' },
      ));
    }
    if (writeError) {
      logAudit({ entityId: finalCollectiveId || caller.id, userId: caller.id, userName: callerProfile.display_name, action: 'User setup failed after account creation', targetType: 'user', targetId: newId, targetName: displayName, details: { error: writeError.message } });
      return NextResponse.json({ error: 'A fiók létrejött, de a beállítása nem sikerült.' }, { status: 500 });
    }
    logAudit({
      entityId: finalCollectiveId || caller.id,
      userId:   caller.id,
      userName: callerProfile.display_name,
      action:   'Felhasználó létrehozva',
      targetType: 'user',
      targetId:   authData.user.id,
      targetName: displayName,
      details: { email, role: 'user' },
    });

    return NextResponse.json({
      success: true,
      user: {
        id:                   authData.user.id,
        email,
        display_name:         displayName,
        role:                 'user',
        active_collective_id: finalCollectiveId,
        must_change_password: true,
      },
    });
  } catch (err) {
    console.error('Error in create-user route:', err);
    return NextResponse.json({ error: err.message || 'Szerverhiba történt' }, { status: 500 });
  }
}
