import { getPublicPreCheck } from '@/lib/publicPreCheck';

// Public — no auth. Resolves a pre-check token for the client-facing stepper.
export async function GET(request, { params }) {
  const { token } = await params;
  const { data, error, status } = await getPublicPreCheck(token);
  return error ? Response.json({ error }, { status }) : Response.json(data);
}
