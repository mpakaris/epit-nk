/** What to tell the user when a cancel left a team subscription running; null when all is well. */
export function teamCancelWarning(data, t) {
  if (data?.failed_collectives?.length) {
    return t('teamCancelFailed', { names: data.failed_collectives.map(c => c.name).join(', ') });
  }
  return data?.teams_unchecked ? t('teamCancelUnchecked') : null;
}
