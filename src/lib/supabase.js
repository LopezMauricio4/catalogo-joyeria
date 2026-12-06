import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// What an email link brought back (confirmation, recovery or an expired link), read before the
// client consumes the address: Supabase puts it in the hash, e.g. #error_code=otp_expired.
const readRedirect = () => {
  if (typeof window === 'undefined' || !window.location.hash.includes('=')) return {};
  const params = new URLSearchParams(window.location.hash.slice(1));
  return { type: params.get('type') || '', errorCode: params.get('error_code') || (params.get('error') ? 'error' : '') };
};
export const authRedirect = readRedirect();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;