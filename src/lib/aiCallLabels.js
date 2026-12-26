// What each kind of AI call was for, in words. An unlisted kind shows its own name.
const LABELS = {
  agent: 'WhatsApp assistant',
  intent: 'WhatsApp: understanding a message',
  classify_image: 'WhatsApp: sorting a photo',
  transcribe: 'Voice to text',
  invoice_ocr: 'Reading an invoice',
  generate_quote_entries: 'Offer: suggesting items',
  parse_quote_entry: 'Offer: reading a typed line',
  quote_structured_extraction: 'Uploaded offer: reading it',
  quote_upload_embed: 'Uploaded offer: indexing',
  generate_templates_from_quotes: 'Templates from uploaded offers',
  ai_template_generate: 'Template: writing it',
  embed_template: 'Template: indexing',
  pre_check_generate_questions: 'Pre-check: writing questions',
  fill_entry: 'Survey: filling in a work item',
  generate_items: 'Survey: suggesting items',
  analyze_layout: 'Survey: reading a floor plan',
  fill_property: 'Survey: filling in property data',
  work_program_context: 'Work plan: looking up context',
  format_notes: 'Tidying up notes',
  product_match: 'Prices: matching products',
  product_search_embed: 'Prices: product search',
  kb_context_embed: 'Prices: knowledge lookup',
  prompt_screen: 'Safety check of typed text',
};

export const aiCallLabel = (type) => LABELS[type] || type || 'Unknown';
