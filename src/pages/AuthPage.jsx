import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useToast } from "../hooks/useToast";
import { authErrorMessage, mapSupabaseUser, requestPasswordReset, resendConfirmation, signIn, signUp } from "../services/authApi";
import { authRedirect, isSupabaseConfigured } from "../lib/supabase";
import { PRIVACY_CONSENT, PRIVACY_PATH } from '../data/legal';

// useToast requiere <ToastProvider> envolviendo App.jsx.
// Si aún no lo agregaste, esto no rompe la página, solo no muestra el toast.
const useSafeToast = () => {
  try {
    return useToast();
  } catch {
    return { showToast: () => {} };
  }
};

const AuthPage = ({ onLogin, user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useSafeToast();
  const query = new URLSearchParams(location.search);
  const mode = ['register', 'recuperar'].includes(query.get('mode')) ? query.get('mode') : 'login';
  const setMode = next => { setError(''); setNotice(''); navigate({ pathname:'/auth', search:next === 'login' ? '' : `?mode=${next}` }, { replace:true }); };
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  // An email link that expired or was already used comes back here with an error code.
  const [error, setError] = useState(() => authRedirect.errorCode ? authErrorMessage({ code: authRedirect.errorCode === 'error' ? 'otp_expired' : authRedirect.errorCode }) : "");
  // The address that can ask for the confirmation email again, and a pause between sends.
  const [resendEmail, setResendEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return undefined;
    const timer = setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const resend = async () => {
    if (!resendEmail || cooldown) return;
    setError(""); setNotice("");
    try {
      await resendConfirmation(resendEmail);
      setNotice(`Te enviamos otro correo de confirmación a ${resendEmail}. Revisa también la carpeta de spam.`);
      setCooldown(60);
    } catch (resendError) { setError(resendError.message); }
  };
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSubmitting(true);

    try {
      const email = form.email.trim().toLowerCase();
      if (mode === "recuperar") {
        if (!email) throw new Error("Ingresa el correo de tu cuenta.");
        await requestPasswordReset(email);
        setNotice(`Si hay una cuenta con ${email}, te llegará un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.`);
        return;
      }
      if (!email || !form.password.trim()) throw new Error("Ingresa tu correo y contraseña.");

      if (mode === "register") {
        if (!privacyAccepted) throw new Error('Autoriza el tratamiento de datos para crear tu cuenta.');
        if (!form.name.trim()) throw new Error("Ingresa tu nombre completo.");
        if (form.password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
        if (form.password !== form.confirmPassword) throw new Error("Las contraseñas no coinciden.");

        const { session, user: registeredUser } = await signUp(form.name.trim(), email, form.password, privacyAccepted);
        if (!session) {
          setMode("login");
          setNotice(`Te enviamos un correo a ${email}. Abre el enlace para confirmar tu cuenta y luego inicia sesión.`);
          setResendEmail(email);
          showToast("Revisa tu correo para confirmar la cuenta.", "success");
          return;
        }

        const nextUser = mapSupabaseUser(registeredUser);
        onLogin(nextUser);
        showToast(`Bienvenida, ${nextUser.userName}`, "success");
        navigate("/");
        return;
      }

      const signedInUser = await signIn(email, form.password);
      const nextUser = mapSupabaseUser(signedInUser);
      onLogin(nextUser);
      showToast(`Bienvenida de nuevo, ${nextUser.userName}`, "success");
      navigate(nextUser.role === "admin" ? "/admin/productos" : "/");
    } catch (submitError) {
      setError(submitError.message || "No se pudo completar la autenticación.");
      if (submitError.code === "email_not_confirmed") setResendEmail(form.email.trim().toLowerCase());
    } finally {
      setIsSubmitting(false);
    }
  };

  if (user && user.role !== "guest" && location.pathname === "/auth") {
    // The confirmation link lands here already signed in.
    const confirmed = query.get("confirmado") === "1";
    return (
      <main className="mx-auto max-w-5xl px-6 py-16 text-center">
        <p className="luxury-eyebrow">{confirmed ? "Correo confirmado" : "Cuenta activa"}</p>
        <h1 className="mt-4 text-4xl font-light text-ink-soft">
          {confirmed ? `Listo, ${user.userName}: tu correo quedó confirmado` : `Ya has iniciado sesión como ${user.userName}`}
        </h1>
        <Link to="/" className="luxury-btn luxury-btn-primary mt-6">
          Volver al inicio
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <div className="rounded-card-lg border border-line bg-white p-6 shadow-sm md:p-10">
        <div className="mb-8 flex justify-center gap-3">
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => setMode("login")}
            className={`inline-flex min-h-12 items-center rounded-pill px-5 text-sm font-medium transition ${
              mode === "login" ? "bg-forest-900 text-white" : "border border-line bg-ivory-soft text-ink-muted"
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => setMode("register")}
            className={`inline-flex min-h-12 items-center rounded-pill px-5 text-sm font-medium transition ${
              mode === "register" ? "bg-forest-900 text-white" : "border border-line bg-ivory-soft text-ink-muted"
            }`}
          >
            Registrarse
          </button>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div className="rounded-3xl bg-ivory p-6">
            <h1 className="text-4xl font-light text-ink-soft">
              {mode === "login" ? "Inicia sesión" : mode === "register" ? "Crea tu cuenta" : "Recupera tu contraseña"}
            </h1>
            <p className="mt-4 text-base leading-7 text-ink-muted">
              {mode === "login"
                ? "Consulta piezas, guarda tu experiencia y accede a tu perfil de cliente."
                : mode === "register"
                  ? "Crear una cuenta es opcional. Puedes consultar el catálogo y comprar por WhatsApp sin registrarte."
                  : "Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!isSupabaseConfigured && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">El acceso a cuentas estará disponible pronto.</p>}
            {notice && <p role="status" className="rounded-xl bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
            {resendEmail && mode === "login" && <button type="button" onClick={resend} disabled={cooldown > 0} className="auth-text-button">{cooldown ? `Reenviar correo de confirmación (en ${cooldown} s)` : "Reenviar correo de confirmación"}</button>}
            {mode === "register" && (
              <label className="block text-sm text-ink-muted">
                Nombre completo
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  className="mt-2 w-full rounded-2xl border border-line bg-ivory-soft px-4 py-3 text-ink-soft outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20"
                  placeholder="Tu nombre"
                />
              </label>
            )}

            <label className="block text-sm text-ink-muted">
              Correo electrónico
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                value={form.email}
                onChange={handleChange}
                className="mt-2 w-full rounded-2xl border border-line bg-ivory-soft px-4 py-3 text-ink-soft outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20"
                placeholder="tucorreo@mail.com"
              />
            </label>

            {mode !== "recuperar" && <>
            <label className="block text-sm text-ink-muted">
              Contraseña
              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  value={form.password}
                  onChange={handleChange}
                  className="w-full rounded-2xl border border-line bg-ivory-soft px-4 py-3 pr-11 text-ink-soft outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((show) => !show)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="auth-eye-button"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            {mode === "login" && <button type="button" className="auth-text-button" onClick={() => setMode("recuperar")}>¿Olvidaste tu contraseña?</button>}
            </>}

            {mode === "register" && (
              <label className="block text-sm text-ink-muted">
                Confirmar contraseña
                <input
                  type={showPassword ? "text" : "password"}
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  className="mt-2 w-full rounded-2xl border border-line bg-ivory-soft px-4 py-3 text-ink-soft outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20"
                  placeholder="Repite tu contraseña"
                />
              </label>
            )}

            {mode === 'register' && <label className="privacy-consent"><input required type="checkbox" checked={privacyAccepted} onChange={event => setPrivacyAccepted(event.target.checked)} /><span>{PRIVACY_CONSENT} <Link to={PRIVACY_PATH} target="_blank" rel="noopener noreferrer">Leer política de datos</Link>.</span></label>}
            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !isSupabaseConfigured}
              className="luxury-btn luxury-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Iniciar sesión" : mode === "register" ? "Crear cuenta" : "Enviar enlace"}
            </button>
            {mode === "recuperar" && <button type="button" className="auth-text-button" onClick={() => setMode("login")}>Volver a iniciar sesión</button>}
          </form>
        </div>
      </div>
    </main>
  );
};

export default AuthPage;
