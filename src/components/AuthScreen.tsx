import { useState } from "react";
import { supabase } from "../lib/supabase";
import { authErrorText } from "../lib/authErrors";
import { recoveryUrl } from "../lib/authLink";
import { Eye, EyeOff, ArrowRight, ChevronLeft } from "lucide-react";

export type AuthMode = "login" | "register" | "forgot" | "new-password";

const TITLES: Record<AuthMode, string> = {
  login: "Bienvenido",
  register: "Crear cuenta",
  forgot: "Recuperar contraseña",
  "new-password": "Nueva contraseña",
};

const SUBMIT: Record<AuthMode, string> = {
  login: "Iniciar sesión",
  register: "Crear cuenta",
  forgot: "Enviar enlace",
  "new-password": "Guardar contraseña",
};

export function AuthScreen({
  reason,
  initialMode = "login",
  initialError = null,
  accountEmail = "",
  eventId = null,
  onBack,
}: {
  /** Para que se pide la cuenta: "confirmar tu asistencia". */
  reason: string;
  initialMode?: AuthMode;
  initialError?: string | null;
  /** Cuenta a la que se le cambia la contraseña, en modo `new-password`. */
  accountEmail?: string;
  /** Evento abierto, para volver a el desde el correo de recuperacion. */
  eventId?: string | null;
  onBack: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState(accountEmail);
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [success, setSuccess] = useState<string | null>(null);

  const passwordSaved = mode === "new-password" && success !== null;

  const subtitle = {
    login: `Inicia sesión para ${reason}`,
    register: `Regístrate para ${reason}`,
    forgot: "Te mandamos un enlace por correo para elegir una nueva",
    "new-password": `Para la cuenta ${accountEmail}`,
  }[mode];

  function changeMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setSuccess(null);
  }

  async function submit() {
    if (mode === "register") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: displayName.trim() },
        },
      });
      if (error) setError(authErrorText(error, "Error al crear la cuenta. Intenta de nuevo."));
      else setSuccess("Revisa tu email para confirmar tu cuenta.");
    } else if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(authErrorText(error, "Error al iniciar sesión. Intenta de nuevo."));
    } else if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: recoveryUrl(eventId),
      });
      if (error) setError(authErrorText(error, "No se pudo mandar el correo. Intenta de nuevo."));
      // Supabase no dice si la cuenta existe, y aqui tampoco se puede prometer.
      else setSuccess("Si hay una cuenta con ese email, te llegará el enlace en unos minutos. Revisa también el spam.");
    } else {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setError(authErrorText(error, "No se pudo guardar la contraseña. Intenta de nuevo."));
      else setSuccess("Contraseña guardada. Ya iniciaste sesión.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      await submit();
    } catch {
      setError("Error de conexión. Verifica tu internet e intenta de nuevo.");
    }

    setLoading(false);
  }

  return (
    <div
      style={{ background: "#0e0f11", minHeight: "100vh" }}
      className="w-full flex justify-center items-center px-4"
    >
      <div
        className="w-full max-w-md rounded-2xl p-8"
        style={{
          background: "#1D1F23",
          border: "1px solid #24272B",
          boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)",
        }}
      >
        {!passwordSaved && (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1 text-sm mb-2 cursor-pointer"
            style={{ color: "#9BA3AC" }}
          >
            <ChevronLeft size={16} />{" "}
            {mode === "new-password" ? "Ahora no" : "Volver al calendario"}
          </button>
        )}

        {/* Logo */}
        <div className="flex justify-center mb-6">
          <img src="/perrosos-logo.svg" alt="PerroSOS MTB" className="h-20 w-20" />
        </div>

        {/* Title */}
        <div className="text-center mb-8">
          <p
            className="text-2xl font-bold mb-2 font-[family-name:var(--font-display)]"
            style={{ color: "#EDEFF2" }}
          >
            {TITLES[mode]}
          </p>
          <p
            className="text-sm"
            style={{ color: "#9BA3AC" }}
          >
            {subtitle}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label
                className="block text-xs font-medium mb-1.5 uppercase tracking-wide font-[family-name:var(--font-display)]"
                style={{ color: "#9BA3AC" }}
              >
                Nombre
              </label>
              <input
                type="text"
                autoComplete="name"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                placeholder="Tu nombre"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all duration-200 font-[family-name:var(--font-body)]"
                style={{
                  background: "#17181B",
                  border: "2px solid #34383D",
                  color: "#EDEFF2",
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "#F3443F")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "#34383D")}
              />
            </div>
          )}

          {/* Oculto y no ausente: el gestor de contraseñas lo usa para saber la cuenta. */}
          <div className={mode === "new-password" ? "hidden" : ""}>
            <label
              className="block text-xs font-medium mb-1.5 uppercase tracking-wide font-[family-name:var(--font-display)]"
              style={{ color: "#9BA3AC" }}
            >
              Email
            </label>
            <input
              type="email"
              name="email"
              autoComplete="username"
              readOnly={mode === "new-password"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="tu@email.com"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all duration-200 font-[family-name:var(--font-body)]"
              style={{
                background: "#17181B",
                border: "2px solid #34383D",
                color: "#EDEFF2",
              }}
              onFocus={(e) => (e.currentTarget.style.borderColor = "#F3443F")}
              onBlur={(e) => (e.currentTarget.style.borderColor = "#34383D")}
            />
          </div>

          {mode !== "forgot" && !passwordSaved && (
            <div>
              <label
                className="block text-xs font-medium mb-1.5 uppercase tracking-wide font-[family-name:var(--font-display)]"
                style={{ color: "#9BA3AC" }}
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-12 rounded-xl text-sm outline-none transition-all duration-200 font-[family-name:var(--font-body)]"
                  style={{
                    background: "#17181B",
                    border: "2px solid #34383D",
                    color: "#EDEFF2",
                  }}
                  onFocus={(e) =>
                    (e.currentTarget.style.borderColor = "#F3443F")
                  }
                  onBlur={(e) =>
                    (e.currentTarget.style.borderColor = "#34383D")
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={16} color="#6B747C" />
                  ) : (
                    <Eye size={16} color="#6B747C" />
                  )}
                </button>
              </div>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => changeMode("forgot")}
                  className="block ml-auto mt-2 text-xs cursor-pointer"
                  style={{ color: "#80C6FF" }}
                >
                  Olvidé mi contraseña
                </button>
              )}
            </div>
          )}

          {/* Error / Success */}
          {error && (
            <p
              className="text-xs px-3 py-2 rounded-lg"
              style={{ background: "#2a1a1a", color: "#ff6b6b" }}
            >
              {error}
            </p>
          )}
          {success && (
            <p
              className="text-xs px-3 py-2 rounded-lg"
              style={{ background: "#1a2a1a", color: "#6bffb5" }}
            >
              {success}
            </p>
          )}

          {/* Submit button */}
          <button
            type={passwordSaved ? "button" : "submit"}
            onClick={passwordSaved ? onBack : undefined}
            disabled={loading}
            className="group w-full py-3.5 px-4 rounded-xl font-semibold text-sm transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer font-[family-name:var(--font-display)] uppercase tracking-wide"
            style={{
              background: "linear-gradient(135deg, #F3443F, #c23a35)",
              color: "#EDEFF2",
            }}
          >
            <span>{loading ? "Cargando..." : passwordSaved ? "Continuar" : SUBMIT[mode]}</span>
            {!loading && (
              <ArrowRight
                size={18}
                className="transform transition-transform duration-300 group-hover:translate-x-1"
              />
            )}
          </button>
        </form>

        {mode !== "new-password" && (
          <>
            {/* Divider */}
            <div className="relative my-6">
              <div
                className="absolute inset-0 flex items-center"
              >
                <div className="w-full" style={{ borderTop: "1px solid #24272B" }} />
              </div>
              <div className="relative flex justify-center text-sm">
                <span
                  className="px-4"
                  style={{ background: "#1D1F23", color: "#6B747C" }}
                >
                  o
                </span>
              </div>
            </div>

            {/* Toggle mode */}
            <div className="text-center">
              <button
                type="button"
                onClick={() => changeMode(mode === "login" ? "register" : "login")}
                className="text-sm cursor-pointer transition-colors duration-200 font-[family-name:var(--font-body)]"
                style={{ color: "#80C6FF" }}
              >
                {mode === "login"
                  ? "¿No tienes cuenta? Créala aquí"
                  : mode === "register"
                    ? "¿Ya tienes cuenta? Inicia sesión"
                    : "Volver a iniciar sesión"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
