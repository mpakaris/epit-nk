/**
 * dc-set-weights.mjs
 *
 * Sets retrieval weights on knowledge_base documents using direct SQL UPDATE
 * with ILIKE patterns — avoids the PostgREST 1000-row page limit.
 *
 * Weight philosophy:
 *   Weights bridge the vocabulary gap between everyday query language and
 *   specialist technical terminology — NOT to enforce a fixed hierarchy.
 *   Max weight is 1.2: a procedural guide at 50% raw similarity scores as
 *   60% effective, beating a TDS at 58% but losing to one at 65%.
 *   Genuine relevance still wins.
 *
 *   1.2 — procedural execution guides (MÉVSZ, kézikönyvek, ÉMI irányelvek)
 *   1.1 — system/application guides, MEP procedure manuals
 *   1.0 — default (regulatory docs, most manufacturer content)
 *   0.95 — single-product TDS (Weber TDS_*, Rigips tds-*)
 *
 * Usage:
 *   node scripts/dc-set-weights.mjs            apply all rules
 *   node scripts/dc-set-weights.mjs --dry-run  show counts, do not update
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const [k, ...rest] = line.trim().split('=');
      if (k && !k.startsWith('#')) process.env[k] ??= rest.join('=');
    }
  } catch {}
}
loadEnv();

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// ── Weight rules ──────────────────────────────────────────────────────────────
// `pattern` is a SQL ILIKE pattern matched against document_name.
// Rules are applied independently (all matching rows get the weight).
// Order doesn't matter — each rule is a separate UPDATE.

const RULES = [
  // ── 1.2 — Step-by-step execution procedures ───────────────────────────────
  { pattern: 'MEVESZ_THR_kivitelezesi_utmutato%',                  weight: 1.2 },
  { pattern: 'MEVESZ_THR_muszaki_iranyelv%',                       weight: 1.2 },
  { pattern: 'MEVESZ_hidegburgolas_iranyelv%',                     weight: 1.2 },
  { pattern: 'MEVESZ_muszaki_iranyelv_fuzet_2019%',                weight: 1.2 },
  { pattern: 'Rigips_kivitelezoi_kezikonyv_2023%',                 weight: 1.2 },
  { pattern: 'EMI_Esztrich_padozatok_iranyelv_2023%',              weight: 1.2 },
  { pattern: 'EMI_Ipari_padlok_tervezesi_kivitelezesi_szabalyai%', weight: 1.2 },
  { pattern: 'Burkolastechnika_Padlo_MI01%',                       weight: 1.2 },
  { pattern: 'MBSZ_gaz_muszaki_biztonsagi_szabalyzat%',            weight: 1.2 },
  { pattern: 'Alkalmazastechnika_utmutato_weber_ETICS%',           weight: 1.2 },

  // ── 1.1 — System/application guides and MEP procedure manuals ─────────────
  { pattern: 'webertherm_TILE_tiled_ETICS%',                       weight: 1.1 },
  { pattern: 'Mapei_utmutato_epitoipari_rendszerek%',              weight: 1.1 },
  { pattern: 'Mapei_hidegburgolas_rendszerutmutato%',              weight: 1.1 },
  { pattern: 'Mapei_katalogus_hidegburkolat_furdoszoba%',          weight: 1.1 },
  { pattern: 'Mapei_burkolas_laikus_kiadvany%',                    weight: 1.1 },
  { pattern: 'Mapei_segedanyagok_medenceepiteshez%',               weight: 1.1 },
  { pattern: 'Baumit_homlokzati_hoszigetelo_rendszerek%',          weight: 1.1 },
  { pattern: 'Knauf_MP75L_belteri_gipszvakolat%',                  weight: 1.1 },
  { pattern: 'MEE_VET_MSZ447_villamosenergia%',                    weight: 1.1 },
  { pattern: 'OKF_tuzvedelem_villamos%',                           weight: 1.1 },
  { pattern: 'MMK_076_epuletgepesz%',                              weight: 1.1 },
  { pattern: 'Pipelife_feluleti_futes_hutes_rendszer%',            weight: 1.1 },
  { pattern: 'Rockwool_Teclit_hidegviz%',                          weight: 1.1 },
  { pattern: 'Daikin_split_AC_telepitesi_kezikonyv%',              weight: 1.1 },

  // ── 0.95 — Single-product TDS ─────────────────────────────────────────────
  // A 5% discount ensures they yield to any neutral doc with similar relevance.
  // A highly relevant TDS (spec question) still wins on raw score.
  { pattern: 'TDS_%',       weight: 0.95 },  // Weber product TDS
  { pattern: 'tds-%',       weight: 0.95 },  // Rigips product TDS
  { pattern: 'weberpas_%',  weight: 0.95 },
  { pattern: 'webermix_%',  weight: 0.95 },
  { pattern: 'webercolor%', weight: 0.95 },
  { pattern: 'weberton_%',  weight: 0.95 },
  { pattern: 'weber.%',     weight: 0.95 },  // weber.tec_*, weber.floor_*
  { pattern: 'WeberKPS_%',  weight: 0.95 },
  { pattern: 'weberkps_%',  weight: 0.95 },  // lowercase variant
];

// ── Apply rules ───────────────────────────────────────────────────────────────
const dryRun = process.argv.includes('--dry-run');
console.log(dryRun ? '[DRY RUN]\n' : '');

let totalChunks = 0;

for (const rule of RULES) {
  // Count matching rows first
  const { count } = await sb
    .from('knowledge_base')
    .select('*', { count: 'exact', head: true })
    .ilike('document_name', rule.pattern);

  if (!count) continue;

  console.log(`  ${rule.weight.toFixed(2)}  "${rule.pattern.padEnd(55)}"  → ${count} chunks`);
  totalChunks += count;

  if (!dryRun) {
    const { error } = await sb
      .from('knowledge_base')
      .update({ weight: rule.weight })
      .ilike('document_name', rule.pattern);
    if (error) console.error(`    ERROR: ${error.message}`);
  }
}

// Reset anything not matched by named rules back to 1.0
// (safe to run multiple times — idempotent)
if (!dryRun) {
  // Rules above set specific documents. Anything already at the right value
  // won't be touched. No explicit reset needed since rules are precise.
  console.log(`\nDone. ${totalChunks} chunks updated.`);
} else {
  console.log(`\nTotal chunks that would be updated: ${totalChunks}`);
}
