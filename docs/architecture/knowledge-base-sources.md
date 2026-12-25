# Knowledge Base — Source Documents

Documents collected for `knowledge_base`, by the source key used in `dc-embed.mjs`. Which of them are ingested in a given database is not recorded in the repo. Overview of search and pipeline: [knowledge and pricing DB](knowledge-and-pricing-db.md).

---

## `knauf` → `knowledgebasis/1_Knauf/`

Downloaded via Firecrawl + `dc-download.mjs` from the Knauf Hungary download centre (Cloudflare-protected).

**Download centre:** https://www.knauf.com/hu-HU/tools/download-center

**Manually added:**
| File | URL |
|---|---|
| `Knauf_MP75L_belteri_gipszvakolat_alkalmazastechnika.pdf` | https://tuzep.hofstadter.hu/tartalom/dokumentum/kn/au/knauf-mp-75-l-belteri-gipszvakolat-muszaki-leiras_1.pdf |

---

## `mapei` → `knowledgebasis/2_Mapei/`

Downloaded via Firecrawl from https://www.mapei.com/hu/hu/

**Manually added system guides:**
| File | URL |
|---|---|
| `Mapei_utmutato_epitoipari_rendszerek_kivalasztasahoz_2017.pdf` | https://treadvoltools.hu/pdf/mapei_utmutato_az_epitoipari_rendszerek_kivalasztasahoz_2017.pdf |
| `Mapei_burkolas_laikus_kiadvany.pdf` | https://www.lambda.hu/laravel-filemanager/files/1/M%C3%A1rk%C3%A1k/Mapei/katalogus/Mapei%20burkol%C3%A1s_mapei_burkolas_laikus_kiadvany.pdf |
| `Mapei_hidegburgolas_rendszerutmutato.pdf` | https://furdoeskonyha.hu/wp-content/uploads/2024/09/Mapei.pdf |
| `Mapei_katalogus_hidegburkolat_furdoszoba.pdf` | https://www.monathco.hu/monathco/Assets/publicportal/pdf/termekek/hidegburkolatok_furdoszoba/mapei-katalogus.pdf |
| `Mapei_segedanyagok_medenceepiteshez_viznyomasallo_szigeteles.pdf` | http://www.meszarosestarsa.hu/wp-content/uploads/mapei_segedanyagok_medenceepiteshez.pdf |

---

## `mapei-solutions` → `knowledgebasis/2_Mapei/solutions/`

Scraped HTML layer-system pages from https://www.mapei.com/hu/hu/ — rétegrendek (layer systems).

---

## `rigips` → `knowledgebasis/3_Rigips/`

Downloaded via custom `rigips-download.mjs` from https://www.rigips.hu/muszaki-adatlapok and related listing pages.

**Manually added:**
| File | URL |
|---|---|
| `Rigips_kivitelezoi_kezikonyv_2023.pdf` (444pp) | https://www.rigips.hu/dokumentumok/kiadvany/kivitelezoi-kezikonyv-2023-1.pdf |

---

## `baumit` → `knowledgebasis/4_Baumit/`

| File | URL |
|---|---|
| `Baumit_homlokzati_hoszigetelo_rendszerek.pdf` | https://baumit.hu/files/hu/brochure/pdf/Baumit_homlokzati_hoszigetelo_rendszerek_A4_3_WEB_281_29.pdf |

---

## `weber` → `knowledgebasis/4_Weber/`

Downloaded via `weber-download.mjs` (paginates `?page=1..N` on the Weber TDS filter, downloads via curl with Referer header — Node.js https gets Cloudflare 403 on this domain).

**Referer required:** `https://www.hu.weber/search-document/product_datasheet_type/termekadatlap-24`

**TDS filter URL:** https://www.hu.weber/search-document/product_datasheet_type/termekadatlap-24

**Manually added application guides + MÉVSZ guidelines:**
| File | URL |
|---|---|
| `Alkalmazastechnika_utmutato_weber_ETICS.pdf` (44pp) | https://www.hu.weber/files/hu/2019-06/Alkalmazastechnika_%C3%BAtmutat%C3%B3_web.pdf?cb=8ae97337 |
| `webertherm_TILE_tiled_ETICS.pdf` (16pp) | https://www.hu.weber/files/hu/2024-01/webertherm_TILE_0.pdf |
| `MEVESZ_THR_kivitelezesi_utmutato.pdf` (77pp) | https://www.hu.weber/files/hu/2019-06/M%C3%89VSZ_THR_kivitelez%C3%A9s.pdf?cb=eb57f20a |
| `MEVESZ_THR_muszaki_iranyelv.pdf` (20pp) | https://www.hu.weber/files/hu/2019-06/M%C3%89VSZ_THR_ir%C3%A1nyelv.pdf?cb=2326b8b9 |
| `MEVESZ_hidegburgolas_iranyelv.pdf` (42pp) | https://www.hu.weber/files/hu/2019-06/M%C3%89VSZ_hidegburkol%C3%A1s_ir%C3%A1nyelv.pdf?cb=c764394f |
| `MEVESZ_muszaki_iranyelv_fuzet_2019.pdf` (77pp) | https://mevsz.org/wp-content/uploads/mevsz-fuzet-2019.pdf |

---

## `teka` → `knowledgebasis/5_TEKA/`

Hungarian national building code, ÉMI technical guidelines, regional chamber guides.

