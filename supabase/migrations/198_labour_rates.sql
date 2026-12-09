-- =============================================================================
-- Migration 198: Labour rates — default unit prices for survey item pre-fill
-- Superadmin-managed table. Rates are matched by keyword + unit on the client
-- to pre-fill the unit price field when a contractor edits a labour item.
-- =============================================================================

CREATE TABLE public.labour_rates (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  trade       TEXT        NOT NULL,                    -- e.g. 'festő', 'burkoló'
  description TEXT        NOT NULL,                    -- human-readable label shown in superadmin
  keywords    TEXT[]      NOT NULL DEFAULT '{}',       -- match against item description (lowercase)
  unit        TEXT        NOT NULL,                    -- 'm²' | 'h' | 'db'
  rate_huf    INTEGER     NOT NULL,                    -- default Ft per unit
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.labour_rates ENABLE ROW LEVEL SECURITY;

-- Superadmin writes; authenticated users can read (for pre-fill)
CREATE POLICY "deny_all_direct_access" ON public.labour_rates
  AS RESTRICTIVE FOR ALL TO anon USING (false);

CREATE POLICY "authenticated_read" ON public.labour_rates
  FOR SELECT TO authenticated USING (is_active = true);

CREATE POLICY "superadmin_all" ON public.labour_rates
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'superadmin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'superadmin'));

CREATE INDEX labour_rates_unit_idx     ON public.labour_rates (unit);
CREATE INDEX labour_rates_trade_idx    ON public.labour_rates (trade);
CREATE INDEX labour_rates_active_idx   ON public.labour_rates (is_active) WHERE is_active = true;

-- =============================================================================
-- Seed data — 2026 Hungarian market rates, higher-end round numbers
-- =============================================================================

INSERT INTO public.labour_rates (trade, description, keywords, unit, rate_huf, sort_order) VALUES

-- Festő
('festő', 'Festés frissítés (1–2 réteg)',    ARRAY['festés','festési','frissítés','frissít'],           'm²', 2000,  10),
('festő', 'Festés teljes (3 réteg)',           ARRAY['festés','festési','teljes','3 réteg'],              'm²', 3000,  11),
('festő', 'Alapozás',                          ARRAY['alapoz','alapozás','mélyalapozó','tapadóhíd'],      'm²',  600,  12),
('festő', 'Glettelés / simítás',               ARRAY['glett','glettelés','simítás','simít'],              'm²', 2000,  13),

-- Kőműves
('kőműves', 'Vakolás',                         ARRAY['vakol','vakolás','vakolat','gipszvakol'],           'm²', 5000,  20),
('kőműves', 'Bontás munkadíj',                 ARRAY['bontás','bontási','eltávolítás','kibontás'],        'm²', 5000,  21),
('kőműves', 'Szigetelés munkadíj',             ARRAY['szigetel','szigetelés','hőszigetelés'],             'm²', 6500,  22),

-- Burkoló
('burkoló', 'Csempézés (fal)',                 ARRAY['csempéz','csempézés','fal','falicsempe'],           'm²', 13000, 30),
('burkoló', 'Burkolás / járólapozás (padló)',  ARRAY['burkol','burkolás','járólap','padlóburkolás'],      'm²', 12000, 31),
('burkoló', 'Fugázás',                         ARRAY['fugáz','fugázás','fugázóanyag'],                    'm²',  1200, 32),

-- Gipszkartonos
('gipszkartonos', 'Gipszkarton kiépítés',      ARRAY['gipszkarton','rigips','álmennyezet','előtétfal'],  'm²', 8000,  40),

-- Parkettás
('parkettás', 'Parketta / laminált fektetés',  ARRAY['parketta','laminált','vinyl','spc','fektetés'],     'm²', 5500,  50),
('parkettás', 'Parketta csiszolás + lakkozás', ARRAY['csiszol','csiszolás','lakkoz','lakkozás','olajoz'],'m²', 8000,  51),

-- Vízszerelő
('vízszerelő', 'Vízszerelés',                  ARRAY['vízszerel','vízvezeték','csőcsere','lefolyó','bekötés','csap','kanalizáció'], 'h', 12000, 60),

-- Villanyszerelő
('villanyszerelő', 'Villanyszerelés (óradíj)', ARRAY['villany','elektromos','kábel','vezeték','elosztó'],  'h', 12000, 70),
('villanyszerelő', 'Konnektor / kapcsoló beépítés', ARRAY['konnektor','kapcsoló','aljzat'],               'db', 10000, 71),

-- Fűtésszerelő
('fűtésszerelő', 'Fűtésszerelés (óradíj)',     ARRAY['fűtés','kazán','bojler','hőcserél'],                'h', 12000, 80),
('fűtésszerelő', 'Radiátor csere',             ARRAY['radiátor'],                                         'db', 40000, 81),

-- Ács / általános
('ács',       'Ajtó beépítés',                 ARRAY['ajtó','ajtóbetét'],                                 'db', 30000, 90),
('ács',       'Ablak beépítés',                ARRAY['ablak'],                                            'db', 30000, 91),
('általános', 'Általános kézi munka',          ARRAY['takarítás','hulladék','segéd','kézi','általános'],  'h',   9000, 100);
