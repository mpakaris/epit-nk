-- =============================================================================
-- Migration 228: sub-items (steps) on work items
-- A group is one item with one price and a list of steps (lib/itemSteps.js).
-- Rows of labour_rates with steps are offered to the AI as one job.
-- Draft list: docs/product/work-groups-draft.md. Run after 227. Safe to run twice.
-- =============================================================================

ALTER TABLE public.survey_entry_items ADD COLUMN IF NOT EXISTS steps TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.quote_entries      ADD COLUMN IF NOT EXISTS steps TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.labour_rates       ADD COLUMN IF NOT EXISTS steps TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.survey_entry_items DROP CONSTRAINT IF EXISTS survey_entry_items_steps_count;
ALTER TABLE public.survey_entry_items ADD CONSTRAINT survey_entry_items_steps_count CHECK (cardinality(steps) <= 20);
ALTER TABLE public.quote_entries DROP CONSTRAINT IF EXISTS quote_entries_steps_count;
ALTER TABLE public.quote_entries ADD CONSTRAINT quote_entries_steps_count CHECK (cardinality(steps) <= 20);

-- Steps for rows that are already in the list (their price stays)
UPDATE public.labour_rates r SET steps = v.steps
FROM (VALUES
  ('festő', 'Festés frissítés (1–2 réteg)', ARRAY['Kisebb javítás', 'Festés']),
  ('mázoló', 'Ajtó mázolása csiszolással (ajtólap és tok)', ARRAY['Csiszolás', 'Alapozás', 'Mázolás']),
  ('burkoló', 'Csempézés (fal)', ARRAY['Alapozás', 'Csempézés', 'Fugázás', 'Szilikonozás']),
  ('burkoló', 'Burkolás / járólapozás (padló)', ARRAY['Alapozás', 'Lapok fektetése', 'Fugázás']),
  ('burkoló', 'Kenhető vízszigetelés', ARRAY['Alapozás', 'Kenhető szigetelés', 'Hajlaterősítő szalag']),
  ('parkettás', 'Parketta csiszolás + lakkozás', ARRAY['Csiszolás', 'Gittelés', 'Lakkozás']),
  ('parkettás', 'Úsztatott esztrich készítése', ARRAY['Párazáró fólia', 'Lépésálló szigetelés', 'Esztrich terítése', 'Lehúzás']),
  ('kőműves', 'Gépi vakolás', ARRAY['Alapozás', 'Élvédők', 'Vakolat felhordása', 'Simítás']),
  ('kőműves', 'Téglafal építése (30 cm)', ARRAY['Kitűzés', 'Téglarakás', 'Áthidalók elhelyezése']),
  ('gipszkartonos', 'Gipszkarton válaszfal építése', ARRAY['Vázszerkezet', 'Szigetelés', 'Lapozás', 'Hézagolás']),
  ('gipszkartonos', 'Gipszkarton álmennyezet', ARRAY['Vázszerkezet', 'Lapozás', 'Hézagolás']),
  ('ács', 'Beltéri ajtó és tok cseréje', ARRAY['Régi ajtó és tok bontása', 'Beépítés', 'Takaróléc']),
  ('fűtésszerelő', 'Radiátor csere', ARRAY['Régi radiátor leszerelése', 'Felszerelés', 'Légtelenítés']),
  ('fűtésszerelő', 'Split klíma szerelése', ARRAY['Beltéri és kültéri egység', 'Csövezés', 'Vákuumozás']),
  ('villanyszerelő', 'Elektromos kiállás kiépítése (vésés, vezetékezés)', ARRAY['Horonyvésés', 'Védőcső és kábel', 'Doboz beépítése']),
  ('villanyszerelő', 'Elosztótábla cseréje', ARRAY['Régi tábla bontása', 'Kismegszakítók és Fi-relé', 'Bekötés']),
  ('villanyszerelő', 'Érintésvédelmi mérés és jegyzőkönyv', ARRAY['Mérés', 'Jegyzőkönyv']),
  ('asztalos', 'Konyhabútor beépítése folyóméterre', ARRAY['Szekrények összeszerelése', 'Munkalap', 'Kivágások', 'Beállítás']),
  ('tetőfedő', 'Cserépfedés komplett (fólia, ellenléc, lécezés, cserép)', ARRAY['Tetőfólia', 'Ellenlécezés', 'Tetőlécezés', 'Cserepezés']),
  ('tetőfedő', 'Lapostető szigetelése', ARRAY['Felület előkészítése', 'Szigetelő lemez', 'Szegélyek']),
  ('homlokzat', 'Homlokzati hőszigetelés EPS lapokkal (10 cm felett)', ARRAY['Lapragasztás', 'Dűbelezés', 'Hálózás', 'Alapozás']),
  ('homlokzat', 'Homlokzati hőszigetelés EPS lapokkal (10 cm-ig)', ARRAY['Lapragasztás', 'Dűbelezés', 'Hálózás', 'Alapozás']),
  ('homlokzat', 'Állványozás és állványbontás', ARRAY['Felállítás', 'Bontás'])
) AS v(trade, description, steps)
WHERE r.trade = v.trade AND r.description = v.description AND r.steps = '{}';

