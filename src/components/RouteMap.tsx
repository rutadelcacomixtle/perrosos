import { useEffect, useMemo, useRef } from "react";
import type L from "leaflet";
import { getTileLayer } from "../lib/tiles";
import { routeDash } from "../lib/routeStyle";
import type { EventRoute } from "../types";

interface RouteMapProps {
  routes: EventRoute[];
  accent: string;
}

/**
 * Mapa de solo lectura con las trazas del evento. Se dibuja desde
 * `EventRoute.track` (los ~120 puntos que ya vienen con el evento), así que no
 * baja ningún .gpx.
 */
export function RouteMap({ routes, accent }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  // Sin memo, `filter` devuelve un arreglo nuevo en cada render y el efecto
  // destruiria y recrearia el mapa sin parar.
  const drawable = useMemo(
    () => routes.filter((r) => r.track.length > 1),
    [routes]
  );

  useEffect(() => {
    if (!containerRef.current || drawable.length === 0) return;
    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: false,
        // Sin scroll ni arrastre: el mapa vive dentro de una pantalla que se
        // scrollea con el dedo, y si captura el gesto no se puede pasar de largo.
        scrollWheelZoom: false,
        dragging: false,
        touchZoom: false,
        doubleClickZoom: false,
        keyboard: false,
      });

      getTileLayer(L).addTo(map);

      const bounds = L.latLngBounds([]);

      drawable.forEach((route, i) => {
        const latlngs = route.track.map(
          ([lat, lng]) => [lat, lng] as [number, number]
        );

        // Trazo doble: uno oscuro y ancho abajo para que el acento se despegue
        // del mapa. Sin el contorno la línea se pierde sobre las carreteras
        // claras del fondo.
        L.polyline(latlngs, { color: "#0e0f11", weight: 7, opacity: 0.9 }).addTo(map);
        L.polyline(latlngs, {
          color: accent,
          weight: 3.5,
          lineJoin: "round",
          lineCap: "round",
          dashArray: routeDash(i) || undefined,
        }).addTo(map);

        latlngs.forEach((p) => bounds.extend(p));

        // Solo la primera ruta marca salida y meta. Con dos o tres rutas que
        // arrancan del mismo lugar, los puntos se encimarían sin aportar nada.
        if (i === 0) {
          L.circleMarker(latlngs[0]!, {
            radius: 5, color: "#0e0f11", weight: 2, fillColor: accent, fillOpacity: 1,
          }).addTo(map);
          L.circleMarker(latlngs[latlngs.length - 1]!, {
            radius: 5, color: accent, weight: 2, fillColor: "#0e0f11", fillOpacity: 1,
          }).addTo(map);
        }
      });

      map.fitBounds(bounds, { padding: [18, 18] });

      mapRef.current = map;
      // El contenedor mide 0 px mientras el layout se asienta; sin esto el mapa
      // se inicializa con tamaño cero y salen teselas grises.
      setTimeout(() => map.invalidateSize(), 150);
    });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [drawable, accent]);

  if (drawable.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="w-full h-48 rounded-xl overflow-hidden"
      style={{ background: "#17181B", border: "1px solid #24272B" }}
    />
  );
}
