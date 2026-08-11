/**
 * Opciones del `watchPosition` del mapa de rutas.
 *
 * `enableHighAccuracy` obliga a usar el GPS en vez de triangular por wifi y
 * antenas. Gasta más batería, pero en la sierra la triangulación se equivoca por
 * kilómetros y el punto no serviría de nada.
 *
 * `maximumAge` acepta una lectura de hasta 5 s para que el primer punto aparezca
 * rápido; `timeout` de 20 s porque el primer fix del GPS tarda de verdad cuando
 * el teléfono lleva rato en el bolsillo.
 */
export const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 20000,
};

export function geolocationErrorMessage(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Diste permiso de ubicación en negativo. Actívalo para este sitio en los ajustes del navegador.";
    case error.POSITION_UNAVAILABLE:
      return "No se pudo obtener tu ubicación. Revisa que el GPS del teléfono esté encendido.";
    case error.TIMEOUT:
      return "La ubicación tardó demasiado. Al aire libre el GPS engancha más rápido.";
    default:
      return "No se pudo obtener tu ubicación.";
  }
}

/**
 * Distancia en metros de un punto a la traza más cercana, para decir a qué
 * altura de la ruta vas. Compara contra los ~120 puntos remuestreados, así que
 * el resultado tiene la resolución de la traza, no la del GPX original.
 */
export function metersToTrack(
  lat: number,
  lng: number,
  track: Array<[number, number, number]>
): number {
  const toRad = Math.PI / 180;
  const R = 6371000;
  let best = Infinity;

  for (const [tlat, tlng] of track) {
    const dLat = (tlat - lat) * toRad;
    // La longitud se acorta con la latitud; sin este coseno, en Puebla el error
    // en el eje este-oeste seria de un 5%.
    const dLng = (tlng - lng) * toRad * Math.cos(lat * toRad);
    const d = Math.sqrt(dLat * dLat + dLng * dLng) * R;
    if (d < best) best = d;
  }
  return best;
}
