/** Next.js calls this for every server error that no route caught. */
export async function onRequestError(error, request, context) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { alertOwner } = await import('@/lib/alertOwner');
  // routePath is the template ("/precheck/[token]"), so no token or id leaves the server
  await alertOwner(context.routePath, { method: request.method, error });
}
