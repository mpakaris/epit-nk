
-- Patch: regenerated failed templates 26 + 40
DO $$
DECLARE
  t26 UUID;
  t40 UUID;
BEGIN


  INSERT INTO templates (is_platform, trade, trade_i18n, name, name_i18n, description, section_names, sort_order)
    VALUES (true, 'általános', '{"hu":"Általános","en":"General","de":"Allgemein"}'::jsonb, 'Teljes fürdőszoba felújítás', '{"hu":"Teljes fürdőszoba felújítás","en":"Complete Bathroom Renovation","de":"Komplette Badezimmer Renovierung"}'::jsonb, 'Komplett fürdőszoba felújítás több szakmával. Bontás: csempék, csövek, berendezések elbontása, törmelék konténer. Vizes alapszerelés burkolás előtt: víz és csatorna kiállások, nyomáspróba. Gipszkarton + vízszigetelés. Burkolás. Szerelvényezés burkolás után: sarokszelepek, WC, mosdó, zuhany/kád, bojler, csaptelepek.', NULL, 40)
    RETURNING id INTO t40;
  INSERT INTO template_entries
    (template_id, sort_order, name, name_i18n, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section)
    VALUES
    (t40, 1, 'Csempe bontás', '{"hu":"Csempe bontás","en":"Tile demolition","de":"Fliesenabbruch"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'bontas'),
    (t40, 2, 'Csövek bontás', '{"hu":"Csövek bontás","en":"Pipe demolition","de":"Rohrabbruch"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'bontas'),
    (t40, 3, 'Berendezések bontása', '{"hu":"Berendezések bontása","en":"Equipment demolition","de":"Geräteabbruch"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'bontas'),
    (t40, 4, 'Törmelék konténer', '{"hu":"Törmelék konténer","en":"Debris container","de":"Abfallcontainer"}'::jsonb, 'material', 'db', 'fixed', 0, NULL, 'bontas'),
    (t40, 101, 'Terület védelme', '{"hu":"Terület védelme","en":"Area protection","de":"Bereichsschutz"}'::jsonb, 'other', 'm2', 'fixed', 0, NULL, 'terulet_elokezes'),
    (t40, 102, 'Logisztika', '{"hu":"Logisztika","en":"Logistics","de":"Logistik"}'::jsonb, 'other', 'óra', 'fixed', 0, NULL, 'terulet_elokezes'),
    (t40, 201, 'Aljzat csiszolás', '{"hu":"Aljzat csiszolás","en":"Floor grinding","de":"Bodenbearbeitung"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'aljzat_elokezes'),
    (t40, 202, 'Aljzat alapozás', '{"hu":"Aljzat alapozás","en":"Floor priming","de":"Bodenversiegelung"}'::jsonb, 'material', 'm2', 'fixed', 0, NULL, 'aljzat_elokezes'),
    (t40, 203, 'Vízszigetelés', '{"hu":"Vízszigetelés","en":"Waterproofing","de":"Wasserdichtung"}'::jsonb, 'material', 'm2', 'fixed', 0, NULL, 'aljzat_elokezes'),
    (t40, 204, 'Aljzat kiegyenlítés', '{"hu":"Aljzat kiegyenlítés","en":"Floor leveling","de":"Bodenebene"}'::jsonb, 'material', 'm2', 'fixed', 0, NULL, 'aljzat_elokezes'),
    (t40, 301, 'Gipszkarton szerelés', '{"hu":"Gipszkarton szerelés","en":"Drywall installation","de":"Trockenbauinstallation"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 302, 'Gipszkarton anyag', '{"hu":"Gipszkarton anyag","en":"Drywall material","de":"Trockenbaumaterial"}'::jsonb, 'material', 'm2', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 303, 'Burkolás', '{"hu":"Burkolás","en":"Tiling","de":"Fliesenlegen"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 304, 'Burkoló anyag', '{"hu":"Burkoló anyag","en":"Tiling material","de":"Fliesenmaterial"}'::jsonb, 'material', 'm2', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 305, 'Szerelvényezés', '{"hu":"Szerelvényezés","en":"Fitting installation","de":"Armatureninstallation"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 306, 'Szerelvények', '{"hu":"Szerelvények","en":"Fittings","de":"Armaturen"}'::jsonb, 'material', 'db', 'fixed', 0, NULL, 'fo_munka'),
    (t40, 401, 'Törmelék elszállítás', '{"hu":"Törmelék elszállítás","en":"Debris removal","de":"Abfallentsorgung"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'takaritas'),
    (t40, 402, 'Takarítás', '{"hu":"Takarítás","en":"Cleaning","de":"Reinigung"}'::jsonb, 'labour', 'óra', 'fixed', 0, NULL, 'takaritas'),
    (t40, 501, 'Átadás', '{"hu":"Átadás","en":"Handover","de":"Übergabe"}'::jsonb, 'other', 'db', 'fixed', 0, NULL, 'befejezas'),
    (t40, 502, 'Dokumentáció', '{"hu":"Dokumentáció","en":"Documentation","de":"Dokumentation"}'::jsonb, 'other', 'db', 'fixed', 0, NULL, 'befejezas');

END $$;

-- Patch: template 26 Hoszigeteles
DO $$
DECLARE t26 UUID;
BEGIN
  INSERT INTO templates (is_platform, trade, trade_i18n, name, name_i18n, description, section_names, sort_order) VALUES (true, 'kőműves', '{"hu":"Kőműves","en":"Mason / Plasterer","de":"Maurer / Putzer"}'::jsonb, 'Hőszigetelés – homlokzat EPS', '{"hu":"Hőszigetelés – homlokzat EPS","en":"Facade Insulation – EPS","de":"Fassadendämmung – EPS"}'::jsonb, 'Homlokzati ETICS hőszigetelés EPS táblával, dübellel, hálóágyazással, nemesvakolattal, lábazati XPS szigeteléssel', NULL, 26) RETURNING id INTO t26;
  INSERT INTO template_entries (template_id, sort_order, name, name_i18n, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section) VALUES
    (t26, 1, 'Régi szigetelés eltávolítása', '{"hu":"Régi szigetelés eltávolítása","en":"Régi szigetelés eltávolítása","de":"Régi szigetelés eltávolítása"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'bontas'),
    (t26, 2, 'Hulladék elszállítása', '{"hu":"Hulladék elszállítása","en":"Hulladék elszállítása","de":"Hulladék elszállítása"}'::jsonb, 'labour', 'm3', 'fixed', 5, NULL, 'bontas'),
    (t26, 101, 'Felszín előkészítése', '{"hu":"Felszín előkészítése","en":"Felszín előkészítése","de":"Felszín előkészítése"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'terulet_elokezes'),
    (t26, 102, 'Alapozó anyag', '{"hu":"Alapozó anyag","en":"Alapozó anyag","de":"Alapozó anyag"}'::jsonb, 'material', 'l', 'fixed', 5, NULL, 'terulet_elokezes'),
    (t26, 201, 'Aljzat kiegyenlítése', '{"hu":"Aljzat kiegyenlítése","en":"Aljzat kiegyenlítése","de":"Aljzat kiegyenlítése"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'aljzat_elokezes'),
    (t26, 202, 'Kiegyenlítő anyag', '{"hu":"Kiegyenlítő anyag","en":"Kiegyenlítő anyag","de":"Kiegyenlítő anyag"}'::jsonb, 'material', 'kg', 'fixed', 20, NULL, 'aljzat_elokezes'),
    (t26, 301, 'EPS táblák felhelyezése', '{"hu":"EPS táblák felhelyezése","en":"EPS táblák felhelyezése","de":"EPS táblák felhelyezése"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'fo_munka'),
    (t26, 302, 'EPS táblák', '{"hu":"EPS táblák","en":"EPS táblák","de":"EPS táblák"}'::jsonb, 'material', 'm2', 'fixed', 10, NULL, 'fo_munka'),
    (t26, 303, 'Hálóágyazás', '{"hu":"Hálóágyazás","en":"Hálóágyazás","de":"Hálóágyazás"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'fo_munka'),
    (t26, 304, 'Háló', '{"hu":"Háló","en":"Háló","de":"Háló"}'::jsonb, 'material', 'm2', 'fixed', 10, NULL, 'fo_munka'),
    (t26, 305, 'Nemesvakolat felhordása', '{"hu":"Nemesvakolat felhordása","en":"Nemesvakolat felhordása","de":"Nemesvakolat felhordása"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'fo_munka'),
    (t26, 306, 'Nemesvakolat', '{"hu":"Nemesvakolat","en":"Nemesvakolat","de":"Nemesvakolat"}'::jsonb, 'material', 'kg', 'fixed', 20, NULL, 'fo_munka'),
    (t26, 401, 'Munkaterület takarítása', '{"hu":"Munkaterület takarítása","en":"Munkaterület takarítása","de":"Munkaterület takarítása"}'::jsonb, 'labour', 'm2', 'fixed', 10, NULL, 'takaritas'),
    (t26, 501, 'Utolsó ellenőrzés', '{"hu":"Utolsó ellenőrzés","en":"Utolsó ellenőrzés","de":"Utolsó ellenőrzés"}'::jsonb, 'labour', 'db', 'fixed', 1, NULL, 'befejezas');
END $$;
