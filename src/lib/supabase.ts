import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const hasSupabaseConfig = Boolean(url && key);

export const supabase: SupabaseClient = createClient(
  url || 'http://localhost:54321',
  key || 'public-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'pedro-workout-auth',
    },
  },
);

export const PHOTO_BUCKET = 'exercise-photos';

/** Marca local de sessão válida para permitir abrir o app offline. */
export const AUTH_FLAG_KEY = 'pedro-workout-authed';
