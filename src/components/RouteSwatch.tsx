import { routeDash } from "../lib/routeStyle";

/**
 * El trazo con el que se dibuja una ruta en el mapa. Lo usan la leyenda del
 * detalle, el editor de rutas y el mapa a pantalla completa; vive aparte para
 * que las tres muestren exactamente la misma línea.
 */
export function RouteSwatch({ index, accent }: { index: number; accent: string }) {
  return (
    <svg width="18" height="10" className="shrink-0" aria-hidden>
      <line
        x1="1" y1="5" x2="17" y2="5"
        stroke={accent} strokeWidth="2.5" strokeLinecap="round"
        strokeDasharray={routeDash(index) || undefined}
      />
    </svg>
  );
}
