# Knowledge Base — Trades & Topics Coverage

Living document. Update whenever a new source is ingested.
Run `node scripts/dc-status.mjs` for document counts.

---

## How to read this table

Each **topic** (trade task) can be backed by multiple documents — this is a 1-to-many relationship.
The goal is **at least 1 document per topic**. More is better: a product sheet + a system catalogue + a technical drawing for the same topic gives the LLM three angles to answer from.

| Column | Meaning |
|---|---|
| **Trade** | The building trade this topic belongs to |
| **Topic** | Specific task/subtopic within the trade |
| **Status** | ✅ covered (≥1 doc) · ⚠️ partial (1 doc, needs more) · ❌ missing (0 docs) |
| **Source** | Manufacturer / document provider |
| **Doc type** | product-data-sheet · catalogue · technical-drawing |
| **Example doc** | One representative document (there may be more in the DB) |

---

## Coverage table

### 🧱 Szárazépítés — Drywall / Drylining

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Válaszfalrendszerek (W11) | ✅ | Knauf | catalogue | Knauf_W11_Katalógus |
| Válaszfalrendszerek (W61-W62) | ✅ | Knauf | catalogue | Knauf_W61-W62_Katalógus |
| Álmennyezet D11 szerelt | ✅ | Knauf | catalogue | D11_szerelt_álmennyezet_katalógus |
| Álmennyezet D13 önhordó | ✅ | Knauf | catalogue | D13_önhordó_álmennyezet_katalógus |
| Tetőtérbeépítés D61 | ✅ | Knauf | catalogue | Knauf_D61_tetőtérbeépítési_rendszer_katalógus |
| Gipszkarton lemezek (GKB, GKF, GKBI) | ✅ | Knauf | product-data-sheet | K7108_DSP-Normal-gipszkarton-A-GKB |
| Tűzvédelmi gipszkarton (DF, DFH2) | ✅ | Knauf | product-data-sheet | K7120_DSP-Tuzvedelmi-gipszkarton-DF |
| Impregnált gipszkarton (H2, GKBI) | ✅ | Knauf | product-data-sheet | K7126_DSP-Impregnalt-gipszkarton-H2 |
| Silentboard / akusztika | ✅ | Knauf | product-data-sheet | K717-Silentboard-DFR |
| Fireboard | ✅ | Knauf | catalogue | Fireboard_Katalógus |
| Vidin gipszrostlemez | ✅ | Knauf | catalogue | Knauf_Vidin_Gipszrost_Lemezek_Katalógus |
| Safeboard (sugárzásvédelem) | ✅ | Knauf | product-data-sheet | K762-Safeboard-GKF |
| Csomóponti rajzok — falak | ✅ | Knauf | technical-drawing | K-H-* series (10+ drawings) |
| Csomóponti rajzok — padlófödém | ✅ | Knauf | technical-drawing | K-KÖF-* series (6 drawings) |
| Csomóponti rajzok — lábazat | ✅ | Knauf | technical-drawing | K-L-* series (10 drawings) |
| Csomóponti rajzok — lapostető | ✅ | Knauf | technical-drawing | K-LT-* series (12 drawings) |
| Csomóponti rajzok — magastető | ✅ | Knauf | technical-drawing | K-MT-* series (10 drawings) |
| Drywall accessories (screws, track) | ❌ | — | — | — |