-- Groups that are new
INSERT INTO public.labour_rates (trade, description, unit, rate_huf, sort_order, steps)
SELECT v.trade, v.description, v.unit, v.rate_huf, v.sort_order, v.steps
FROM (VALUES
  ('festő', 'Falfestés teljes előkészítéssel', 'm²', 5100, 1400, ARRAY['Alapozás', 'Glettelés', 'Csiszolás', 'Festés']),
  ('festő', 'Tapétázás előkészítéssel', 'm²', 5500, 1403, ARRAY['Régi tapéta eltávolítása', 'Alapozás', 'Tapétázás']),
  ('parkettás', 'Laminált vagy vinyl padló fektetése', 'm²', 5000, 1408, ARRAY['Alátét fektetése', 'Padló lerakása', 'Szegélylécezés']),
  ('gipszkartonos', 'Tetőtér beépítése', 'm²', 13000, 1414, ARRAY['Szigetelés', 'Párazáró fólia', 'Vázszerkezet', 'Lapozás']),
  ('ács', 'Ablak cseréje', 'db', 33000, 1415, ARRAY['Régi ablak bontása', 'Beépítés', 'Habozás és tömítés']),
  ('vízszerelő', 'Fürdőszoba vízvezeték alapszerelése', 'alk', 180000, 1417, ARRAY['Vízkiállások', 'Lefolyók', 'Nyomáspróba']),
  ('vízszerelő', 'Teljes vízhálózat cseréje', 'alk', 350000, 1418, ARRAY['Régi csövek bontása', 'Új vezeték kiépítése', 'Kiállások', 'Nyomáspróba']),
  ('fűtésszerelő', 'Padlófűtés kiépítése', 'm²', 6500, 1419, ARRAY['Csőfektetés', 'Osztó bekötése', 'Nyomáspróba', 'Beüzemelés']),
  ('fűtésszerelő', 'Gázkazán cseréje', 'db', 150000, 1421, ARRAY['Régi kazán bontása', 'Új kazán bekötése', 'Beüzemelés']),
  ('tetőfedő', 'Tetőszerkezet cseréje', 'm²', 10800, 1428, ARRAY['Régi fedélszék bontása', 'Új fedélszék', 'Faanyagvédelem']),
  ('kert és udvar', 'Térkövezés ágyazattal', 'm²', 12000, 1433, ARRAY['Földkiemelés', 'Kavicságy', 'Térkő fektetése', 'Fugahomok']),
  ('kert és udvar', 'Kerítés építése', 'fm', 14000, 1434, ARRAY['Oszlopok betonozása', 'Elemek felszerelése'])
) AS v(trade, description, unit, rate_huf, sort_order, steps)
WHERE NOT EXISTS (
  SELECT 1 FROM public.labour_rates r WHERE r.trade = v.trade AND r.description = v.description
);

-- Sub-items that the first trial stored as "· " lines in the note
UPDATE public.survey_entry_items SET
  steps = ARRAY(SELECT substr(l, 3) FROM unnest(string_to_array(notes, E'\n')) WITH ORDINALITY AS x(l, n) WHERE l LIKE '· %' ORDER BY n LIMIT 20),
  notes = array_to_string(ARRAY(SELECT l FROM unnest(string_to_array(notes, E'\n')) WITH ORDINALITY AS x(l, n) WHERE l NOT LIKE '· %' ORDER BY n), E'\n')
WHERE steps = '{}' AND (notes LIKE '· %' OR notes LIKE E'%\n· %');
UPDATE public.quote_entries SET
  steps = ARRAY(SELECT substr(l, 3) FROM unnest(string_to_array(notes, E'\n')) WITH ORDINALITY AS x(l, n) WHERE l LIKE '· %' ORDER BY n LIMIT 20),
  notes = array_to_string(ARRAY(SELECT l FROM unnest(string_to_array(notes, E'\n')) WITH ORDINALITY AS x(l, n) WHERE l NOT LIKE '· %' ORDER BY n), E'\n')
WHERE steps = '{}' AND (notes LIKE '· %' OR notes LIKE E'%\n· %');
