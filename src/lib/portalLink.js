/** The client portal is one page for all clients; the email prefills its sign-in. */
export function portalLink(origin, email) {
  return `${origin}/portal${email ? `?email=${encodeURIComponent(email)}` : ''}`;
}

/** What the contractor opens to see the client's view; the sign-in link would email a code to the client. */
export function portalPreviewLink(email) {
  return `/portal/dashboard?as=${encodeURIComponent(email)}`;
}
