import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useToast } from "../hooks/useToast";
import { authErrorMessage, updatePassword } from "../services/authApi";
import { authRedirect } from "../lib/supabase";

const inputClass = "mt-2 w-full rounded-2xl border border-line bg-ivory-soft px-4 py-3 text-ink-soft outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/20";

/** Where the password recovery link lands: the link opens a session, and here the client picks a new password. */
export default function NewPasswordPage({ user }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signedIn = user && user.role !== "guest";

  if (!signedIn) {
    const expired = authRedirect.errorCode ? authErrorMessage({ code: authRedirect.errorCode === "error" ? "otp_expired" : authRedirect.errorCode }) : "Este enlace venció o ya se usó.";
    return <main className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="text-4xl font-light text-ink-soft">No pudimos abrir el enlace</h1>
      <p className="mt-4 text-base leading-7 text-ink-muted">{expired} Los enlaces para cambiar la contraseña sirven una sola vez y por poco tiempo.</p>
      <Link to="/auth?mode=recuperar" className="luxury-btn luxury-btn-primary mt-6">Pedir un enlace nuevo</Link>
    </main>;
  }

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (form.password.length < 8) { setError("La contraseña debe tener al menos 8 caracteres."); return; }
    if (form.password !== form.confirmPassword) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true);
    try {
      await updatePassword(form.password);
      showToast("Tu contraseña quedó actualizada.", "success");
      navigate(user.role === "admin" ? "/admin/productos" : "/", { replace: true });
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  return <main className="mx-auto max-w-xl px-6 py-16">
    <div className="rounded-card-lg border border-line bg-white p-6 shadow-sm md:p-10">
      <h1 className="text-4xl font-light text-ink-soft">Crea una contraseña nueva</h1>
      <p className="mt-3 text-base leading-7 text-ink-muted">Para la cuenta {user.email}.</p>
      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
        <label className="block text-sm text-ink-muted">
          Contraseña nueva
          <div className="relative">
            <input type={show ? "text" : "password"} name="password" autoComplete="new-password" value={form.password} onChange={update} className={`${inputClass} pr-12`} placeholder="Mínimo 8 caracteres" />
            <button type="button" onClick={() => setShow((value) => !value)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} className="auth-eye-button">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
        <label className="block text-sm text-ink-muted">
          Repite la contraseña
          <input type={show ? "text" : "password"} name="confirmPassword" autoComplete="new-password" value={form.confirmPassword} onChange={update} className={inputClass} />
        </label>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="luxury-btn luxury-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}Guardar contraseña
        </button>
      </form>
    </div>
  </main>;
}
