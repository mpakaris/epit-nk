/** An invoice issued to the client is money asked for, not money spent. */
export const isCostInvoice = inv => inv.invoice_target !== 'client';

export function calculateProjectFinancials(project, invoices = [], labourEntries = [], members = [], currentUserId = null) {
  const projectInvoices = invoices.filter(inv => inv.project_id === project.id && !inv.deleted_at);
  const costInvoices = projectInvoices.filter(isCostInvoice);
  const totalCost = costInvoices.reduce((sum, inv) => sum + Number(inv.value_huf || 0), 0);

  const projectLabour = labourEntries.filter(le => le.project_id === project.id && le.counts_as_expense !== false);
  const totalLabourValue = projectLabour.reduce((sum, le) => sum + Number(le.value_huf || 0), 0);

  // Detect contributors whose membership has since been removed.
  // Their amounts still count toward totals, so they must appear in the
  // breakdown and in memberCount — otherwise equalShare is wrong and
  // settlements don't balance.
  const knownIds = new Set(members.map(m => m.id));
  const orphanIds = [...new Set([
    ...costInvoices.map(i => i.uploaded_by),
    ...projectLabour.map(l => l.uploaded_by),
  ].filter(id => id && !knownIds.has(id)))];

  const effectiveMembers = [
    ...members,
    ...orphanIds.map(id => ({
      id,
      display_name: '(Törölt felhasználó)',
      email: null,
      role: null,
      deleted_at: new Date().toISOString(),
    })),
  ];

  const memberCount = Math.max(effectiveMembers.length, 1);
  const equalCostShare = Math.round(totalCost / memberCount);
  const equalLabourShare = Math.round(totalLabourValue / memberCount);

  const ownInvoices = currentUserId
    ? costInvoices.filter(inv => inv.uploaded_by === currentUserId)
    : [];
  const ownPaid = ownInvoices.reduce((sum, inv) => sum + Number(inv.value_huf || 0), 0);

  const ownLabour = currentUserId
    ? projectLabour.filter(le => le.uploaded_by === currentUserId)
    : [];
  const ownLabourValue = ownLabour.reduce((sum, le) => sum + Number(le.value_huf || 0), 0);

  const costBalance = ownPaid - equalCostShare;
  const labourBalance = ownLabourValue - equalLabourShare;
  const balance = costBalance + labourBalance;

  const memberBreakdown = effectiveMembers.map(m => {
    const mInvoices = costInvoices.filter(inv => inv.uploaded_by === m.id);
    const mPaid = mInvoices.reduce((sum, inv) => sum + Number(inv.value_huf || 0), 0);
    const mLabour = projectLabour.filter(le => le.uploaded_by === m.id);
    const mLabourValue = mLabour.reduce((sum, le) => sum + Number(le.value_huf || 0), 0);
    const mLabourHours = mLabour.reduce((sum, le) => sum + Number(le.hours || 0), 0);

    return {
      userId: m.id,
      displayName: m.display_name || m.email,
      role: m.role,
      deletedAt: m.deleted_at || null,
      paid: mPaid,
      costBalance: mPaid - equalCostShare,
      labourValue: mLabourValue,
      labourHours: mLabourHours,
      labourBalance: mLabourValue - equalLabourShare,
      balance: (mPaid - equalCostShare) + (mLabourValue - equalLabourShare),
      invoicesCount: mInvoices.length,
      labourCount: mLabour.length
    };
  });

  const categoryTotals = {};
  costInvoices.forEach(inv => {
    categoryTotals[inv.category] = (categoryTotals[inv.category] || 0) + Number(inv.value_huf || 0);
  });

  const creditors = memberBreakdown
    .filter(m => m.balance > 0)
    .map(m => ({ ...m, remaining: m.balance }))
    .sort((a, b) => b.remaining - a.remaining);

  const debtors = memberBreakdown
    .filter(m => m.balance < 0)
    .map(m => ({ ...m, remaining: -m.balance }))
    .sort((a, b) => b.remaining - a.remaining);

  const settlements = [];
  let ci = 0, di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const amount = Math.min(creditors[ci].remaining, debtors[di].remaining);
    if (amount > 1) {
      settlements.push({
        from: debtors[di].displayName,
        fromId: debtors[di].userId,
        to: creditors[ci].displayName,
        toId: creditors[ci].userId,
        amount: Math.round(amount)
      });
    }
    creditors[ci].remaining -= amount;
    debtors[di].remaining -= amount;
    if (creditors[ci].remaining <= 1) ci++;
    if (debtors[di].remaining <= 1) di++;
  }

  return {
    totalCost,
    equalCostShare,
    equalShare: equalCostShare,
    ownPaid,
    costBalance,
    totalLabourValue,
    equalLabourShare,
    ownLabourValue,
    labourBalance,
    balance,
    projectInvoices,
    costInvoices,
    projectLabour,
    memberCount,
    memberBreakdown,
    categoryTotals,
    settlements
  };
}
