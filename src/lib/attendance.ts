import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { EventAttendee } from "../types";

export type AttendanceResult = { attendee: EventAttendee | null } | { error: string };

// La fila ya existe: otro dispositivo o un doble toque llego antes. El resultado
// es el que se queria, asi que no es un error.
const DUPLICATE_KEY = "23505";

/**
 * Confirma o cancela la asistencia. Devuelve la fila creada (o `null` al
 * cancelar) y solo entonces se debe tocar la interfaz: si se pinta "Voy" sin
 * mirar el error, alguien cree estar apuntado y no lo esta.
 */
export async function setAttendance(
  eventId: string,
  user: User,
  attending: boolean
): Promise<AttendanceResult> {
  if (!attending) {
    const { error } = await supabase
      .from("event_attendees")
      .delete()
      .eq("event_id", eventId)
      .eq("user_id", user.id);
    if (error) {
      console.error("Error cancelando asistencia:", error.message);
      return { error: "No se pudo cancelar tu asistencia. Intenta de nuevo." };
    }
    return { attendee: null };
  }

  const name =
    user.user_metadata?.full_name || user.user_metadata?.name || user.email || "";

  // Sin perfil el insert de abajo falla por la llave foranea, asi que un error
  // aqui no hace falta reportarlo aparte.
  await supabase
    .from("profiles")
    .upsert({ id: user.id, display_name: name }, { onConflict: "id" });

  const { error } = await supabase.from("event_attendees").insert({
    event_id: eventId,
    user_id: user.id,
    display_name: name,
  });
  if (error && error.code !== DUPLICATE_KEY) {
    console.error("Error confirmando asistencia:", error.message);
    return { error: "No se pudo confirmar tu asistencia. Intenta de nuevo." };
  }

  return {
    attendee: { event_id: eventId, user_id: user.id, display_name: name, avatar_url: null },
  };
}

/** Lista con la asistencia aplicada, sin duplicar si realtime llego primero. */
export function applyAttendance(
  attendees: EventAttendee[],
  userId: string,
  attendee: EventAttendee | null
): EventAttendee[] {
  const others = attendees.filter((a) => a.user_id !== userId);
  return attendee ? [...others, attendee] : others;
}
