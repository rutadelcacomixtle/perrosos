import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { authErrorText } from "./authErrors";

export function displayNameOf(user: User): string {
  return user.user_metadata?.full_name || user.user_metadata?.name || "";
}

/**
 * Crea el perfil si falta (cuentas anteriores al trigger). Nunca pisa el que ya
 * existe: la sesion de otro dispositivo puede traer todavia el nombre anterior y
 * confirmar asistencia desde ahi lo regresaria.
 */
export async function ensureProfile(user: User) {
  const { error } = await supabase
    .from("profiles")
    .upsert(
      { id: user.id, display_name: displayNameOf(user) || null },
      { onConflict: "id", ignoreDuplicates: true }
    );
  if (error) console.error("Error creando el perfil:", error.message);
}

/**
 * Cambia el nombre en los dos lugares donde vive: `profiles`, que es el que ven
 * los demas, y los datos de la cuenta, que usa la interfaz propia. Devuelve el
 * error a mostrar, o `null`. Reintentar es seguro.
 */
export async function saveDisplayName(user: User, name: string): Promise<string | null> {
  const failed = "No se pudo guardar tu nombre. Intenta de nuevo.";
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({ id: user.id, display_name: name }, { onConflict: "id" });
  if (profileError) {
    console.error("Error guardando el nombre:", profileError.message);
    return failed;
  }
  const { error } = await supabase.auth.updateUser({ data: { full_name: name } });
  return error ? authErrorText(error, failed) : null;
}
