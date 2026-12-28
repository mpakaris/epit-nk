/**
 * Translated names for the audit actions that can appear in a project's history.
 * Some routes log a code, older ones an English sentence; anything else falls back to
 * a generic "Change", so raw text never reaches the screen.
 */
const KEYS = {
  'project.created': 'histActionProjectCreated',
  'project.edited': 'histActionProjectEdited',
  'project.deleted': 'histActionProjectDeleted',
  'project.status_changed': 'histActionProjectStatusChanged',
  'project.members_updated': 'histActionProjectMembersUpdated',
  'room.created': 'histActionRoomCreated',
  'room.edited': 'histActionRoomEdited',
  'room.deleted': 'histActionRoomDeleted',
  'invoice.added': 'histActionInvoiceAdded',
  'invoice.edited': 'histActionInvoiceEdited',
  'invoice.deleted': 'histActionInvoiceDeleted',
  'invoice.approved': 'histActionInvoiceApproved',
  'invoice.marked_paid': 'histActionInvoicePaid',
  'invoice.marked_unpaid': 'histActionInvoiceUnpaid',
  'invoice.sent_to_client': 'histActionClientInvoiceSent',
  'invoice.portal_shown': 'histActionInvoicePortalShown',
  'invoice.portal_hidden': 'histActionInvoicePortalHidden',
  'invoice.created': 'histActionClientInvoiceCreated',
  'invoice.sent': 'histActionClientInvoiceSent',
  'labour.added': 'histActionLabourAdded',
  'labour.edited': 'histActionLabourEdited',
  'labour.deleted': 'histActionLabourDeleted',
  'diary.created': 'histActionDiaryCreated',
  'payment.created': 'histActionPaymentCreated',
  'Invoice splits saved': 'histActionSplitSaved',
  'Payment item updated': 'histActionPaymentUpdated',
  'Payment item deleted': 'histActionPaymentDeleted',
  'Payment item marked paid': 'histActionPaymentPaid',
  'Payment item marked rejected': 'histActionPaymentRejected',
  'Napló bejegyzés törölve': 'histActionDiaryDeleted',
};

export function projectHistoryLabels(history, t) {
  return Object.fromEntries((history || []).map(h => [h.action, t(KEYS[h.action] || 'histActionOther')]));
}
