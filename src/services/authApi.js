import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { PRIVACY_CONSENT, PRIVACY_VERSION } from '../data/legal';

const requireSupabase = () => {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para usar la autenticación.");
  }
  return supabase;
};

export const mapSupabaseUser = (user) => {
  if (!user) return { role: "guest", userName: "", email: "" };

  const role = user.app_metadata?.role === "admin" ? "admin" : "client";
  const userName = user.user_metadata?.full_name?.trim() || user.email?.split("@")[0] || "Cuenta";

  return { id: user.id, role, userName, email: user.email || "" };
};

// Supabase answers in English; these are the messages a client may see, by error code.
const messages = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Todavía no confirmas tu correo. Abre el enlace que te enviamos o pide uno nuevo.',
  user_already_exists: 'Ya existe una cuenta con este correo. Inicia sesión o recupera tu contraseña.',
  email_exists: 'Ya existe una cuenta con este correo. Inicia sesión o recupera tu contraseña.',
  weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres y mezcla letras y números.',
  same_password: 'La nueva contraseña debe ser distinta de la anterior.',
  email_address_invalid: 'Revisa el correo: no parece una dirección válida.',
  validation_failed: 'Revisa los datos escritos.',
  signup_disabled: 'El registro de cuentas está cerrado por ahora.',
  over_email_send_rate_limit: 'Ya enviamos varios correos a esta dirección. Espera unos minutos e inténtalo de nuevo.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.',
  otp_expired: 'El enlace venció o ya se usó. Pide uno nuevo.',
  session_not_found: 'Tu sesión terminó. Pide un enlace nuevo.',
  reauthentication_needed: 'Por seguridad, pide un enlace nuevo para cambiar la contraseña.',
};

export const authErrorMessage = (error) => {
  if (!error) return '';
  if (messages[error.code]) return messages[error.code];
  if (error.status === 429) return messages.over_request_rate_limit;
  if (/failed to fetch|network/i.test(error.message || '')) return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
  // Our own messages are already in Spanish; anything else from Supabase gets a general one.
  return error.name === 'Error' && error.message ? error.message : 'No se pudo completar. Inténtalo de nuevo en unos minutos.';
};

const fail = (error) => { throw Object.assign(new Error(authErrorMessage(error)), { code: error.code }); };
const authUrl = (path) => `${window.location.origin}${path}`;

export const signIn = async (email, password) => {
  const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) fail(error);
  return data.user;
};

export const signUp = async (name, email, password, privacyAccepted = false) => {
  if (privacyAccepted !== true) throw new Error('La autorización de datos personales es necesaria para registrar la cuenta.');
  const { data, error } = await requireSupabase().auth.signUp({
    email,
    password,
    options: { data: { full_name: name, privacy_consent: { accepted: true, version: PRIVACY_VERSION, text: PRIVACY_CONSENT, recorded_at: new Date().toISOString(), source: 'web-registration' } }, emailRedirectTo: authUrl('/auth?confirmado=1') },
  });
  if (error) fail(error);
  return data;
};

export const signOut = async () => {
  const { error } = await requireSupabase().auth.signOut();
  if (error) throw error;
};

export const getAccessToken = async () => {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error) throw error;
  return data.session?.access_token;
};

/** Sends the confirmation email again to an account that has not confirmed it. */
export const resendConfirmation = async (email) => {
  const { error } = await requireSupabase().auth.resend({ type: 'signup', email, options: { emailRedirectTo: authUrl('/auth?confirmado=1') } });
  if (error) fail(error);
};

/** Sends the link to choose a new password. Supabase answers the same whether or not the account exists. */
export const requestPasswordReset = async (email) => {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: authUrl('/auth/nueva-contrasena') });
  if (error) fail(error);
};

/** Saves a new password for the session opened by the recovery link. */
export const updatePassword = async (password) => {
  const { data, error } = await requireSupabase().auth.updateUser({ password });
  if (error) fail(error);
  return data.user;
};
