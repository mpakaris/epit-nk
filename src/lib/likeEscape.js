/** For .ilike() on an exact value such as an email address: `_` and `%` must not act as wildcards. */
export const likeEscape = value => String(value ?? '').replace(/[\\%_]/g, '\\$&');
