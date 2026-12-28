/** What every new, empty offer starts with, wherever it is created from. */

/** The offer number and the contractor's default terms. */
export async function offerDefaults(admin, userId, profile) {
  const validityDays = profile.offer_validity_days ?? 30;
  // The number counts deleted offers too, so numbers are never reused
  const year = new Date().getFullYear();
  const { count } = await admin
    .from('quotes')
    .select('*', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .gte('created_at', `${year}-01-01`)
    .lt('created_at', `${year + 1}-01-01`);

  return {
    offer_number:          `${year}/${String((count || 0) + 1).padStart(3, '0')}`,
    valid_until:           new Date(Date.now() + validityDays * 86400000).toISOString().split('T')[0],
    offer_terms_text:      profile.offer_terms_text      || null,
    payment_deadline_days: profile.payment_deadline_days ?? 8,
    payment_method:        profile.payment_method        || null,
    deposit_percent:       profile.deposit_percent       ?? 0,
    warranty_months:       profile.warranty_months       ?? 0,
  };
}

const STARTER = {
  hu: { section: 'Általános tételek és költségek', items: [
    { work_description: 'Kiszállás',                          entry_type: 'transport' },
    { work_description: 'Felvonulás, terület-előkészítés',    entry_type: 'labour'    },
    { work_description: 'Anyagszállítás',                     entry_type: 'transport' },
  ]},
  en: { section: 'General Items & Costs', items: [
    { work_description: 'Travel / Site visit',                entry_type: 'transport' },
    { work_description: 'Site setup & preparation',           entry_type: 'labour'    },
    { work_description: 'Material delivery',                  entry_type: 'transport' },
  ]},
  de: { section: 'Allgemeine Posten & Kosten', items: [
    { work_description: 'Anfahrt',                            entry_type: 'transport' },
    { work_description: 'Baustelleneinrichtung, Vorbereitung',entry_type: 'labour'    },
    { work_description: 'Materiallieferung',                  entry_type: 'transport' },
  ]},
};

/** A first section with the lines most jobs need, in the user's language. */
export async function addStarterSection(admin, quoteId, userId, profile) {
  const userLocale = profile.locale || 'hu';
  const sectionI18n = STARTER[userLocale] || STARTER.hu;

  const { data: defaultSection } = await admin.from('quote_sections').insert([{
    quote_id:        quoteId,
    name:            sectionI18n.section,
    sort_order:      0,
    created_by:      userId,
    created_by_name: profile.display_name || null,
  }]).select('id').single();

  if (defaultSection) {
    const placeholders = sectionI18n.items;
    for (const item of placeholders) {
      await admin.from('quote_entries').insert([{
        quote_id:         quoteId,
        section_id:       defaultSection.id,
        user_id:          userId,
        entry_type:       item.entry_type,
        work_description: item.work_description,
        amount_huf:       0,
        notes:            '',
      }]);
    }
  }
}
