/**
 * Seed script: creates a test client + offer for mpakaris@gmail.com
 * Run:  node scripts/seed-test-offer.mjs
 */

import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../.env.local') });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

// ── 1. Find the user ──────────────────────────────────────────────────────────
const { data: users, error: userErr } = await supabase.auth.admin.listUsers();
if (userErr) { console.error('listUsers error:', userErr); process.exit(1); }

const authUser = users.users.find(u => u.email === 'mpakaris@gmail.com');
if (!authUser) { console.error('User mpakaris@gmail.com not found'); process.exit(1); }

const userId = authUser.id;
console.log('✓ Found user:', userId);

// ── 2. Create client ──────────────────────────────────────────────────────────
const { data: existing } = await supabase
  .from('clients')
  .select('id')
  .eq('owner_id', userId)
  .ilike('email', 'nikos.mpakaris@mppm-consulting.com')
  .maybeSingle();

let clientId = existing?.id;

if (clientId) {
  console.log('✓ Client already exists:', clientId);
} else {
  const { data: client, error: clientErr } = await supabase
    .from('clients')
    .insert({
      owner_id:          userId,
      name:              'Nikos Mpakaris',
      email:             'nikos.mpakaris@mppm-consulting.com',
      phone:             '+36 20 000 0000',
      address:           'Budapest, Alkotás u. 1.',
      gdpr_consented_at: new Date().toISOString(),
      gdpr_consented_by: userId,
    })
    .select('id')
    .single();

  if (clientErr) { console.error('Client insert error:', clientErr); process.exit(1); }
  clientId = client.id;
  console.log('✓ Client created:', clientId);
}

// ── 3. Create the quote ───────────────────────────────────────────────────────
const { data: quote, error: quoteErr } = await supabase
  .from('quotes')
  .insert({
    owner_id:     userId,
    client_id:    clientId,
    collective_id: null,
    title:        'Fürdőszoba, Konyha és Általános Felújítás',
    work_type:    'Belső felújítás',
    location:     'Budapest, Alkotás u. 1.',
    description:  'Komplex lakásfelújítás három fő területen: fürdőszoba teljes csere, konyha felújítás és általános belső munkák.',
    status:       'draft',
    tax_percent:  27,
  })
  .select('id')
  .single();

if (quoteErr) { console.error('Quote insert error:', quoteErr); process.exit(1); }
const quoteId = quote.id;
console.log('✓ Quote created:', quoteId);

// ── 4. Create sections ────────────────────────────────────────────────────────
const SECTIONS = [
  { name: 'Fürdőszoba felújítás', sort_order: 1 },
  { name: 'Konyha felújítás',     sort_order: 2 },
  { name: 'Általános felújítás',  sort_order: 3 },
];

const { data: sections, error: secErr } = await supabase
  .from('quote_sections')
  .insert(SECTIONS.map(s => ({ ...s, quote_id: quoteId })))
  .select('id, name, sort_order');

if (secErr) { console.error('Sections insert error:', secErr); process.exit(1); }
const sectionMap = Object.fromEntries(sections.map(s => [s.sort_order, s.id]));
console.log('✓ Sections created:', sections.map(s => s.name).join(', '));

