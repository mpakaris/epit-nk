export const STATUS_LABEL = {
  active: 'Aktív', scheduled_cancel: 'Lemondás ütemezve',
  canceled: 'Lemondva', expired: 'Lejárt',
  paused: 'Szüneteltetett', past_due: 'Késedelmes',
};

export const LIFECYCLE_BADGE = {
  not_activated: { bg: '#FFF4CD', color: '#B45309', label: 'Nem aktivált' },
  frozen:        { bg: '#FDECEC', color: '#B71C1C', label: 'Felfüggesztett' },
  active:        { bg: '#E7F4EC', color: '#14532D', label: 'Aktív' },
};
