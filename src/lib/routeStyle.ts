/**
 * Colores de las rutas de un evento, de la más larga a la más corta.
 *
 * Todos los trazos son sólidos: lo que distingue una ruta de otra es el color.
 *
 * La paleta es **una sola para los dos fondos** (el mapa oscuro de la tarjeta y
 * el claro con relieve de pantalla completa). Si hubiera una paleta por fondo,
 * la misma ruta cambiaría de color al abrir el mapa y la leyenda dejaría de
 * corresponder. Lo que se invierte con las teselas es el contorno del trazo
 * (`TILE_CASING`), y ese halo es el que hace legible cualquier color encima de
 * cualquier mapa.
 *
 * Por qué este orden:
 *
 * - **La más larga se queda con el rojo del acento de comunidad**, así que el
 *   mapa sigue leyéndose como el evento al que pertenece.
 * - **Rojo y teal es el par más robusto** para el caso típico de dos rutas:
 *   máxima separación de tono y además distinta luminosidad, así que se
 *   distinguen con cualquier tipo de daltonismo.
 * - Se descartó una rampa de calor (rojo → ámbar → amarillo) porque se cae en
 *   fondo claro: el amarillo sobre blanco es casi invisible.
 * - **Nada de naranja**, aunque en oscuro se veía bien: el mapa Outdoors dibuja
 *   las carreteras en tono tostado y la ruta naranja se perdía entre ellas.
 *   Por lo mismo se evitan el verde (parques) y el azul claro (agua).
 */
const ROUTE_COLORS = ["#F3443F", "#00A6A6", "#8B5CF6", "#E0218A"];

/**
 * Color de la ruta `index` de `count`.
 *
 * Con una sola ruta se usa el acento del evento y no la paleta: así las rodadas
 * de equipo (que nunca llevan más de una) conservan su azul en vez de salir
 * rojas.
 */
export function routeColor(index: number, count: number, accent: string): string {
  if (count <= 1) return accent;
  return ROUTE_COLORS[index % ROUTE_COLORS.length]!;
}

/**
 * Ordena de la más larga a la más corta, que es lo que da sentido al color.
 * Se aplica al mostrar y al editar, para que el color de una ruta no dependa
 * del orden en que se subieron los archivos.
 */
export function byDistanceDesc<T extends { distance_km: number }>(
  routes: T[]
): T[] {
  return [...routes].sort((a, b) => b.distance_km - a.distance_km);
}