### 🏠 Hőszigetelés — Thermal Insulation

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Kőzetgyapot — homlokzat (AIRwall) | ✅ | Knauf | product-data-sheet | AIRwall_v6 |
| Kőzetgyapot — fagyapot (Heraklith C) | ✅ | Knauf | product-data-sheet | Heraklith_C_v5 |
| Kőzetgyapot — fagyapot (Heraklith A2) | ✅ | Knauf | product-data-sheet | heraklith-a2-c |
| Kőzetgyapot — AGRO | ✅ | Knauf | product-data-sheet | heraklith-a2-agro |
| Kőzetgyapot lemezek (FKD, FKL, FPL) | ✅ | Knauf | product-data-sheet | fkd / fkl / fpl series |
| Kőzetgyapot — DDP sorozat | ✅ | Knauf | product-data-sheet | ddp-2 / ddp-max / ddp-x |
| Üveggyapot — Unifit sorozat | ✅ | Knauf | product-data-sheet | unifit-032 through unifit-037 |
| Üveggyapot — Naturoll | ✅ | Knauf | product-data-sheet | naturoll-pro / NatuRoll_Pro_v4 |
| Üveggyapot — MPN, MPS, MPE | ✅ | Knauf | product-data-sheet | MPN / mps / mpe |
| Fújható üveggyapot (Supafil) | ✅ | Knauf | product-data-sheet | supafil-frame / supafil-loft-45 |
| Fújható üveggyapot — csomóponti rajzok | ✅ | Knauf | technical-drawing | T_1.* / H_1.* / F_1.* series |
| Lépéshangszigetelés (PTN, PTE, PTS) | ✅ | Knauf | product-data-sheet | PTN / pts / pte |
| SMARTroof tetőszigetelés | ✅ | Knauf | product-data-sheet | smartroof-base / smartroof-top |
| SMARTwall | ✅ | Knauf | product-data-sheet | SMARTwall_N_C1_N_C2_v4 |
| Tektalan tetőlemez | ✅ | Knauf | product-data-sheet | TEKTALAN_A2-SmartTec_v5 |
| Venti Pro szellőző elem | ✅ | Knauf | product-data-sheet | venti-pro |
| ETICS rendszer — részletes műszaki adatok | ⚠️ | Knauf | catalogue | ETICS_kiadvány |
| ETICS rendszer — Baumit teljes rendszer | ❌ | Baumit | — | — |
| Lábazati hőszigetelés csomóponti rajzok | ✅ | Knauf | technical-drawing | Ü-L-* / K-L-* / F-L-* series |
| Pincefödém csomóponti rajzok | ✅ | Knauf | technical-drawing | K-PIF-* / F-PIF-* series |
| Padlásfödém csomóponti rajzok | ✅ | Knauf | technical-drawing | K-PAF-* / Ü-PAF-* series |

### 🏔️ Tetőfedés — Roofing

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Magastető rétegrend + csomópontok | ✅ | Knauf | technical-drawing | K-MT-* / Ü-MT-* / F-MT-* series |
| Magastető felújítás | ✅ | Knauf | technical-drawing | T_1.* series |
| Hideg tető / légrés | ✅ | Knauf | technical-drawing | T_2.* series |
| Lapostető csomópontok | ✅ | Knauf | technical-drawing | K-LT-* series |
| Rooftop rendszer | ✅ | Knauf | catalogue | Rooftop_Katalógus |
| SMARTroof komplett rendszer | ✅ | Knauf | product-data-sheet | smartroof-* series |
| Zöldtető | ✅ | Knauf | technical-drawing | K-LT-5_Egyenes_rétegrendű_zöldtető |
| Tetőfedő anyagok (cserép, lemez) | ❌ | — | — | — |
| Tetőablak beépítés | ❌ | — | — | — |

### 🏗️ Homlokzat — Facade

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Aquapanel szerelt homlokzati falrendszer | ✅ | Knauf | catalogue | Aquapanel_szerelt_homlokzati_falrendszerek_Katalógus |
| Aquapanel szerelt külső falrendszer | ✅ | Knauf | catalogue | Aquapanel_szerelt_külső_falrendszerek_Katalógus |
| Nyílászáró beépítés homlokzatnál | ✅ | Knauf | technical-drawing | K-H-* / Ü-H-* series |
| Homlokzatburkolat váltás tűzgátló sávval | ✅ | Knauf | technical-drawing | Ü-H-3 |
| ETICS vakolat rendszer (Baumit) | ❌ | Baumit | — | — |
| Homlokzati festék és alapozó | ❌ | — | — | — |
| Attika kialakítás | ✅ | Knauf | technical-drawing | K-LT-6/7/8 / Ü-LT-* series |

