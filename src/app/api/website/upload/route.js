import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToR2, deleteFromR2, r2PublicUrl, toWebp } from '@/lib/r2';
import { checkGate } from '@/lib/checkGate';
import { logAudit } from '@/lib/audit';

const MAX_SIZE_ABOUT        = 5  * 1024 * 1024;  // 5 MB
const MAX_SIZE_GALLERY_IMG  = 15 * 1024 * 1024;  // 15 MB
const MAX_SIZE_GALLERY_VID  = 25 * 1024 * 1024;  // 25 MB
const MAX_GALLERY_IMAGES    = 25;
const MAX_GALLERY_VIDEOS    = 10;

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/tiff'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo'];

function galleryKey(userId, filename, isVideo) {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (isVideo) {
    const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : 'mp4';
    return `user-uploads/${userId}/gallery/${unique}.${ext}`;
  }
  return `user-uploads/${userId}/gallery/${unique}.webp`;
}

function aboutKey(userId) {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `user-uploads/${userId}/about/${unique}.webp`;
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();

  const { data: website } = await admin
    .from('user_websites')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!website) return Response.json({ error: 'Weboldal nem található' }, { status: 404 });

  // Website images and videos are a Premium extra; deleting stays open
  const { data: tierProfile } = await admin.from('profiles')
    .select('role, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single();
  const gate = checkGate(tierProfile, 'website_premium');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  let formData;
  try { formData = await request.formData(); }
  catch { return Response.json({ error: 'Érvénytelen feltöltési kérés' }, { status: 400 }); }

  const type = formData.get('type'); // 'about' | 'gallery'
  if (!['about', 'gallery'].includes(type)) {
    return Response.json({ error: 'Érvénytelen típus' }, { status: 400 });
  }

  const files = formData.getAll('files');
  if (!files?.length) return Response.json({ error: 'Nincs feltöltendő fájl' }, { status: 400 });

  const limit = type === 'about' ? 1 : 10;
  if (files.length > limit) {
    return Response.json({ error: `Egyszerre maximum ${limit} fájl tölthető fel` }, { status: 400 });
  }

  if (type === 'gallery') {
    const { data: section } = await admin
      .from('website_sections')
      .select('content')
      .eq('website_id', website.id)
      .eq('section_type', 'gallery')
      .maybeSingle();
    const existingItems  = section?.content?.items || [];
    const existingImages = existingItems.filter(i => i.type !== 'video').length;
    const existingVideos = existingItems.filter(i => i.type === 'video').length;

    const incomingImages = files.filter(f => f instanceof File && ALLOWED_IMAGE_TYPES.some(t => f.type?.toLowerCase().includes(t.split('/')[1]))).length;
    const incomingVideos = files.filter(f => f instanceof File && ALLOWED_VIDEO_TYPES.some(t => f.type?.toLowerCase() === t)).length;

    if (existingImages + incomingImages > MAX_GALLERY_IMAGES) {
      return Response.json({ error: `A galéria legfeljebb ${MAX_GALLERY_IMAGES} képet tartalmazhat` }, { status: 400 });
    }
    if (existingVideos + incomingVideos > MAX_GALLERY_VIDEOS) {
      return Response.json({ error: `A galéria legfeljebb ${MAX_GALLERY_VIDEOS} videót tartalmazhat` }, { status: 400 });
    }
  }

  const results = [];

  // A refused file stops the batch; the ones already stored would otherwise stay with nothing pointing at them
  const refuse = async (body, init) => {
    await Promise.all(results.map(r => deleteFromR2(r.r2_key).catch(err => console.error('[website/upload] cleanup failed:', err.message))));
    return Response.json(body, init);
  };

  for (const file of files) {
    if (!(file instanceof File)) continue;

    const mimeType = file.type?.toLowerCase() || '';
    const isVideo  = ALLOWED_VIDEO_TYPES.some(t => mimeType === t);
    const isImage  = ALLOWED_IMAGE_TYPES.some(t => mimeType.includes(t.split('/')[1]));

    if (!isVideo && !isImage) {
      return refuse({ error: `"${file.name}" nem támogatott formátum` }, { status: 400 });
    }

    if (type === 'about' && !isImage) {
      return refuse({ error: 'Profilképnek csak kép tölthetó fel' }, { status: 400 });
    }

    const maxBytes = isVideo ? MAX_SIZE_GALLERY_VID : (type === 'about' ? MAX_SIZE_ABOUT : MAX_SIZE_GALLERY_IMG);
    const maxLabel = isVideo ? '25 MB' : (type === 'about' ? '5 MB' : '15 MB');
    if (file.size > maxBytes) {
      return refuse({ error: `"${file.name}" túl nagy (max ${maxLabel})` }, { status: 400 });
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    if (isVideo) {
      const key = galleryKey(user.id, file.name, true);
      await uploadToR2(key, inputBuffer, mimeType);
      results.push({ r2_key: key, url: r2PublicUrl(key), caption: '', type: 'video' });
    } else {
      const maxDimension = type === 'about' ? 1200 : 2400;
      // A file that only claims to be a picture, or a format the server cannot read
      const webp = await toWebp(inputBuffer, { quality: 82, maxDimension }).catch(err => {
        console.error('[website/upload] unreadable image:', err.message);
        return null;
      });
      if (!webp) return refuse({ error: `"${file.name}" nem olvasható kép. Tölts fel JPG vagy PNG képet.` }, { status: 400 });
      const webpBuffer = webp.buffer;
      const key = type === 'about' ? aboutKey(user.id) : galleryKey(user.id, file.name, false);
      await uploadToR2(key, webpBuffer, 'image/webp');
      results.push({ r2_key: key, url: r2PublicUrl(key), caption: '', type: 'image' });
    }
  }

  logAudit({ userId: user.id, userName: '', action: 'Website media uploaded', targetType: 'website', targetId: website.id, details: { type, count: results.length } });
  return Response.json({ files: results });
}

export async function DELETE(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();

  const { r2_key } = await request.json();
  if (!r2_key) return Response.json({ error: 'r2_key szükséges' }, { status: 400 });

  if (!r2_key.startsWith(`user-uploads/${user.id}/`)) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  await deleteFromR2(r2_key);
  logAudit({ userId: user.id, userName: '', action: 'Website media deleted', targetType: 'website', details: { r2_key } });
  return Response.json({ success: true });
}
