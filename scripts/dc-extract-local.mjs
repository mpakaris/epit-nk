/**
 * dc-extract-local — extract text + tables from local PDFs using pdfplumber
 *
 * Uses Python pdfplumber (better quality than pdfjs: preserves tables,
 * multi-column layout, special characters). Saves .md files directly into
 * the knowledgebasis/{source}/ folder. Always overwrites existing files.
 *
 * Usage:
 *   node scripts/dc-extract-local.mjs knauf          process 1_Knauf/PDF/
 *   node scripts/dc-extract-local.mjs --all          process all sources
 *   node scripts/dc-extract-local.mjs knauf --limit 5
 */

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname, basename, extname } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dir  = dirname(fileURLToPath(import.meta.url));
const KB_ROOT    = resolve(__dir, '../knowledgebasis');
const KB_FOLDERS = { knauf: '1_Knauf', mapei: '2_Mapei', rigips: '3_Rigips', baumit: '4_Baumit', weber: '4_Weber', teka: '5_TEKA', gep: '6_Gep', festes: '7_Festes', vakolat: '8_Vakolat', parketta: '9_Parketta', quotes_seed: '10_Quotes' };

const PYTHON_SCRIPT = `
import sys, json, pdfplumber, io

path = sys.argv[1]

def table_to_md(table):
    if not table or not table[0]:
        return ''
    rows = []
    header = ['**' + (str(c) if c else '') + '**' for c in table[0]]
    rows.append('| ' + ' | '.join(header) + ' |')
    rows.append('| ' + ' | '.join(['---'] * len(table[0])) + ' |')
    for row in table[1:]:
        rows.append('| ' + ' | '.join(str(c) if c else '' for c in row) + ' |')
    return '\\n'.join(rows)

try:
    with pdfplumber.open(path) as pdf:
        pages_out = []
        for page in pdf.pages:
            parts = []
            text = page.extract_text()
            if text:
                parts.append(text.strip())
            tables = page.extract_tables()
            for table in tables:
                md = table_to_md(table)
                if md:
                    parts.append(md)
            pages_out.append('\\n\\n'.join(parts))
        result = {
            'pages': len(pdf.pages),
            'text': '\\n\\n---\\n\\n'.join(pages_out)
        }
    print(json.dumps(result))
except Exception as e:
    print(json.dumps({'pages': 0, 'text': '', 'error': str(e)}))
`;

function extractWithPdfplumber(pdfPath) {
  return new Promise((resolve, reject) => {
    const py = spawn('python3', ['-c', PYTHON_SCRIPT, pdfPath]);
    let out = '', err = '';
    py.stdout.on('data', d => { out += d; });
    py.stderr.on('data', d => { err += d; });
    py.on('close', () => {
      try {
        const result = JSON.parse(out.trim());
        if (result.error) reject(new Error(result.error));
        else resolve(result);
      } catch {
        reject(new Error(err.slice(0, 200) || 'parse error'));
      }
    });
  });
}

function sanitize(name) {
  return name.replace(/[/\\:*?"<>|]/g, '-').replace(/\s+/g, '_');
}

async function extractSource(sourceKey, limit = Infinity) {
  const folder = KB_FOLDERS[sourceKey];
  if (!folder) { console.error(`Unknown source: ${sourceKey}`); return; }

  const pdfDir = resolve(KB_ROOT, folder, 'PDF');
  const mdDir  = resolve(KB_ROOT, folder); // MD files go directly in 1_Knauf/

  if (!existsSync(pdfDir)) {
    console.error(`PDF folder not found: ${pdfDir}`);
    return;
  }

  const skipExisting = args.includes('--skip-existing');

  const files = readdirSync(pdfDir)
    .filter(f => /\.pdf$/i.test(f) && !f.startsWith('._'))
    .sort();

  const filtered = skipExisting
    ? files.filter(f => !existsSync(resolve(mdDir, `${sanitize(basename(f, extname(f)))}.md`)))
    : files;

  const toProcess = filtered.slice(0, limit);

  console.log(`\n${'─'.repeat(60)}`);
  console.log(`Source:  ${sourceKey}`);
  console.log(`PDFs:    ${files.length}  →  processing: ${toProcess.length}${skipExisting ? ` (${files.length - filtered.length} skipped, .md exists)` : ''}`);
  console.log(`Output:  ${mdDir}`);
  console.log();

  let done = 0, errors = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const filename = toProcess[i];
    const name     = basename(filename, extname(filename));
    const mdPath   = resolve(mdDir, `${sanitize(name)}.md`);

    process.stdout.write(`  [${i+1}/${toProcess.length}] ${name.slice(0, 55).padEnd(55)} `);

    try {
      const { pages, text } = await extractWithPdfplumber(resolve(pdfDir, filename));

      if (!text?.trim()) {
        console.log('⚠ no text (scanned image PDF)');
        errors++;
        continue;
      }

      const md = [
        `# ${name}`,
        ``,
        `**Source:** ${sourceKey}`,
        `**Pages:** ${pages}`,
        `**File:** ${filename}`,
        ``,
        `---`,
        ``,
        // strip null bytes and lone surrogates that break JSON serialization
        text.trim().replace(/\x00/g, '').replace(/[\uD800-\uDFFF]/g, ''),
      ].join('\n');

      writeFileSync(mdPath, md);
      done++;
      console.log(`✓  ${pages}p  ${text.length} chars`);
    } catch (err) {
      console.log(`✗  ${err.message.slice(0, 70)}`);
      errors++;
    }
  }

  console.log(`\nDone: ${done} extracted, ${errors} errors`);
}

// ── main ──────────────────────────────────────────────────────────────────────
const args  = process.argv.slice(2);
const all   = args.includes('--all');
const limit = (() => { const i = args.indexOf('--limit'); return i !== -1 ? (parseInt(args[i+1]) || Infinity) : Infinity; })();
const keys  = args.filter(a => !a.startsWith('--') && isNaN(Number(a)));

if (all) {
  for (const key of Object.keys(KB_FOLDERS)) await extractSource(key, limit);
} else if (keys.length > 0) {
  for (const key of keys) await extractSource(key, limit);
} else {
  console.log('Usage:');
  console.log('  node scripts/dc-extract-local.mjs knauf');
  console.log('  node scripts/dc-extract-local.mjs --all');
  console.log('  node scripts/dc-extract-local.mjs knauf --limit 5');
  console.log('  node scripts/dc-extract-local.mjs knauf --skip-existing   (only new PDFs)');
}
