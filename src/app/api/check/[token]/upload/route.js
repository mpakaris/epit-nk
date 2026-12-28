import { fileType } from '@/lib/mediaUpload';
import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { getClientIp } from '@/lib/rateLimit';
import sharp from 'sharp';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToR2, r2PublicUrl } from '@/lib/r2';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

const MAX_IMAGES     = 20;
const MAX_VIDEOS     = 2;
const MAX_IMAGE_MB   = 20;
const MAX_VIDEO_MB   = 50;

function preCheckMediaKey(preCheckId, mimeType, filename) {
  const ext  = filename.includes('.') ? filename.split('.').pop().toLowerCase() : 'bin';
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const sub  = mimeType.startsWith('video/') ? 'videos' : 'images';
  return `pre-checks/${preCheckId}/${sub}/${Date.now()}_${safe}`;
}

export async function POST(request, { params }) {
  const { token } = await params;
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 });

  const ip = getClientIp(request);
  const { allowed } = await globalRateLimit(`precheck-upload:${token}:${ip}`, { limit: 60, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés.' }, { status: 429 });

  const admin = createAdminClient();
  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('id, status')
    .eq('token', token)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'invalid_token' }, { status: 404 });
  if (preCheck.status !== 'pending')
    return Response.json({ error: 'already_submitted' }, { status: 410 });

  // Count existing media to enforce limits
  const { data: existing } = await admin
    .from('pre_check_media')
    .select('mime_type')
    .eq('pre_check_id', preCheck.id);

  const existingImages = (existing || []).filter(m => m.mime_type.startsWith('image/')).length;
  const existingVideos = (existing || []).filter(m => m.mime_type.startsWith('video/')).length;

  let formData;
  try { formData = await request.formData(); }
  catch { return Response.json({ error: 'Érvénytelen kérés.' }, { status: 400 }); }

  const files = formData.getAll('files');
  if (!files?.length) return Response.json({ error: 'Nincs fájl.' }, { status: 400 });

  const incomingImages = files.filter(f => f instanceof File && fileType(f)?.kind === 'image').length;
  const incomingVideos = files.filter(f => f instanceof File && fileType(f)?.kind === 'video').length;

  if (existingImages + incomingImages > MAX_IMAGES)
    return Response.json({ error: `Legfeljebb ${MAX_IMAGES} kép tölthető fel.` }, { status: 400 });
  if (existingVideos + incomingVideos > MAX_VIDEOS)
    return Response.json({ error: `Legfeljebb ${MAX_VIDEOS} videó tölthető fel.` }, { status: 400 });

  // Checked before anything is stored, so a refused batch leaves nothing behind
  for (const file of files.filter(f => f instanceof File)) {
    const kind = fileType(file)?.kind;
    if (kind !== 'image' && kind !== 'video') return Response.json({ error: `"${file.name}" nem támogatott formátum` }, { status: 400 });
    const maxMB = kind === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB;
    if (file.size > maxMB * 1024 * 1024) return Response.json({ error: `"${file.name}" túl nagy (max ${maxMB} MB)` }, { status: 400 });
  }

  const results = [];
  for (const file of files) {
    if (!(file instanceof File)) continue;

    // Only known photo and video types: this form is public, and an SVG or HTML file can carry script
    const mimeType  = fileType(file)?.mime ?? '';
    const isImage   = mimeType.startsWith('image/');
    const isVideo   = mimeType.startsWith('video/');

    let buffer    = Buffer.from(await file.arrayBuffer());
    let uploadMime = mimeType;
    let uploadName = file.name;

    if (isImage) {
      try {
        buffer     = await sharp(buffer)
          .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        uploadMime = 'image/webp';
        uploadName = file.name.replace(/\.[^.]+$/, '.webp');
      } catch { /* fall through with original */ }
    }

    const key = preCheckMediaKey(preCheck.id, uploadMime, uploadName);
    try { await uploadToR2(key, buffer, uploadMime); }
    catch (err) { return Response.json({ error: `Feltöltési hiba: ${err.message}` }, { status: 500 }); }

    const publicUrl = r2PublicUrl(key);

    const { data: media, error: dbErr } = await admin
      .from('pre_check_media')
      .insert({
        pre_check_id: preCheck.id,
        r2_key:       key,
        public_url:   publicUrl,
        mime_type:    uploadMime,
        file_name:    uploadName,
        file_size:    buffer.length,
      })
      .select()
      .single();

    if (dbErr) return Response.json({ error: `DB hiba: ${dbErr.message}` }, { status: 500 });
    results.push(media);
  }

  return Response.json({ media: results }, { status: 200 });
}

export async function DELETE(request, { params }) {
  const { token } = await params;
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 });

  const { mediaId } = await request.json().catch(() => ({}));
  if (!mediaId) return Response.json({ error: 'mediaId kötelező' }, { status: 400 });

  const admin = createAdminClient();
  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('id, status')
    .eq('token', token)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'invalid_token' }, { status: 404 });
  if (preCheck.status !== 'pending')
    return Response.json({ error: 'already_submitted' }, { status: 410 });

  const { data: media } = await admin
    .from('pre_check_media')
    .select('id, r2_key')
    .eq('id', mediaId)
    .eq('pre_check_id', preCheck.id)
    .single();

  if (!media) return Response.json({ error: 'Not found' }, { status: 404 });

  await admin.from('pre_check_media').delete().eq('id', mediaId);
  await deleteFileIfUnused(admin, media.r2_key).catch(() => {});

  return Response.json({ ok: true });
}
