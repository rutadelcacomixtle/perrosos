import type { GpxTrack } from "../types";

// Cuantos puntos se guardan en la base. Con 120 la traza en un mapa de celular
// se ve identica a la original y el JSON queda en ~3 kB; el archivo completo
// vive en Storage para quien lo quiera descargar.
const TRACK_POINTS = 120;

// El altimetro de un reloj oscila un par de metros aunque vayas plano, y el de
// un GPS sin barometro mucho mas. Sin filtrar, una rodada de 40 km sin subidas
// reporta cientos de metros de desnivel acumulado.
const ELEVATION_THRESHOLD = 3;

// El umbral solo no basta: si el ruido oscila mas de 3 m entre muestras
// consecutivas, cada oscilacion cuenta como una subida. Promediar primero mata
// esa frecuencia alta y deja intactas las subidas de verdad, que se reparten
// entre decenas de puntos.
const SMOOTH_WINDOW = 5;

// Los archivos ruidosos son los grabados, y siempre traen cientos de puntos.
// Un GPX de pocos puntos viene de un planificador, ya esta limpio, y suavizarlo
// solo borraria informacion.
const SMOOTH_MIN_POINTS = 30;

const EARTH_RADIUS_M = 6371000;

interface RawPoint {
  lat: number;
  lng: number;
  ele: number | null;
}

export interface GpxSummary {
  /** Distancia total en km, con un decimal. */
  distanceKm: number;
  /** Desnivel positivo acumulado en metros, entero. `null` si el GPX no trae elevacion. */
  elevationGain: number | null;
  /** Ruta remuestreada, lista para guardar en `eventos.gpx_track`. */
  track: GpxTrack;
  /** Puntos que traia el archivo original, para avisar si venia casi vacio. */
  pointCount: number;
}

// En iOS el .gpx sale de la app Archivos, no de la galeria, y llega con
// `type` vacio o "application/octet-stream". Validar por MIME rechazaria
// archivos buenos justo en el telefono, que es donde se va a usar.
export function isGpxFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".gpx");
}

function haversine(a: RawPoint, b: RawPoint): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

function smooth(eles: number[]): number[] {
  if (eles.length < SMOOTH_MIN_POINTS) return eles;

  const half = Math.floor(SMOOTH_WINDOW / 2);
  return eles.map((_, i) => {
    const from = Math.max(0, i - half);
    const to = Math.min(eles.length, i + half + 1);
    let sum = 0;
    for (let j = from; j < to; j++) sum += eles[j]!;
    return sum / (to - from);
  });
}

// Suaviza y luego acumula solo las subidas que superan el umbral, arrastrando
// la referencia hacia abajo en las bajadas. La histeresis es el metodo estandar
// y es lo que hace que el numero se parezca al de Strava.
function elevationGain(points: RawPoint[]): number | null {
  const raw = points.map((p) => p.ele).filter((e): e is number => e != null);
  if (raw.length < 2) return null;

  const eles = smooth(raw);
  let gain = 0;
  let ref = eles[0]!;
  for (const ele of eles) {
    if (ele > ref + ELEVATION_THRESHOLD) {
      gain += ele - ref;
      ref = ele;
    } else if (ele < ref) {
      ref = ele;
    }
  }
  return Math.round(gain);
}

// Muestreo uniforme conservando primero y ultimo. No usamos Douglas-Peucker
// porque para dibujar una traza a 300 px de ancho no se nota la diferencia y
// esto son cinco lineas.
function resample(points: RawPoint[], target: number): GpxTrack {
  const source =
    points.length <= target
      ? points
      : Array.from({ length: target }, (_, i) => {
          const idx = Math.round((i * (points.length - 1)) / (target - 1));
          return points[idx]!;
        });

  return source.map((p) => [
    Math.round(p.lat * 1e5) / 1e5, // ~1 m, de sobra para dibujar
    Math.round(p.lng * 1e5) / 1e5,
    Math.round(p.ele ?? 0),
  ]);
}

function readPoints(doc: Document): RawPoint[] {
  // Un GPX puede traer la ruta como track (lo que graba un reloj), como route
  // (lo que exporta un planificador) o, en el peor caso, como waypoints sueltos.
  for (const tag of ["trkpt", "rtept", "wpt"]) {
    const nodes = Array.from(doc.getElementsByTagName(tag));
    if (nodes.length === 0) continue;

    const points: RawPoint[] = [];
    for (const node of nodes) {
      const lat = parseFloat(node.getAttribute("lat") ?? "");
      const lng = parseFloat(node.getAttribute("lon") ?? "");
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const eleText = node.getElementsByTagName("ele")[0]?.textContent;
      const ele = eleText != null ? parseFloat(eleText) : NaN;
      points.push({ lat, lng, ele: Number.isFinite(ele) ? ele : null });
    }
    if (points.length > 0) return points;
  }
  return [];
}

export function parseGpx(xml: string): GpxSummary | { error: string } {
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(xml, "application/xml");
  } catch {
    return { error: "No se pudo leer el archivo GPX." };
  }

  // DOMParser no lanza con XML invalido: mete un <parsererror> en el arbol.
  if (doc.getElementsByTagName("parsererror").length > 0) {
    return { error: "El archivo GPX esta danado o no es un GPX." };
  }

  const points = readPoints(doc);
  if (points.length < 2) {
    return { error: "El GPX no trae una ruta con puntos suficientes." };
  }

  let meters = 0;
  for (let i = 1; i < points.length; i++) {
    meters += haversine(points[i - 1]!, points[i]!);
  }

  return {
    distanceKm: Math.round((meters / 1000) * 10) / 10,
    elevationGain: elevationGain(points),
    track: resample(points, TRACK_POINTS),
    pointCount: points.length,
  };
}

export async function parseGpxFile(
  file: File
): Promise<GpxSummary | { error: string }> {
  if (!isGpxFile(file)) {
    return { error: "Ese archivo no es un .gpx." };
  }
  try {
    return parseGpx(await file.text());
  } catch {
    return { error: "No se pudo leer el archivo GPX." };
  }
}

/** `true` si la traza trae elevaciones reales y no una fila de ceros. */
export function hasElevation(track: GpxTrack | null): boolean {
  if (!track || track.length < 2) return false;
  const first = track[0]![2];
  return track.some((p) => p[2] !== first);
}
