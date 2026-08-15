export interface MapsLocation {
  lat: number;
  lng: number;
  name: string | null;
}

// Los enlaces salen con el dominio del pais desde donde se compartio
// (google.com.mx, google.es), no siempre con google.com.
const LONG_MAPS_URL = /google\.[a-z]{2,3}(?:\.[a-z]{2})?\/maps|maps\.google\.[a-z.]{2,6}/i;

export function isGoogleMapsUrl(input: string): boolean {
  const url = input.trim();
  return LONG_MAPS_URL.test(url) || isShortGoogleMapsUrl(url);
}

export function isShortGoogleMapsUrl(input: string): boolean {
  const url = input.trim().toLowerCase();
  return (
    url.includes("goo.gl/maps") ||
    url.includes("maps.app.goo.gl") ||
    url.includes("g.co/kgs")
  );
}

function validCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    // 0,0 es el Golfo de Guinea: casi siempre es un parametro vacio, no un lugar.
    !(lat === 0 && lng === 0)
  );
}

const NUM = "-?\\d+(?:\\.\\d+)?";

/** Parametros que llevan un par lat,lng. El orden importa: ver parseGoogleMapsUrl. */
const COORD_PARAMS = [
  "query",
  "destination",
  "daddr",
  "q",
  "viewpoint",
  "center",
  "ll",
  "sll",
];

function matchPair(url: string, regex: RegExp): { lat: number; lng: number } | null {
  const m = url.match(regex);
  if (!m || !m[1] || !m[2]) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  return validCoords(lat, lng) ? { lat, lng } : null;
}

/**
 * El nombre del lugar sale de /maps/place/<nombre>/ y sirve de etiqueta; si esa
 * parte ya son coordenadas no aporta nada y devolvemos null.
 */
export function googleMapsPlaceName(url: string): string | null {
  const m = url.match(/\/maps\/place\/([^/@?]+)/);
  if (!m || !m[1]) return null;
  let name: string;
  try {
    name = decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch {
    name = m[1].replace(/\+/g, " ");
  }
  name = name.trim();
  if (!name || new RegExp(`^${NUM},\\s*${NUM}$`).test(name)) return null;
  return name;
}

/**
 * Saca coordenadas de una URL larga de Google Maps.
 *
 * El orden de los intentos es la parte importante: `!3d!4d` dentro del blob de
 * `data=` es el pin real, mientras que `@lat,lng` es solo el centro del mapa —
 * en un enlace de un lugar concreto pueden estar a cientos de metros. Por eso
 * `@` queda de ultimo recurso.
 */
export function parseGoogleMapsUrl(input: string): MapsLocation | null {
  const url = input.trim();
  if (!isGoogleMapsUrl(url)) return null;

  // Los enlaces de compartir traen las comas escapadas segun de donde salgan.
  const decoded = url.replace(/%2C/gi, ",").replace(/%2c/g, ",");
  const name = googleMapsPlaceName(decoded);

  const attempts: Array<() => { lat: number; lng: number } | null> = [
    // data=...!3d<lat>!4d<lng> — el pin
    () => matchPair(decoded, new RegExp(`!3d(${NUM})!4d(${NUM})`)),
    // ?q=, ?query=, ?destination=, ?daddr=, ?center=, ?ll=... (admite el prefijo loc:)
    () =>
      COORD_PARAMS.reduce<{ lat: number; lng: number } | null>(
        (found, param) =>
          found ??
          matchPair(
            decoded,
            new RegExp(`[?&]${param}=(?:loc:)?\\s*(${NUM})\\s*,\\s*\\+?\\s*(${NUM})`, "i")
          ),
        null
      ),
    // /maps/place/<lat>,<lng>, /maps/search/<lat>,<lng>, /maps/dir/<lat>,<lng>
    () =>
      matchPair(
        decoded,
        new RegExp(`/maps/(?:place|search|dir)/(${NUM}),\\s*\\+?\\s*(${NUM})`)
      ),
    // @<lat>,<lng>,<zoom>z — el centro del mapa, no el pin
    () => matchPair(decoded, new RegExp(`@(${NUM}),(${NUM})`)),
  ];

  for (const attempt of attempts) {
    const coords = attempt();
    if (coords) return { ...coords, name };
  }
  return null;
}

/**
 * Resuelve un enlace de Google Maps, corto o largo.
 *
 * Los acortadores de Google no mandan ninguna cabecera CORS (verificado: la
 * respuesta de maps.app.goo.gl no trae access-control-allow-origin), asi que un
 * fetch desde el navegador nunca va a poder seguir el redirect. La Edge Function
 * `resolve-maps-link` lo sigue del lado del servidor y devuelve la URL final;
 * el parseo se queda aqui para no tener dos copias de estos regex.
 */
export async function resolveGoogleMapsUrl(input: string): Promise<MapsLocation | null> {
  const url = input.trim();
  if (!isGoogleMapsUrl(url)) return null;

  const direct = parseGoogleMapsUrl(url);
  if (direct) return direct;
  if (!isShortGoogleMapsUrl(url)) return null;

  try {
    // Import diferido: asi el parseo de arriba se puede probar sin cliente.
    const { supabase } = await import("./supabase");
    const { data, error } = await supabase.functions.invoke<{
      url?: string;
      lat?: number;
      lng?: number;
      name?: string | null;
    }>("resolve-maps-link", { body: { url } });
    if (error || !data) return null;

    if (data.url) {
      const resolved = parseGoogleMapsUrl(data.url);
      if (resolved) return { ...resolved, name: resolved.name ?? data.name ?? null };
    }
    // La funcion tambien mira el HTML cuando la URL final no trae coordenadas.
    if (
      typeof data.lat === "number" &&
      typeof data.lng === "number" &&
      validCoords(data.lat, data.lng)
    ) {
      return { lat: data.lat, lng: data.lng, name: data.name ?? null };
    }
    return null;
  } catch {
    return null;
  }
}
