import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'superadmin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const apiKey = process.env.OPEN_AI_OCR_KEY;
  if (!apiKey) return Response.json({ error: 'OpenAI key not configured' }, { status: 500 });

  const { query, doc_type, match_count = 12 } = await request.json();
  if (!query?.trim()) return Response.json({ error: 'query required' }, { status: 400 });

  // ── Step 1: embed the query ───────────────────────────────────────────────
  const embedRes = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'text-embedding-3-small', input: query.trim(), dimensions: 512 }),
  });
  if (!embedRes.ok) return Response.json({ error: 'Embedding failed' }, { status: 502 });
  const { data: [{ embedding }] } = await embedRes.json();

  // ── Step 2: global retrieval + diversity cap ──────────────────────────────
  //
  // Architecture:
  //   • Single global search (no per-source filter). Now that ef_search=400
  //     is set in the SQL function, all sources get a fair look regardless of
  //     size. Per-source filtering was a workaround for the broken index.
  //   • SQL ranks by (distance / weight), so procedural guides score slightly
  //     higher than product TDS for the same raw similarity (vocabulary bridge).
  //     Max weight is 1.2 — genuine relevance still wins.
  //   • JS diversity cap prevents any one source or document from flooding
  //     the context window. Max 4 chunks per source, max 2 per document.
  //   • No keyword routing: Hungarian inflection makes it fragile and the
  //     global search handles intent semantically.
  //
  // Pool size scales with match_count so callers requesting more context get
  // a proportionally larger candidate set before the diversity cap.

  const POOL       = Math.max(50, match_count * 5);
  const CAP_SOURCE = 4;
  const CAP_DOC    = 2;

  const { data: pool, error } = await admin.rpc('knowledge_base_search', {
    query_embedding: embedding,
    match_count:     POOL,
    filter_source:   null,
    filter_doc_type: doc_type || null,
  });

  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Apply diversity cap
  const countBySource = {};
  const countByDoc    = {};
  const chunks = [];

  for (const chunk of (pool || [])) {
    const srcCount = countBySource[chunk.source] ?? 0;
    const docBase  = chunk.document_name.replace(/\s+\(\d+\/\d+\)$/, '');
    const docKey   = `${chunk.source}:${docBase}`;
    const docCount = countByDoc[docKey] ?? 0;

    if (srcCount < CAP_SOURCE && docCount < CAP_DOC) {
      chunks.push(chunk);
      countBySource[chunk.source] = srcCount + 1;
      countByDoc[docKey]          = docCount + 1;
    }
    if (chunks.length >= match_count) break;
  }

  if (!chunks.length) return Response.json({ answer: 'No relevant documents found.', sources: [] });

  // ── Step 3: generate answer from retrieved context ────────────────────────
  const context = chunks
    .map((c, i) => `[${i + 1}] ${c.document_name}\n${c.content}`)
    .join('\n\n---\n\n');

  const systemPrompt = `You are an expert in Hungarian construction practice and building technology.
Answer the user's construction question using the technical documents provided as your knowledge source.
These documents include installation guides, technical specifications, and product data sheets from multiple manufacturers.

Rules:
- Describe the PROCEDURE: steps, sequence, dimensions, quantities, drying times, tools — the how, not the what brand
- Do NOT name specific product brands (Knauf, Rigips, Mapei, etc.) or model names (Uniflott, Rimano, Glasroc, etc.)
- Use generic technical terms instead: "gipszkarton lap", "gipszhabarcs", "fugázóanyag", "acél C-profil", "glettelőanyag"
- If the documents show different valid approaches, describe each as an option
- Back up your answer with specific numbers from the documents (thicknesses, spacings, cure times, load ratings)
- If the documents don't cover the question, say so and suggest what type of specialist to consult
- Detect the language of the question and reply strictly in that language
- Be concise but complete — numbered steps and bullet points are welcome`;

  const gptRes = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Question: ${query}\n\nRelevant technical documents from the knowledge base:\n\n${context}` },
      ],
      max_tokens: 800,
      temperature: 0.2,
    }),
  });
  if (!gptRes.ok) return Response.json({ error: 'Generation failed' }, { status: 502 });
  const gptData = await gptRes.json();
  const answer  = gptData.choices[0].message.content;

  return Response.json({
    answer,
    sources: chunks.map(c => ({
      id:            c.id,
      document_name: c.document_name,
      doc_type:      c.doc_type,
      similarity:    c.similarity,
      snippet:       c.content?.slice(0, 300),
    })),
  });
}