// ── 5. Create entries ─────────────────────────────────────────────────────────
const ENTRIES = [
  // ── Fürdőszoba felújítás ──────────────────────────────────────────────────
  { section_pos: 1, entry_type: 'labour',   work_description: 'Bontási munkák (csempebontás, régi szaniter kiemelés)', quantity: 2,  unit: 'nap', unit_price: 60000, amount_huf: 120000 },
  { section_pos: 1, entry_type: 'labour',   work_description: 'Csempézés (falak és padló)', quantity: 18, unit: 'm²',  unit_price: 8500,  amount_huf: 153000 },
  { section_pos: 1, entry_type: 'labour',   work_description: 'Szaniterek felszerelése (mosdó, WC, zuhanytálca)', quantity: 1,  unit: 'db',  unit_price: 95000, amount_huf: 95000  },
  { section_pos: 1, entry_type: 'labour',   work_description: 'Villanyszerelés (ventilátor, lámpa, konnektorok)', quantity: 1,  unit: 'db',  unit_price: 55000, amount_huf: 55000  },
  { section_pos: 1, entry_type: 'material', work_description: 'Padló- és falicsempe (60×60, fehér), import olasz', quantity: 20, unit: 'm²',  unit_price: 7200,  amount_huf: 144000 },
  { section_pos: 1, entry_type: 'material', work_description: 'Ragasztó és fugázó anyagok', quantity: 12, unit: 'zsák', unit_price: 3800,  amount_huf: 45600  },
  { section_pos: 1, entry_type: 'material', work_description: 'Zuhanyszett (falba süllyesztett rendszer, Grohe)', quantity: 1,  unit: 'db',  unit_price: 185000,amount_huf: 185000 },
  { section_pos: 1, entry_type: 'material', work_description: 'Mosdóbútor (120 cm, Matt fehér)', quantity: 1,  unit: 'db',  unit_price: 128000,amount_huf: 128000 },

  // ── Konyha felújítás ──────────────────────────────────────────────────────
  { section_pos: 2, entry_type: 'labour',   work_description: 'Régi konyhabútor bontása és elszállítása', quantity: 1,  unit: 'db',  unit_price: 45000, amount_huf: 45000  },
  { section_pos: 2, entry_type: 'labour',   work_description: 'Új konyhabútor felszerelése és beállítása', quantity: 1,  unit: 'db',  unit_price: 120000,amount_huf: 120000 },
  { section_pos: 2, entry_type: 'labour',   work_description: 'Hátfalcsempe lerakása (10 fm)', quantity: 10, unit: 'fm',  unit_price: 6500,  amount_huf: 65000  },
  { section_pos: 2, entry_type: 'labour',   work_description: 'Villanyszerelés (extra aljzat, páraelszívó bekötés)', quantity: 1,  unit: 'db',  unit_price: 42000, amount_huf: 42000  },
  { section_pos: 2, entry_type: 'material', work_description: 'Konyhabútor garnitúra (220 cm, MDF, fehér lakk)', quantity: 1,  unit: 'db',  unit_price: 420000,amount_huf: 420000 },
  { section_pos: 2, entry_type: 'material', work_description: 'Munkalap (kvarc, 3 fm)', quantity: 3,  unit: 'fm',  unit_price: 42000, amount_huf: 126000 },
  { section_pos: 2, entry_type: 'material', work_description: 'Hátfalcsempe (metro, fehér)', quantity: 12, unit: 'm²',  unit_price: 4200,  amount_huf: 50400  },
  { section_pos: 2, entry_type: 'material', work_description: 'Páraelszívó (páraküszöb, Bosch)', quantity: 1,  unit: 'db',  unit_price: 95000, amount_huf: 95000  },

  // ── Általános felújítás ───────────────────────────────────────────────────
  { section_pos: 3, entry_type: 'labour',   work_description: 'Festés (mennyezet és falak, 2 réteg)', quantity: 85, unit: 'm²',  unit_price: 1800,  amount_huf: 153000 },
  { section_pos: 3, entry_type: 'labour',   work_description: 'Belső ajtók cseréje (5 db)', quantity: 5,  unit: 'db',  unit_price: 28000, amount_huf: 140000 },
  { section_pos: 3, entry_type: 'labour',   work_description: 'Laminált padló lerakása (nappali + hálószoba)', quantity: 42, unit: 'm²',  unit_price: 3200,  amount_huf: 134400 },
  { section_pos: 3, entry_type: 'labour',   work_description: 'Villanyszerelés (konnektorok, kapcsolók csere)', quantity: 1,  unit: 'db',  unit_price: 85000, amount_huf: 85000  },
  { section_pos: 3, entry_type: 'material', work_description: 'Festék (Dulux EasyCare, fehér + szín), 24 L', quantity: 24, unit: 'L',   unit_price: 3200,  amount_huf: 76800  },
  { section_pos: 3, entry_type: 'material', work_description: 'Laminált padló (Kronotex, 8 mm tölgy)', quantity: 46, unit: 'm²',  unit_price: 4800,  amount_huf: 220800 },
  { section_pos: 3, entry_type: 'material', work_description: 'Belső ajtók (Masonite, fehér, 75/90 cm)', quantity: 5,  unit: 'db',  unit_price: 56000, amount_huf: 280000 },
  { section_pos: 3, entry_type: 'material', work_description: 'Szegőlécek és kiegészítők', quantity: 1,  unit: 'db',  unit_price: 42000, amount_huf: 42000  },
];

const entryRows = ENTRIES.map(e => ({
  quote_id:         quoteId,
  user_id:          userId,
  section_id:       sectionMap[e.section_pos],
  entry_type:       e.entry_type,
  work_description: e.work_description,
  quantity:         e.quantity,
  unit:             e.unit,
  unit_price:       e.unit_price,
  amount_huf:       e.amount_huf,
}));

const { error: entryErr } = await supabase.from('quote_entries').insert(entryRows);
if (entryErr) { console.error('Entries insert error:', entryErr); process.exit(1); }
console.log(`✓ ${ENTRIES.length} entries created`);

// ── 6. Update quote total ─────────────────────────────────────────────────────
const netTotal = ENTRIES.reduce((s, e) => s + e.amount_huf, 0);
const taxAmount = Math.round(netTotal * 0.27);
const grossTotal = netTotal + taxAmount;

await supabase.from('quotes').update({ total_amount: grossTotal }).eq('id', quoteId);

console.log('\n── Summary ──────────────────────────────────────────────');
console.log(`Client:     Nikos Mpakaris <nikos.mpakaris@mppm-consulting.com>`);
console.log(`Quote ID:   ${quoteId}`);
console.log(`Net:        ${netTotal.toLocaleString('hu-HU')} Ft`);
console.log(`ÁFA (27%):  ${taxAmount.toLocaleString('hu-HU')} Ft`);
console.log(`Gross:      ${grossTotal.toLocaleString('hu-HU')} Ft`);
console.log(`Status:     draft`);
console.log(`\nOpen: http://localhost:3000/ajanlatok/${quoteId}`);
