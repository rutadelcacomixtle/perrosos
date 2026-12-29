// Enlace propio de cada evento: `/?evento=<id>`.
//
// Va en la query y no en el hash ni en la ruta: el hash nunca llega al servidor
// (cerraria la puerta a una vista previa por evento en WhatsApp) y una ruta
// `/evento/<id>` necesitaria un rewrite en Vercel, que hoy no tiene configuracion
// en el repo.
const PARAM = "evento";

function pageUrl(eventId: string | null): URL {
  const url = new URL(location.href);
  if (eventId) url.searchParams.set(PARAM, eventId);
  else url.searchParams.delete(PARAM);
  return url;
}

/** El evento al que apunta la direccion actual, si apunta a alguno. */
export function eventIdFromUrl(): string | null {
  return new URLSearchParams(location.search).get(PARAM);
}

/** La direccion del calendario: sin evento y sin hash. */
export function cleanUrl(): string {
  const url = pageUrl(null);
  return url.pathname + url.search;
}

/** Pone en la barra el evento abierto (o ninguno) sin crear una entrada nueva. */
export function syncEventUrl(eventId: string | null) {
  const url = pageUrl(eventId);
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

/**
 * El enlace que se comparte. Se arma desde cero en vez de copiar la barra, que
 * puede traer parametros de rastreo (`fbclid`) de quien lo mando antes.
 */
export function eventLink(eventId: string): string {
  return `${location.origin}/?${PARAM}=${encodeURIComponent(eventId)}`;
}
