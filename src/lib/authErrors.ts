import type { AuthError } from "@supabase/supabase-js";

// Supabase contesta en ingles. Aqui solo van los errores que alguien puede
// encontrarse usando la app; el resto cae en el texto generico de cada pantalla.
const MESSAGES: Record<string, string> = {
  invalid_credentials: "El email o la contraseña no coinciden.",
  email_not_confirmed: "Falta confirmar tu cuenta. Busca el enlace en tu correo.",
  user_already_exists: "Ya hay una cuenta con ese email. Inicia sesión.",
  email_exists: "Ya hay una cuenta con ese email. Inicia sesión.",
  email_address_invalid: "Ese email no es válido.",
  weak_password: "Esa contraseña es muy débil. Prueba con una más larga.",
  same_password: "Esa ya es tu contraseña. Elige una distinta.",
  over_email_send_rate_limit:
    "Se mandaron muchos correos seguidos. Espera un rato e intenta de nuevo.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos.",
  email_address_not_authorized:
    "La app todavía no puede mandar correos a esa dirección. Avísale a quien la administra.",
  session_not_found: "Tu sesión venció. Vuelve a entrar.",
  session_expired: "Tu sesión venció. Vuelve a entrar.",
};

export function authErrorText(error: AuthError, fallback: string): string {
  console.error("Error de cuenta:", error.code, error.message);
  return MESSAGES[error.code ?? ""] ?? fallback;
}
