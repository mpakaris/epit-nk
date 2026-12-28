/** What the send dialog ticks: the terms this offer is set to attach. */
export const defaultTerms = (quote, hasProfilePdf) => ({
  profileTerms: hasProfilePdf && quote?.attach_profile_terms !== false,
  fileIds: (quote?.terms_attachments || []).filter(a => a.attached !== false).map(a => a.id),
});
