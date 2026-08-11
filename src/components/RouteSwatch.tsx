import { routeColor } from "../lib/routeStyle";

interface RouteSwatchProps {
  index: number;
  count: number;
  accent: string;
}

/**
 * El trazo con el que se dibuja una ruta en el mapa. Lo usan la leyenda del
 * detalle, el editor de rutas y el mapa a pantalla completa; vive aparte para
 * que las tres muestren exactamente el mismo color.
 */
export function RouteSwatch({ index, count, accent }: RouteSwatchProps) {
  return (
    <svg width="18" height="10" className="shrink-0" aria-hidden>
      <line
        x1="1" y1="5" x2="17" y2="5"
        stroke={routeColor(index, count, accent)}
        strokeWidth="3" strokeLinecap="round"
      />
    </svg>
  );
}
