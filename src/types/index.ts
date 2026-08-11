export type EventType = "comunidad" | "equipo";
export type Difficulty = "Facil" | "Moderada" | "Dificil";

/** Un punto de la ruta: `[lat, lng, altitud en metros]`. */
export type GpxPoint = [number, number, number];
/** Traza remuestreada a ~120 puntos. El .gpx completo vive en `EventRoute.url`. */
export type GpxTrack = GpxPoint[];

/**
 * Una de las rutas de un evento. Las carreras de comunidad suelen ofrecer dos o
 * tres distancias; las rodadas de equipo llevan una sola.
 */
export interface EventRoute {
  /** Como la anuncia el cartel: "Larga", "50K", "Recreativa". */
  name: string;
  /** El .gpx completo en Storage. `null` si la subida falló. */
  url: string | null;
  track: GpxTrack;
  distance_km: number;
  /** `null` cuando el GPX no trae altitudes. */
  elevation_m: number | null;
}

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  created_by: string | null;
  date: string;
  type: EventType;
  title: string;
  place: string | null;
  place_lat: number | null;
  place_lng: number | null;
  time: string | null;
  image_url: string | null;
  routes: EventRoute[];
  source_url: string | null;
  distance: string | null;
  elevation: string | null;
  difficulty: string | null;
  created_at: string;
}

export interface EventAttendee {
  event_id: string;
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface EventWithAttendees extends Event {
  attendees: EventAttendee[];
}