### 🪣 Belső vakolat — Interior Plastering

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Rotband gipszvakolat | ✅ | Knauf | catalogue | Rotband_beltéri_gipszvakolat_Katalógus |
| Goldband Finish glett | ✅ | Knauf | catalogue | Goldband_Finish_Katalógus |
| Wandspachtel | ✅ | Knauf | catalogue/product | Wandspachtel_Katalógus |
| Uniflott fugázó | ✅ | Knauf | product-data-sheet | Knauf-467-Uniflott_0611 |
| JetFiller gépi glett | ✅ | Knauf | product-data-sheet | JetFiller-0611H |
| K1 Gelbband ragasztó | ✅ | Knauf | product-data-sheet | K1 / Knauf-477-K1-Grunband |
| Betokontakt alapozó | ✅ | Knauf | catalogue | Betokontakt_Katalógus |
| Grundiermittel mélyalapozó | ✅ | Knauf | catalogue | Grundiermittel_Katalógus |
| MP75 gépi vakolat | ✅ | Knauf | catalogue | Knauf-MP75-vakolatok-alkalmazastechnika |
| Vermiplaster | ✅ | Knauf | catalogue | Knauf-Vermiplaster-2111_HU |
| Külső vakolat — Baumit rendszer | ❌ | Baumit | — | — |
| Gépi vakolás technológia (részletes) | ⚠️ | Knauf | catalogue | Knauf-MP75 (partial) |

### 🧹 Padló — Flooring

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| GIFAfloor emelt padló (FHB, LEP, NEO) | ✅ | Knauf | product-data-sheet | K841-GIFAfloor-FHB / K841L-GIFAfloor-LEP |
| Lépéshangszigetelő lemezek | ✅ | Knauf | product-data-sheet | PTN / PTE / PTS |
| Padlórétegrend csomópontok | ✅ | Knauf | technical-drawing | K-KÖF-* / Ü-KÖF-* series |
| Esztrich / önterülő aljzat | ❌ | Baumit/Mapei | — | — |
| Csemperagasztó | ❌ | Mapei | — | — |
| Padlólap fugázó | ❌ | Mapei | — | — |
| Parketta aljzat | ❌ | — | — | — |

### 🔇 Akusztika — Acoustics

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Akusztikus álmennyezet (Cleaneo) | ✅ | Knauf | catalogue | Cleaneo_akusztikus_álmennyezetek_Katalógus |
| Akusztika katalógus | ✅ | Knauf | catalogue | Knauf_akusztika_Katalógus |
| DS/AMF THERMATEX mennyezetlapok | ✅ | Knauf | product-data-sheet | DS_AMF_THERMATEX-* series (12 products) |
| Armstrong mennyezetlapok | ✅ | Knauf | product-data-sheet | DS_Armstrong_* series (8 products) |
| Knauf Ceiling Solutions lemezek | ✅ | Knauf | product-data-sheet | DS_Knauf-Ceiling-Solutions_* series |
| Silentboard hangszigetelő gipszkarton | ✅ | Knauf | product-data-sheet | K717-Silentboard-DFR |
| Fal akusztika (Decibel sorozat) | ✅ | Knauf | product-data-sheet | decibel / decibel-plus |
| Lépészaj szint számítás | ❌ | — | — | — |

### 🔥 Tűzvédelem — Fire Protection

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Tűzvédelmi gipszkarton rendszerek | ✅ | Knauf | catalogue | Knauf_Tűzvédelem |
| Fireboard tűzálló lemez | ✅ | Knauf | catalogue | Fireboard_Katalógus |
| Safeboard sugárzásvédelem | ✅ | Knauf | product-data-sheet | K762-Safeboard-GKF |
| Tűzgátló sáv kialakítása homlokzatnál | ✅ | Knauf | technical-drawing | K-H-3 / K-H-4 |
| Tűzszakaszhatár magastetőnél | ✅ | Knauf | technical-drawing | K-MT-9 / K-MT-10 |
| Tűzgátló fugázó / tömítő anyag | ❌ | — | — | — |

