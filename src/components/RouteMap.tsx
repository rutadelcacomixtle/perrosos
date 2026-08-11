import { useEffect, useRef } from "react";
import type L from "leaflet";
import { getTileLayer } from "../lib/tiles";
import type { GpxTrack } from "../types";

interface RouteMapProps {
  track: GpxTrack;
  accent: string;
}

/**
 * Mapa de solo lectura con la traza del GPX. Se dibuja desde `eventos.gpx_track`
 * (los ~120 puntos que ya vienen con el evento), asi que no baja el .gpx.
 */
export function RouteMap({ track, accent }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || track.length < 2) return;
    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;

      const latlngs = track.map(([lat, lng]) => [lat, lng] as [number, number]);

      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: false,
        // Sin scroll wheel: el mapa vive dentro de una pantalla que se scrollea
        // con el dedo, y si captura el gesto no se puede pasar de largo.
        scrollWheelZoom: false,
        dragging: false,
        touchZoom: false,
        doubleClickZoom: false,
        keyboard: false,
      });

      getTileLayer(L).addTo(map);

      // Trazo doble: uno oscuro y ancho abajo para que el color se despegue del
      // mapa, encima el de acento. Sin el contorno la linea se pierde sobre las
      // carreteras claras del fondo.
      L.polyline(latlngs, { color: "#0e0f11", weight: 7, opacity: 0.9 }).addTo(map);
      const route = L.polyline(latlngs, {
        color: accent,
        weight: 3.5,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(map);

      const start = latlngs[0]!;
      const end = latlngs[latlngs.length - 1]!;
      L.circleMarker(start, {
        radius: 5, color: "#0e0f11", weight: 2, fillColor: accent, fillOpacity: 1,
      }).addTo(map);
      L.circleMarker(end, {
        radius: 5, color: accent, weight: 2, fillColor: "#0e0f11", fillOpacity: 1,
      }).addTo(map);

      map.fitBounds(route.getBounds(), { padding: [18, 18] });

      mapRef.current = map;
      // El contenedor mide 0 px mientras el layout se asienta; sin esto el mapa
      // se inicializa con tamano cero y salen teselas grises.
      setTimeout(() => map.invalidateSize(), 150);
    });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [track, accent]);

  if (track.length < 2) return null;

  return (
    <div
      ref={containerRef}
      className="w-full h-48 rounded-xl overflow-hidden"
      style={{ background: "#17181B", border: "1px solid #24272B" }}
    />
  );
}
