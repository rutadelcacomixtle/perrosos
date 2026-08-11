// Cuando un evento trae varias rutas hay que distinguirlas en el mapa. Se hace
// con el trazo y no con colores nuevos: la paleta solo tiene un acento por tipo
// de evento (rojo comunidad, azul equipo), e inventar colores por ruta rompe esa
// lectura de un vistazo.
//
// Vive aparte porque el mapa y la leyenda tienen que coincidir; si cada uno
// tuviera su lista, un dia dejarian de corresponder.
const DASHES = ["", "12 9", "2 8"];

export function routeDash(index: number): string {
  return DASHES[index % DASHES.length]!;
}
