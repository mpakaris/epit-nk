-- =============================================================================
-- Migration 225: more labour rates, one per work step
-- The AI picks a row by meaning (lib/priceList.js). Labour only, HUF, rounded from
-- real contractor offers (docs/Quotes) where they cover the step, else Hungarian price
-- lists for 2026 (mixed net and gross), taking what is quoted over advertised prices:
-- a starting point, to be checked by a tradesperson. Keywords are not needed. Safe to run twice.
-- Rubble removal and cleaning are left out: they would repeat in every room.
-- =============================================================================

INSERT INTO public.labour_rates (trade, description, unit, rate_huf, sort_order)
SELECT v.trade, v.description, v.unit, v.rate_huf, v.sort_order
FROM (VALUES
  ('festő', 'Padló és bútor takarása', 'm²', 700, 200),
  ('festő', 'Tapéta eltávolítása', 'm²', 1400, 201),
  ('festő', 'Régi festék lekaparása', 'm²', 1200, 202),
  ('festő', 'Repedés- és horonyjavítás', 'fm', 1500, 203),
  ('festő', 'Élvédő felrakása', 'fm', 700, 204),
  ('festő', 'Penészmentesítő festés (2 réteg)', 'm²', 1800, 205),
  ('mázoló', 'Ajtó mázolása csiszolással (ajtólap és tok)', 'db', 30000, 206),
  ('mázoló', 'Ajtótok mázolása csiszolással', 'db', 12000, 207),
  ('mázoló', 'Ablak mázolása csiszolással', 'db', 12000, 208),
  ('mázoló', 'Radiátor mázolása', 'db', 7000, 209),
  ('mázoló', 'Fém felület mázolása (korlát, kerítés)', 'm²', 5000, 210),
  ('mázoló', 'Fa felület lazúrozása vagy lakkozása', 'm²', 3000, 211),
  ('kőműves', 'Falicsempe bontása', 'm²', 3500, 212),
  ('kőműves', 'Padlóburkolat bontása', 'm²', 3500, 213),
  ('kőműves', 'Vakolat leverése', 'm²', 3000, 214),
  ('kőműves', 'Aljzatbeton bontása', 'm²', 6000, 215),
  ('kőműves', 'Válaszfal bontása', 'm²', 4000, 216),
  ('kőműves', 'Parketta vagy laminált padló felszedése', 'm²', 1500, 217),
  ('kőműves', 'Kád bontása', 'db', 25000, 218),
  ('kőműves', 'Zuhanytálca bontása', 'db', 20000, 219),
  ('kőműves', 'WC bontása', 'db', 6000, 220),
  ('kőműves', 'Ajtó és tok bontása', 'db', 8000, 221),
  ('kőműves', 'Ablak bontása', 'db', 8000, 222),
  ('kőműves', 'Válaszfal falazása', 'm²', 8500, 223),
  ('kőműves', 'Aljzat betonozás (esztrich)', 'm²', 11000, 224),
  ('burkoló', 'Aljzat kiegyenlítése', 'm²', 3500, 227),
  ('burkoló', 'Kenhető vízszigetelés', 'm²', 4000, 228),
  ('burkoló', 'Lábazat burkolása', 'fm', 3000, 229),
  ('burkoló', 'Szilikonozás', 'fm', 1200, 230),
  ('gipszkartonos', 'Gipszkarton válaszfal építése', 'm²', 9500, 231),
  ('gipszkartonos', 'Gipszkarton előtétfal építése', 'm²', 7500, 232),
  ('gipszkartonos', 'Gipszkarton álmennyezet', 'm²', 8000, 233),
  ('parkettás', 'Padló szegélyléc felrakása', 'fm', 1600, 234),
  ('ács', 'Beltéri ajtó és tok cseréje', 'db', 35000, 235),
  ('ács', 'Beltéri ajtó beépítése', 'db', 25000, 236),
  ('ács', 'Bejárati ajtó beépítése', 'db', 50000, 237),
  ('vízszerelő', 'Vízkiállás kiépítése (vízcső alapszerelés)', 'db', 25000, 238),
  ('vízszerelő', 'Lefolyó kiépítése (csatorna alapszerelés)', 'db', 20000, 239),
  ('vízszerelő', 'WC beépítése', 'db', 30000, 240),
  ('vízszerelő', 'Falba épített WC tartály szerelése', 'db', 40000, 241),
  ('vízszerelő', 'Mosdó beépítése csapteleppel', 'db', 20000, 242),
  ('vízszerelő', 'Mosogató bekötése', 'db', 20000, 243),
  ('vízszerelő', 'Mosogatógép vagy mosógép bekötése', 'db', 12000, 244),
  ('vízszerelő', 'Zuhanytálca beépítése', 'db', 20000, 245),
  ('vízszerelő', 'Zuhanykabin felszerelése', 'db', 45000, 246),
  ('vízszerelő', 'Fürdőkád beépítése', 'db', 40000, 247),
  ('vízszerelő', 'Csaptelep cseréje', 'db', 15000, 248),
  ('villanyszerelő', 'Elektromos kiállás kiépítése (vésés, vezetékezés)', 'db', 15000, 249),
  ('villanyszerelő', 'Lámpa felszerelése', 'db', 6000, 250),
  ('villanyszerelő', 'Elosztótábla cseréje', 'db', 60000, 251),
  ('villanyszerelő', 'Villanytűzhely vagy sütő bekötése', 'db', 18000, 252),
  ('fűtésszerelő', 'Radiátor leszerelése és visszaszerelése', 'db', 18000, 253),
  ('fűtésszerelő', 'Bojler cseréje', 'db', 65000, 254),
  ('burkoló', 'Hajlaterősítő szalag beépítése', 'fm', 1400, 255),
  ('burkoló', 'Élvédő profil beépítése burkolathoz', 'fm', 2200, 256),
  ('burkoló', 'Alapozás burkolás előtt', 'm²', 1200, 257),
  ('kőműves', 'Hornyok és vakolathiányok javítása', 'm²', 6500, 258),
  ('vízszerelő', 'Sarokszelep beépítése', 'db', 5000, 259)
) AS v(trade, description, unit, rate_huf, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.labour_rates r WHERE r.trade = v.trade AND r.description = v.description
);
