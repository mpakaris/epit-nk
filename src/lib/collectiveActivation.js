/** True when the /api/auth/profile response shows this collective as paid and active. */
export function isCollectiveActive(profileResponse, collectiveId) {
  // `collectives` sits next to `profile` in that response, not inside it.
  const found = (profileResponse?.collectives || []).find(c => c.collective_id === collectiveId);
  return found?.status === 'active';
}