| File | URL |
|---|---|
| `TEKA_280_2024_hatályos_2026.pdf` (116pp) | https://mek.hu/FILES/CONT/48722/1_tka_mod_clean_jellssel_20250828_s_20260114_s_0227_hataly.pdf |
| `MEK_OTEK_TEKA_osszehasonlitas.pdf` (83pp) | https://mek.hu/FILES/CONT/48230/2.pdf |
| `EMI_Esztrich_padozatok_iranyelv_2023.pdf` (62pp) | https://www.emi.hu/EMI/web.nsf/Pub/8GJ4SQ/$FILE/Esztrich_padozatok_iranyelv_20230126.pdf |
| `EMI_Ipari_padlok_tervezesi_kivitelezesi_szabalyai.pdf` (70pp) | https://www.emi.hu/EMI/web.nsf/Pub/JDTUDE/$FILE/Ipari_padlok_tervezesi_es_kivitelezesi_szabalyai.pdf |
| `EMI_Epitesugyi_muszaki_adattar_iranyelv_2025.pdf` (21pp) | https://emi.hu/emi/web.nsf/Pub/M7KIPQ/$FILE/epitsugyi_muszaki_adattar_iranyelv_20251112.pdf |
| `BKMMK_hoszigeteles_hoatbocsatasi_tenyezo_TEKA.pdf` (124pp) | https://www.bkmmk.hu/dl/dokumentumok/szakcs_16_0.pdf |

> **Note:** ÉMI server returns 405 on HEAD requests — download with `curl -sL` (GET) only.

---

## `gep` → `knowledgebasis/6_Gep/`

Building services: plumbing, heating/underfloor heating, gas, AC, heat pump, electrical, fire safety.

| File | URL |
|---|---|
| `MMK_076_epuletgepesz_FMV_ME_utmutato.pdf` (106pp) | https://mernokvagyok.hu/wp-content/uploads/2024/02/076_Szakmai_utmutato_az_epuletgepesz_fmv_es_me_szamara_106-EGT.pdf |
| `Rockwool_Teclit_hidegviz_cso_szigeteles.pdf` (34pp) | https://www.rockwool.com/siteassets/rw-hu/mszaki-informacio/prospektusok/rockwool_teclit_rendszer.pdf |
| `Pipelife_feluleti_futes_hutes_rendszer.pdf` (117pp) | https://www.pipelife.hu/content/dam/pipelife/hungary/let%C3%B6lt%C3%A9sek/%C3%A9p%C3%BCletg%C3%A9p%C3%A9szet/Pipelife%20fel%C3%BCletf%C5%B1t%C3%A9si%20%C3%A9s%20-h%C5%B1t%C3%A9si%20rendszerek.pdf |
| `Burkolastechnika_Padlo_MI01_2015_padlofutes_koord.pdf` (59pp) | https://www.burkolastechnika.org/letoltes/Padlo_MI-01_06.16.pdf |
| `MBSZ_gaz_muszaki_biztonsagi_szabalyzat.pdf` (113pp) | https://megsz.hu/megsz/images/stories/doc/gmbsz/MBSZ_MEGSZ_altal_kiegeszitve_-_nyomtathato.pdf |
| `Daikin_split_AC_telepitesi_kezikonyv_HU.pdf` (21pp) | https://www.daikin.eu/content/dam/document-library/installation-manuals/ac/split/RXC-E/FTXC-E.RXC-E_Installation%20manual_3PHU621327-4G_Hungarian.pdf |
| `Domusa_DUAL_CLIMA_hoszivattyu_muszaki_adatok.pdf` (10pp) | https://domusa.hu/wp-content/uploads/2019/01/M%C5%B1szaki-adatok-DUAL-CLIMA-h%C5%91szivatty%C3%BAhoz.pdf |
| `MEE_VET_MSZ447_villamosenergia_ellatas_kezikonyv.pdf` (131pp) | https://www.meevet.hu/kcfinder/upload/files/MEE-VET-53-182.pdf |
| `OKF_tuzvedelem_villamos_villámvedelmi_tvmi.pdf` (74pp) | https://www.katasztrofavedelem.hu/application/uploads/documents/2019-12/66910.pdf |

> **Not ingested (invalid PDF):** Rifeng heat pump — https://www.rifeng-hoszivattyu.hu/docs/Leveg%C5%91%E2%80%93viz-hoszivattyu-telepitesi-utasitas-ESTE-Credit.pdf
> **Not accessible (403):** Rehau Rautitan — https://www.rehau.com/downloads/457152/rautitan-rendszerek-f%C5%B1t%C3%A9s-%C3%A9s-v%C3%ADzszerel%C3%A9shez.pdf

---

## Other sources

`festes` (`7_Festes/`), `vakolat` (`8_Vakolat/`), `parketta` (`9_Parketta/`) and `quotes_seed` (`10_Quotes/`) are defined in `scripts/dc-embed.mjs`; their URLs were not recorded.

## Download notes per site

| Site | Notes |
|---|---|
| Knauf | Cloudflare bot management blocks headless browsers and direct download; use Firecrawl (`parsers: ['pdf']`). "Load more" pagination needs a Firecrawl agent. Some items are ZIPs: download by hand |
| Mapei | product pages link the Hungarian data sheet on `cdnmedia.mapei.com` (file prefix `1_`; `2_` safety and `3_` declaration are skipped). The URL hash cannot be guessed. CDN allows plain curl. Flipbook documents cannot be downloaded. Firecrawl free tier: about 10 requests per minute |
| Rigips | `?page=N` listings, 12 per page, direct PDF. Skip titles starting with `LEJÁRT` (expired) |
| Weber | `?page=N`; curl with a Referer header |
| EMI | HEAD returns 405; use GET |

`scripts/sources.json` drives `dc-discover.mjs` for download-centre sources.
