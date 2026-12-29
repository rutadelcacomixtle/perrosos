// Los enlaces que Supabase manda por correo (confirmar cuenta y recuperar
// contraseña) regresan a la app con el resultado en el hash.
//
// Se lee una sola vez al cargar, antes de crear el cliente de Supabase, que
// consume el hash en cuanto arranca. Por eso `supabase.ts` importa este archivo y
// no al reves. El evento PASSWORD_RECOVERY no sirve para esto: tambien llega a las
// demas pestañas abiertas.
const PARAM = "recuperar";

export type AuthLink =
  /** Enlace de recuperacion valido: falta elegir la contraseña nueva. */
  | "recovery"
  /** Enlace de recuperacion vencido o ya usado. */
  | "recovery-expired"
  /** Enlace de confirmacion de cuenta vencido o ya usado. */
  | "confirm-expired"
  | null;

function readAuthLink(): AuthLink {
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const failed = hash.has("error") || hash.has("error_code");
  const wantsRecovery = url.searchParams.has(PARAM);

  if (wantsRecovery || failed) {
    url.searchParams.delete(PARAM);
    // El hash con el token se queda: lo borra Supabase despues de leerlo.
    if (failed) url.hash = "";
    history.replaceState(history.state, "", url);
  }

  if (failed) return wantsRecovery ? "recovery-expired" : "confirm-expired";
  return hash.has("access_token") && hash.get("type") === "recovery" ? "recovery" : null;
}

export const authLink = readAuthLink();

/**
 * A donde regresa el correo de recuperacion. Conserva el evento abierto, para que
 * al terminar se vuelva a el. El dominio tiene que estar permitido en Supabase
 * (Authentication > URL Configuration) o el enlace cae en la Site URL.
 */
export function recoveryUrl(eventId: string | null): string {
  const url = new URL("/", location.origin);
  if (eventId) url.searchParams.set("evento", eventId);
  url.searchParams.set(PARAM, "1");
  return url.href;
}
