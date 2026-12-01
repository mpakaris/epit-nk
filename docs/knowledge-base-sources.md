# Knowledge Base — Source Documents

All PDFs ingested into `knowledge_base` (Supabase). Organised by source key used in `dc-embed.mjs` and the RAG search route.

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

## Pipeline scripts

| Script | Purpose |
|---|---|
| `scripts/dc-discover.mjs` | Builds URL manifests for download centres |
| `scripts/dc-download.mjs` | Downloads PDFs via Firecrawl (Cloudflare-protected sources) |
| `scripts/dc-extract-local.mjs` | Extracts text from local PDFs using pdfplumber (Python) |
| `scripts/dc-embed.mjs` | Chunks, embeds (OpenAI text-embedding-3-small, 512d), upserts to Supabase |
| `scripts/rigips-download.mjs` | Custom Rigips downloader (paginates listing pages, direct HTTPS download) |
| `scripts/weber-download.mjs` | Custom Weber downloader (paginates `?page=N`, curl with Referer for Cloudflare) |

## Adding a new source

1. Download PDFs to `knowledgebasis/<N>_Name/PDF/`
2. Add `sourcename: 'N_Name'` to `KB_FOLDERS` in both `dc-extract-local.mjs` and `dc-embed.mjs`
3. Add `'sourcename'` to `SOURCES` in `src/app/api/knowledge-base/search/route.js`
4. Run `node scripts/dc-extract-local.mjs sourcename --skip-existing` (only new PDFs; omit flag to re-extract all)
5. Run `node scripts/dc-embed.mjs sourcename`
6. Add source URLs to this file

---

## Known issues & ops notes

### HNSW ef_search — the most common cause of bad retrieval quality

**Symptom:** a source returns zero results for a query even though it has relevant content, or answers are generic/wrong-source.

**Root cause:** pgvector's HNSW index default `ef_search=40` means only 40 global candidates are examined before the `WHERE source=X` filter is applied. With 8 sources and ~3,700 chunks, any source whose content isn't in the global top-40 for a given query returns nothing.

**Fix (migration 173):** `knowledge_base_search` is defined as `VOLATILE` and runs `SET LOCAL hnsw.ef_search = 400` before the query. This was confirmed to fix mapei returning zero results for waterproofing queries.

**Watch out for:** if the function is ever recreated as `STABLE`, `SET LOCAL` silently fails and ef_search reverts to 40. The function **must stay `VOLATILE`**.

### Source balance

The search route fetches `Math.ceil(match_count / SOURCES.length)` per source. With `match_count=12` and 8 sources that's 2 chunks per source — very few. If a topic requires depth from one source (e.g. ETICS needs 5+ Weber chunks), increase `match_count` in the request body or raise the default in `route.js`.

### Large multi-topic PDFs

The 268-page Mapei catalogue and 196-page system guide produce 6,000-char chunks that mix multiple product categories. Embeddings for these chunks are diluted across topics, reducing retrieval precision. If Mapei retrieval quality degrades, consider re-chunking those specific PDFs at 3,000 chars.
