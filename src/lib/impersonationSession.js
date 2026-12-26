import { createClient } from '@supabase/supabase-js';

/** An anon client that keeps its session to itself: nothing reaches the browser's cookies. */
export const detachedClient = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
);