### 🧰 Kőműves munka — Masonry

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Falazás technológia | ❌ | Baumit/Mapei | — | — |
| Falazóblokk (tégla, ytong, porotherm) | ❌ | — | — | — |
| Kőzetgyapot — fagyapot (tömítés) | ✅ | Knauf | product-data-sheet | Heraklith_C |
| Cement vakolat alap | ❌ | Baumit | — | — |
| Ragasztóhabarcs | ❌ | Mapei/Baumit | — | — |
| Lábazati vízszigetelés | ⚠️ | Knauf | technical-drawing | Ü-L / K-L series (layer refs) |

### 🚰 Vízszigetelés — Waterproofing

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Fläechendicht kenőszigetetelés | ✅ | Knauf | catalogue | Fläechendicht_Katalógus |
| Aquapanel nedves helyiségek | ✅ | Knauf | catalogue | Aquapanel_Belső_falak_és_álmennyezetek_Katalógus |
| Lábazati vízszigetelés (rétegrend) | ✅ | Knauf | technical-drawing | Ü-L-1 (Alápincézett lábazat) |
| Lapostető vízszigetelés | ⚠️ | Knauf | technical-drawing | K-LT series (layer refs only) |
| Mapei vízszigetelő rendszer | ❌ | Mapei | — | — |

### 🏊 Csempe / Burkolat — Tiling

| Topic | Status | Source | Doc type | Example doc |
|---|---|---|---|---|
| Aquapanel aljzat nedves helyiséghez | ✅ | Knauf | catalogue | Aquapanel_Cement_Board_Indoor |
| Csemperagasztó | ❌ | Mapei | — | — |
| Fugázó anyag | ❌ | Mapei | — | — |
| Burkolat alatti vízszigetelés | ❌ | Mapei | — | — |
| Padlóburkolat rétegrend | ❌ | — | — | — |

---

## Coverage gaps — priority list

Sources to ingest next, by impact:

| Priority | Source | Why | Est. docs |
|---|---|---|---|
| 🔴 1 | **Baumit HU** | ETICS, exterior plaster, masonry mortars — huge gap | ~200 |
| 🔴 2 | **Mapei HU** | Tiles, waterproofing, adhesives, grouts — completely missing | ~180 |
| 🟡 3 | **Weber (Saint-Gobain) HU** | Exterior renders, floor screeds | ~100 |
| 🟡 4 | **Rockwool HU** | Alternative to Knauf insulation, industrial applications | ~150 |
| 🟢 5 | **Isover HU** | Glass wool (Saint-Gobain) — overlap with Knauf but different products | ~80 |
| 🟢 6 | **Schöck / Halfen** | Thermal bridges, structural connections | ~40 |

## Trades with zero or near-zero coverage

| Trade | Status | Key sources needed |
|---|---|---|
| Festés (Painting) | ❌ 0% | Caparol, Daw, Poli-Farbe |
| Vízvezeték (Plumbing) | ❌ 0% | Viega, Rehau, Giacomini |
| Villanyszerelés (Electrical) | ❌ 0% | ABB, Legrand, Schneider |
| Tetőfedő anyagok (Roof coverings) | ❌ 0% | Bramac, Tondach, Lindab |
| Nyílászárók (Windows/Doors) | ❌ 0% | Reynaers, Schüco, local HU suppliers |
| Állványzat (Scaffolding) | ❌ 0% | — |
| Beton / Zsaluzat (Formwork) | ❌ 0% | Peri, Doka |
| Csempe / Burkolat (Tiling) | ❌ 0% | Mapei, Rako, Tubadzin |
| Kőműves munka (Masonry) | ⚠️ 10% | Baumit, Wienerberger, Xella |
