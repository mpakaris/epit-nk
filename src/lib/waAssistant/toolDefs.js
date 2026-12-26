export const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'create_survey',
      description: 'Új felmérés (survey) létrehozása. Használd ha a felhasználó új felmérést akar indítani.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'A felmérés neve' },
          location: { type: 'string', description: 'Helyszín / cím (opcionális)' },
        },
        required: ['title'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_room',
      description: 'Helyiség/terület hozzáadása egy felméréshez. Használd ha a felhasználó méretet ad meg.',
      parameters: {
        type: 'object',
        properties: {
          survey_id:    { type: 'string' },
          name:         { type: 'string', description: 'Helyiség neve pl. Konyha, Fürdőszoba' },
          width_m:      { type: 'number' },
          length_m:     { type: 'number' },
          height_m:     { type: 'number', description: 'Belmagasság méterben (opcionális)' },
          window_count: { type: 'integer', description: 'Ablakok száma (alapértelmezett: 0)' },
          door_count:   { type: 'integer', description: 'Ajtók száma (alapértelmezett: 0)' },
          description:  { type: 'string', description: 'Megjegyzés a helyiséghez (opcionális)' },
        },
        required: ['survey_id', 'name', 'width_m', 'length_m'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_room',
      description: 'Meglévő helyiség adatainak módosítása — megjegyzés hozzáadása/szerkesztése, méretek javítása, ajtó/ablak szám módosítása.',
      parameters: {
        type: 'object',
        properties: {
          survey_id:    { type: 'string' },
          room_name:    { type: 'string', description: 'A módosítandó helyiség neve (kis/nagybetű érzéketlen)' },
          description:  { type: 'string', description: 'Új megjegyzés szövege' },
          width_m:      { type: 'number' },
          length_m:     { type: 'number' },
          height_m:     { type: 'number' },
          window_count: { type: 'integer' },
          door_count:   { type: 'integer' },
        },
        required: ['survey_id', 'room_name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_survey',
      description: 'Felmérés nevének vagy helyszínének módosítása. NEM törölhető a felmérés — csak szerkeszthető.',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string' },
          title:     { type: 'string', description: 'Új felmérés neve (opcionális)' },
          location:  { type: 'string', description: 'Új helyszín / cím (opcionális)' },
        },
        required: ['survey_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'append_survey_note',
      description: 'Megjegyzés hozzáfűzése a felmérés egészéhez (nem írja felül a meglévőt — időbélyeggel fűzi hozzá).',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string' },
          note:      { type: 'string', description: 'A hozzáfűzendő megjegyzés szövege' },
        },
        required: ['survey_id', 'note'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'append_room_note',
      description: 'Megjegyzés hozzáfűzése egy helyiséghez (nem írja felül a meglévőt — időbélyeggel fűzi hozzá).',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string' },
          room_name: { type: 'string' },
          note:      { type: 'string', description: 'A hozzáfűzendő megjegyzés szövege' },
        },
        required: ['survey_id', 'room_name', 'note'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_survey_client',
      description: 'Ügyfél hozzárendelése egy felméréshez név alapján. Megkeresi az ügyfelet a felhasználó ügyféllistájában.',
      parameters: {
        type: 'object',
        properties: {
          survey_id:   { type: 'string' },
          client_name: { type: 'string', description: 'Az ügyfél neve (részleges egyezés is elfogadott)' },
        },
        required: ['survey_id', 'client_name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'attach_media',
      description: 'Fotó, videó, alaprajz vagy dokumentum csatolása felméréshez vagy projekthez. Csak akkor hívd meg, ha az üzenetben valóban van média URL.',
      parameters: {
        type: 'object',
        properties: {
          target:       { type: 'string', enum: ['survey', 'project'], description: 'Hova kerüljön' },
          target_id:    { type: 'string', description: 'Felmérés vagy projekt ID' },
          room_name:    { type: 'string', description: 'Specifikus helyiség neve (opcionális, felméréshez)' },
          media_subtype: {
            type: 'string',
            enum: ['photo', 'layout'],
            description: 'photo = helyiség fotó; layout = alaprajz / floor plan. Alapértelmezett: photo.',
          },
        },
        required: ['target', 'target_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'log_labour',
      description: 'Munkaidő rögzítése egy projekten.',
      parameters: {
        type: 'object',
        properties: {
          project_id:  { type: 'string' },
          hours:       { type: 'number' },
          labour_type: { type: 'string', description: 'Munka típusa pl. burkolás, festés, kőműves' },
          hourly_rate: { type: 'number', description: 'Órabér Ft-ban (opcionális)' },
          work_date:   { type: 'string', description: 'Dátum YYYY-MM-DD formátumban, null = mai nap' },
        },
        required: ['project_id', 'hours', 'labour_type'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'log_expense',
      description: 'Számla/kiadás rögzítése egy projekten.',
      parameters: {
        type: 'object',
        properties: {
          project_id:  { type: 'string' },
          amount_huf:  { type: 'number', description: 'Összeg forintban' },
          description: { type: 'string', description: 'Leírás pl. csempe, festék' },
          category:    { type: 'string', enum: ['Anyag', 'Szerszám/Eszköz', 'Szállítás', 'Engedély/Hatóság', 'Egyéb'] },
        },
        required: ['project_id', 'amount_huf', 'description', 'category'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_costs',
      description: 'Projekt költségeinek lekérdezése.',
      parameters: {
        type: 'object',
        properties: {
          project_id: { type: 'string' },
        },
        required: ['project_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_context',
      description: 'Rögzíti az aktuális munkakontextust (melyik dokumentumban / melyik helyiségben dolgozik a felhasználó). Hívd meg minden felmérés/projekt/helyiség művelet után, hogy a következő üzenetekben ne kelljen újra megkérdezni.',
      parameters: {
        type: 'object',
        properties: {
          document_id:   { type: 'string', description: 'Felmérés vagy projekt ID' },
          document_type: { type: 'string', enum: ['survey', 'project'], description: 'Dokumentum típusa' },
          document_name: { type: 'string', description: 'Dokumentum neve (megjelenítéshez)' },
          area:          { type: 'string', description: 'Helyiség / terület neve (opcionális)' },
          area_id:       { type: 'string', description: 'Helyiség / survey_entry ID (opcionális)' },
        },
        required: ['document_id', 'document_type', 'document_name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_active_survey',
      description: 'Aktív felmérés beállítása a munkamenetben. Hívd meg mindig új felmérés létrehozása után, vagy ha a felhasználó felmérést vált.',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string' },
        },
        required: ['survey_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_media',
      description: 'Visszaküldi a felmérés egy helyiségéhez (vagy az egész felméréshez) csatolt fotókat / alaprajzokat a felhasználónak WhatsAppon keresztül.',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string' },
          room_name: { type: 'string', description: 'Helyiség neve (opcionális — ha nincs megadva, az összes felmérés-szintű médiát küldi)' },
        },
        required: ['survey_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_active_project',
      description: 'Aktív projekt beállítása a munkamenetben.',
      parameters: {
        type: 'object',
        properties: {
          project_id: { type: 'string' },
        },
        required: ['project_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_entry_items',
      description: 'Tételek (munkafázisok) generálása egy felmérés helyiségéhez AI segítségével a megjegyzés és méretek alapján. Hívd meg, ha a felhasználó tételeket akar generálni egy helyiséghez.',
      parameters: {
        type: 'object',
        properties: {
          survey_id: { type: 'string', description: 'Felmérés ID' },
          room_name: { type: 'string', description: 'Helyiség neve (részleges egyezés is elfogadott)' },
        },
        required: ['survey_id', 'room_name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'upsert_catalogue_item',
      description: 'Tétel hozzáadása vagy frissítése az árkatalógusban hangüzenetből vagy szöveges bevitelből. Ha az adott nevű tétel már létezik, frissíti. Kezelje a magyar számos szavakat (pl. "nyolcezerötszáz" → 8500).',
      parameters: {
        type: 'object',
        properties: {
          name:         { type: 'string', description: 'Tétel neve pl. "Csempe rakás"' },
          unit:         { type: 'string', description: 'Mértékegység pl. "m²", "db", "fm", "óra"' },
          trade:        { type: 'string', description: 'Szakma / kategória (opcionális) pl. "burkoló", "festő"' },
          labour_price: { type: 'number', description: 'Munkadíj Ft/egység (opcionális)' },
          materials: {
            type: 'array',
            description: 'Anyaglista (opcionális)',
            items: {
              type: 'object',
              properties: {
                name:         { type: 'string' },
                qty_per_unit: { type: 'number' },
                unit:         { type: 'string' },
              },
              required: ['name', 'qty_per_unit', 'unit'],
              additionalProperties: false,
            },
          },
          notes: { type: 'string', description: 'Megjegyzés (opcionális)' },
        },
        required: ['name', 'unit'],
        additionalProperties: false,
      },
    },
  },
];
