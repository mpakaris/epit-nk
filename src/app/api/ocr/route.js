import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { checkGate } from '@/lib/checkGate';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role, subscription_tier, is_subscription_premium, trial_ends_at').eq('id', user.id).single();
    const gate = checkGate(profile, 'ai_prompts');
    if (!gate.allowed) return NextResponse.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

    const { allowed } = await globalRateLimit(`ocr:${user.id}`, { limit: 20, windowSec: 3600 });
    if (!allowed) return NextResponse.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

    const { imageUrl } = await request.json();

    if (!imageUrl) {
      return NextResponse.json({ suggestedValue: null, message: 'Nincs megadott képhivatkozás' });
    }

    const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;

    if (apiKey) {
      // Call Google Cloud Vision API TEXT_DETECTION
      const response = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [
              {
                image: imageUrl.startsWith('data:')
                  ? { content: imageUrl.split(',')[1] }
                  : { source: { imageUri: imageUrl } },
                features: [{ type: 'TEXT_DETECTION' }]
              }
            ]
          })
        }
      );

      const data = await response.json();
      const fullText = data.responses?.[0]?.fullTextAnnotation?.text;

      if (fullText) {
        // Find numbers with optional space, dot, or comma separators
        // Matches typical HUF formats: 45 000, 45.000, 45000, 15000 Ft
        const matches = fullText.match(/\b\d{1,3}(?:[ .]\d{3})*(?:,\d+)?\b|\b\d{4,8}\b/g) || [];
        const numbers = matches
          .map(m => parseInt(m.replace(/[ .]/g, ''), 10))
          .filter(n => !isNaN(n) && n >= 500 && n <= 50000000); // Filter sensible invoice amounts

        if (numbers.length > 0) {
          const largest = Math.max(...numbers);
          return NextResponse.json({
            suggestedValue: largest,
            rawMatches: numbers.slice(0, 5)
          });
        }
      }
    }

    return NextResponse.json({ suggestedValue: 0, message: 'No sum detected' });
  } catch (err) {
    console.error('OCR Error:', err);
    return NextResponse.json({ suggestedValue: null, error: err.message });
  }
}
